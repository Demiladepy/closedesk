/**
 * Double-entry books for the close.
 *
 * - Chart of accounts and posting rules (which kind of figure may hit which account).
 * - Posting facts: code registers every postable amount (per payout and per exception)
 *   with a role. The Bookkeeper agent assembles entries from these fact ids; it never
 *   types an amount.
 * - checkEntry: the Verifier's rules for a journal entry (balanced per currency, valid
 *   accounts, posting rules, no fact used twice on the same side).
 * - closeProof: trial balance per currency and the clearing proof. If processor clearing
 *   nets to zero, every cent between store sales and the bank is explained by a posted entry.
 * - standardEntries: textbook entries, used by the safety net and the offline stand-in.
 */
import { type CloseState, type Verdict } from "./state.js"
import { type Fact } from "./facts.js"
import { type Payout } from "./ledger.js"
import { fxFacts } from "./verifier.js"

export const ACCOUNTS: Record<string, { name: string; ccy?: string; type: "asset" | "liability" | "equity" | "revenue" | "expense" }> = {
	"1010": { name: "Bank – USD operating (ACC-USD-01)", ccy: "USD", type: "asset" },
	"1020": { name: "Bank – GBP operating (ACC-GBP-01)", ccy: "GBP", type: "asset" },
	"1150": { name: "Processor clearing", type: "asset" },
	"1160": { name: "Cash in transit", type: "asset" },
	"1170": { name: "Disputed funds held by processor", type: "asset" },
	"1180": { name: "Receivable from processor", type: "asset" },
	"2100": { name: "Customer refunds payable", type: "liability" },
	"2200": { name: "Unidentified receipts (suspense)", type: "liability" },
	"3900": { name: "Currency conversion (EUR payouts sold for USD)", type: "equity" },
	"4000": { name: "Sales", type: "revenue" },
	"4100": { name: "Refunds and returns", type: "revenue" },
	"6100": { name: "Payment processing fees", type: "expense" },
	"6150": { name: "Bank charges", type: "expense" },
	"6200": { name: "Chargeback losses and fees", type: "expense" },
	"7100": { name: "FX differences vs reference rate", type: "expense" },
}

/** Posting rules: the accounts each role of figure may be posted to. */
export const POSTING_RULES: Record<string, string[]> = {
	sales: ["1150", "4000"],
	charges: ["1150"],
	fees: ["6100"],
	refunds: ["4100"],
	chargebacks: ["6200"],
	dispute_fees: ["6200"],
	cash_received: ["1010", "1020"],
	in_transit: ["1160"],
	bank_short: ["6150"],
	eur_sold: ["3900"],
	usd_equivalent: ["3900"],
	usd_received: ["1010"],
	fx_difference: ["7100"],
	exc_missing_from_payout: ["1180", "1150"],
	exc_amount_mismatch: ["1180", "1150"],
	exc_unknown_line: ["1150", "2200"],
	exc_duplicate_refund: ["1180", "4100"],
	exc_fee_overcharge: ["1180", "6100"],
	exc_dispute_open: ["1170", "6200"],
	exc_refund_not_processed: ["4100", "2100"],
}

/** Exceptions that need a journal entry (others are covered by the settlement entries or are operational). */
export const EXCEPTION_ENTRY: Record<string, { debit: string; credit: string; memo: string }> = {
	missing_from_payout: { debit: "1180", credit: "1150", memo: "Order paid but not in any payout: claim from processor" },
	amount_mismatch: { debit: "1180", credit: "1150", memo: "Captured less than order total: claim difference from processor" },
	unknown_line: { debit: "1150", credit: "2200", memo: "Payout line for an unknown order: hold in suspense" },
	duplicate_refund: { debit: "1180", credit: "4100", memo: "Second refund debit is not a refund: claim back from processor" },
	fee_overcharge: { debit: "1180", credit: "6100", memo: "Fee above contract: claim back from processor" },
	dispute_open: { debit: "1170", credit: "6200", memo: "Chargeback still open: funds held, not a loss yet" },
	refund_not_processed: { debit: "4100", credit: "2100", memo: "Refund owed to customer but never sent" },
}

export type JournalLine = { account: string; side: "debit" | "credit"; fact: string }
export type JournalEntry = Verdict & { id: string; ref: string; memo: string; lines: JournalLine[]; by: string }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

/** Register every postable figure. Idempotent: facts are keyed. */
export function postingFacts(s: CloseState) {
	const L = s.ledger
	const role = (f: Fact, r: string) => (s.postingRoles.set(f.id, r), f)
	const streams = [...new Set(L.payouts.map((p) => p.stream))].map((stream) => {
		const c = L.contract(stream)
		const orders = L.orders.filter((o) => o.stream === stream)
		const sales = role(s.facts.add(`stream-sales:${stream}`, { label: `${c.currency} store sales (orders)`, value: sum(orders.map((o) => o.total)), unit: c.currency, sources: [`orders.csv (${orders.length} rows, stream ${stream})`], derivation: "sum of order totals" }), "sales")
		return { ref: stream, entry: `sales:${stream}`, facts: [s.facts.brief(sales)].map((b) => ({ ...b, role: "sales" })) }
	})
	const payouts = L.payouts.map((p) => {
		const lines = L.linesOf(p.payout_id)
		const add = (key: string, r: string, label: string, value: number, unit: Fact["unit"], src: string[], how: string) => role(s.facts.add(`${key}:${p.payout_id}`, { label: `${label} ${p.payout_id}`, value, unit, sources: src, derivation: how }), r)
		const by = (t: string) => lines.filter((l) => l.type === t)
		const facts: Fact[] = [add("charges", "charges", "Card charges in", sum(by("charge").map((l) => l.gross)), p.currency, by("charge").map((l) => l.src), "sum of charge gross")]
		if (sum(lines.map((l) => (l.type === "charge" ? l.fee : 0)))) facts.push(add("fees", "fees", "Processing fees in", sum(by("charge").map((l) => l.fee)), p.currency, by("charge").map((l) => l.src), "sum of charge fees"))
		if (by("refund").length) facts.push(add("refunds", "refunds", "Refund debits in", -sum(by("refund").map((l) => l.gross)), p.currency, by("refund").map((l) => l.src), "sum of refund debits"))
		if (by("dispute").length) facts.push(add("chargebacks", "chargebacks", "Chargeback debits in", -sum(by("dispute").map((l) => l.gross)), p.currency, by("dispute").map((l) => l.src), "sum of chargeback debits"))
		if (by("dispute_fee").length) facts.push(add("dispute-fees", "dispute_fees", "Chargeback fees in", sum(by("dispute_fee").map((l) => l.fee)), p.currency, by("dispute_fee").map((l) => l.src), "sum of chargeback fees"))
		const d = s.depositLinks.get(p.payout_id)
		let settlement = "not reconciled"
		if (d && !d.depositIds.length) {
			facts.push(add("transit", "in_transit", "Payout not received:", p.net, p.currency, [p.src], "payout net; no deposit linked"))
			settlement = "in transit"
		} else if (d) {
			const deps = d.depositIds.map((id) => L.deposit(id)!)
			if (deps[0].currency === p.currency) {
				const got = sum(deps.map((x) => x.amount))
				facts.push(add("received", "cash_received", "Cash received for", got, p.currency, deps.map((x) => x.src), "sum of linked deposits"))
				if (got < p.net) facts.push(add("bank-short", "bank_short", "Bank fee deducted from", p.net - got, p.currency, [p.src, ...deps.map((x) => x.src)], "payout net − deposit received"))
				settlement = "received"
			} else {
				const fx = fxFacts(s, p, d.depositIds)
				facts.push(add("eur-sold", "eur_sold", "EUR converted from", p.net, p.currency, [p.src], "payout net, converted by the bank"))
				const usdEq = add("usd-eq", "usd_equivalent", "USD value at reference rate of", Math.round(p.net * fx.rate.value), "USD", [p.src, ...fx.rate.sources], "round(EUR net × reference rate)")
				const received = role(fx.received, "usd_received")
				const diff = role(fx.shortfall, "fx_difference")
				facts.push(usdEq, received, diff)
				settlement = "converted"
			}
		}
		return { ref: p.payout_id, entry: `settle:${p.payout_id}`, settlement, currency: p.currency, facts: facts.map((f) => ({ ...s.facts.brief(f), role: s.postingRoles.get(f.id)! })) }
	})
	const exceptions = s.acceptedExceptions()
		.filter((e) => EXCEPTION_ENTRY[e.kind])
		.map((e) => {
			const f = s.facts.get(e.factIds[0])!
			if (e.kind !== "unknown_line") role(f, `exc_${e.kind}`)
			if (e.kind === "unknown_line") {
				// the suspense entry reclassifies the gross that settlement credited to clearing
				const line = s.ledger.line(e.ref)!
				const g = role(s.facts.add(`line-gross:${e.ref}`, { label: `Gross of unmatched line ${e.ref}`, value: line.gross, unit: f.unit, sources: [line.src], derivation: "payout_lines.csv gross column" }), "exc_unknown_line")
				return { ref: `${e.id} ${e.kind} ${e.ref}`, entry: `exc:${e.id}`, facts: [{ ...s.facts.brief(g), role: "exc_unknown_line" }] }
			}
			return { ref: `${e.id} ${e.kind} ${e.ref}`, entry: `exc:${e.id}`, facts: [{ ...s.facts.brief(f), role: `exc_${e.kind}` }] }
		})
	return { streams, payouts, exceptions }
}

const no = (reason: string): Verdict => ({ status: "rejected", reason, factIds: [] })

/** The Verifier's rules for one proposed journal entry. */
export function checkEntry(s: CloseState, ref: string, lines: JournalLine[]): Verdict {
	if (!lines?.length || lines.length < 2) return no("an entry needs at least two lines")
	if (s.journal.some((j) => j.status === "accepted" && j.ref === ref)) return no(`an entry for ${ref} is already posted`)
	const units = new Set<string>()
	let dr = 0, cr = 0
	for (const l of lines) {
		const acct = ACCOUNTS[l.account]
		if (!acct) return no(`account ${l.account} is not in the chart of accounts`)
		if (l.side !== "debit" && l.side !== "credit") return no(`side must be debit or credit`)
		const f = s.facts.get(l.fact)
		if (!f) return no(`fact ${l.fact} does not exist`)
		const r = s.postingRoles.get(f.id)
		if (!r) return no(`fact ${l.fact} (${f.label}) is not a postable figure; use get_posting_facts`)
		if (!POSTING_RULES[r].includes(l.account)) return no(`posting rule: a ${r} figure may only go to ${POSTING_RULES[r].join(" or ")}, not ${l.account}`)
		if (acct.ccy && acct.ccy !== f.unit) return no(`account ${l.account} is a ${acct.ccy} account; fact ${f.id} is ${f.unit}`)
		const usedSameSide = s.journal.some((j) => j.status === "accepted" && j.lines.some((x) => x.fact === l.fact && x.side === l.side))
		if (usedSameSide) return no(`fact ${l.fact} is already posted as a ${l.side}; posting it again would double count`)
		units.add(f.unit)
		if (l.side === "debit") dr += f.value
		else cr += f.value
	}
	if (units.size > 1) return no(`one entry must be in one currency; this mixes ${[...units].join(" and ")}`)
	if (dr !== cr) return no(`entry does not balance: debits and credits differ by ${Math.abs(dr - cr)} minor units`)
	// Clearing control: an entry must move processor clearing by exactly what its ref requires,
	// or the clearing proof cannot close. Balanced-but-wrong entries are rejected here.
	const template = standardEntries(s).find((t) => t.ref === ref)
	if (template) {
		const clearing = (ls: JournalLine[]) => ls.filter((l) => l.account === "1150").reduce((a, l) => a + (l.side === "debit" ? 1 : -1) * (s.facts.get(l.fact)?.value ?? 0), 0)
		const want = clearing(template.lines), got = clearing(lines)
		if (want !== got) {
			const need = template.lines.filter((l) => l.account === "1150").map((l) => `${l.side} 1150 with {{${l.fact}}}`).join(" and ") || "no movement on 1150"
			return no(`clearing control: this entry moves processor clearing by ${got} minor units but ${ref} must move it by ${want} (${need})`)
		}
	}
	return { status: "accepted", reason: "balanced and within posting rules", factIds: lines.map((l) => l.fact) }
}

/** Trial balance per currency and the clearing proof, as registered facts. */
export function closeProof(s: CloseState) {
	const bal = new Map<string, number>() // key: account|ccy, debit positive
	for (const j of s.journal.filter((x) => x.status === "accepted"))
		for (const l of j.lines) {
			const f = s.facts.get(l.fact)!
			const k = `${l.account}|${f.unit}`
			bal.set(k, (bal.get(k) ?? 0) + (l.side === "debit" ? f.value : -f.value))
		}
	const entryIds = s.journal.filter((x) => x.status === "accepted").map((x) => `journal#${x.id}`)
	const tb = [...bal.entries()]
		.filter(([, v]) => v !== 0)
		.map(([k, v]) => {
			const [account, ccy] = k.split("|")
			const f = s.facts.add(`tb:${k}`, { label: `${account} ${ACCOUNTS[account].name} (${ccy})`, value: v, unit: ccy as Fact["unit"], sources: entryIds, derivation: "sum of posted journal lines, debit positive" })
			return { account, name: ACCOUNTS[account].name, ccy, fact: f.id, value: v }
		})
		.sort((a, b) => a.ccy.localeCompare(b.ccy) || a.account.localeCompare(b.account))
	const currencies = [...new Set(s.ledger.payouts.map((p) => p.currency))]
	const clearing = currencies.map((ccy) => {
		const v = bal.get(`1150|${ccy}`) ?? 0
		const f = s.facts.add(`proof-clearing:${ccy}`, { label: `Processor clearing left unexplained (${ccy})`, value: v, unit: ccy as Fact["unit"], sources: entryIds, derivation: "1150 balance after all entries; zero means every sale is matched to a payout or an explained exception" })
		return { ccy, fact: f.id, value: v, explained: v === 0 }
	})
	const balanced = [...new Set(tb.map((t) => t.ccy))].every((ccy) => sum(tb.filter((t) => t.ccy === ccy).map((t) => t.value)) === 0)
	return { tb, clearing, balanced, fullyExplained: clearing.every((c) => c.explained) && s.journal.some((j) => j.status === "accepted") }
}

/** Textbook entries for anything not yet posted (safety net / offline stand-in). */
export function standardEntries(s: CloseState): { ref: string; memo: string; lines: JournalLine[] }[] {
	const pf = postingFacts(s)
	const posted = new Set(s.journal.filter((j) => j.status === "accepted").map((j) => j.ref))
	const out: { ref: string; memo: string; lines: JournalLine[] }[] = []
	const f = (facts: { fact: string; role: string }[], role: string) => facts.find((x) => x.role === role)?.fact
	for (const st of pf.streams) if (!posted.has(st.entry)) out.push({ ref: st.entry, memo: `Black Friday weekend sales, ${st.ref}`, lines: [{ account: "1150", side: "debit", fact: st.facts[0].fact }, { account: "4000", side: "credit", fact: st.facts[0].fact }] })
	for (const p of pf.payouts) {
		if (p.settlement === "not reconciled") continue
		if (p.settlement === "converted" && !posted.has(`convert:${p.ref}`))
			out.push({ ref: `convert:${p.ref}`, memo: `EUR→USD conversion of ${p.ref}`, lines: [{ account: "1010", side: "debit", fact: f(p.facts, "usd_received")! }, { account: "7100", side: "debit", fact: f(p.facts, "fx_difference")! }, { account: "3900", side: "credit", fact: f(p.facts, "usd_equivalent")! }] })
		if (posted.has(p.entry)) continue
		const L: JournalLine[] = [{ account: "1150", side: "credit", fact: f(p.facts, "charges")! }]
		const dr = (role: string, account: string) => {
			const id = f(p.facts, role)
			if (id) L.push({ account, side: "debit", fact: id })
		}
		dr("fees", "6100")
		dr("refunds", "4100")
		dr("chargebacks", "6200")
		dr("dispute_fees", "6200")
		dr("cash_received", p.currency === "USD" ? "1010" : "1020")
		dr("bank_short", "6150")
		dr("in_transit", "1160")
		dr("eur_sold", "3900")
		out.push({ ref: p.entry, memo: `Settlement of ${p.ref}`, lines: L })
	}
	for (const e of pf.exceptions) {
		if (posted.has(e.entry)) continue
		const kind = e.ref.split(" ")[1]
		const r = EXCEPTION_ENTRY[kind]
		out.push({ ref: e.entry, memo: r.memo, lines: [{ account: r.debit, side: "debit", fact: e.facts[0].fact }, { account: r.credit, side: "credit", fact: e.facts[0].fact }] })
	}
	return out
}

export function unposted(s: CloseState) {
	const pf = postingFacts(s)
	const posted = new Set(s.journal.filter((j) => j.status === "accepted").map((j) => j.ref))
	return [
		...pf.streams.map((x) => x.entry),
		...pf.payouts.filter((p) => p.settlement !== "not reconciled").flatMap((p) => [p.entry, ...(p.settlement === "converted" ? [`convert:${p.ref}`] : [])]),
		...pf.exceptions.map((x) => x.entry),
	].filter((r) => !posted.has(r))
}

export type { Payout }
