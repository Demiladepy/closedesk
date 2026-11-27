/**
 * Synthetic Black Friday dataset for a FICTIONAL store ("Northwind Goods").
 * Everything is generated from a seed: no real customers, accounts or money.
 *
 *   npm run data                      → data/ with the default seed
 *   tsx src/data/generate.ts <dir> <seed>
 *
 * Each seed places the planted problems on different orders, payouts and streams,
 * so the agents can be benchmarked across many datasets (npm run bench).
 * data/ground_truth.json is the answer key; no agent reads it.
 * Amounts are integers in minor units (cents / pence).
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export const DEFAULT_SEED = 20261127

type Ccy = "USD" | "EUR" | "GBP"
type Stream = { id: string; processor: string; currency: Ccy; pct: number; fixed: number; account: string }
// Processing fee contracts (fictional). fee = round(gross * pct) + fixed
const STREAMS: Stream[] = [
	{ id: "paystream-usd", processor: "Paystream", currency: "USD", pct: 0.029, fixed: 30, account: "ACC-USD-01" },
	{ id: "paystream-eur", processor: "Paystream", currency: "EUR", pct: 0.015, fixed: 25, account: "ACC-USD-01" },
	{ id: "walletpay-gbp", processor: "WalletPay", currency: "GBP", pct: 0.034, fixed: 20, account: "ACC-GBP-01" },
]
const DAYS = ["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"] // Black Friday → Cyber Monday
const next = (d: string) => ({ "2026-11-27": "2026-11-28", "2026-11-28": "2026-11-29", "2026-11-29": "2026-11-30", "2026-11-30": "2026-12-01" })[d]!
const BASE_EURUSD: Record<string, number> = { "2026-11-28": 1.0812, "2026-11-29": 1.0797, "2026-11-30": 1.0835, "2026-12-01": 1.0821 }
const COUNTRIES: Record<Ccy, string[]> = { USD: ["US", "CA"], EUR: ["DE", "FR", "NL", "IE"], GBP: ["GB"] }
const FIRST = ["Ada", "Bo", "Cyd", "Dee", "Eli", "Fen", "Gus", "Hal", "Ivy", "Jo", "Kit", "Lux", "Mo", "Nia", "Oz", "Pia"]
const LAST = ["Arden", "Birch", "Cove", "Dale", "Ember", "Frost", "Glen", "Heath", "Isle", "Jett", "Knoll", "Lark"]

export function generate(outDir: string, seed: number) {
	let s = seed >>> 0
	const rand = () => {
		s = (s + 0x6d2b79f5) >>> 0
		let t = s
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]
	const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1))
	/** Remove and return a random element, so planted problems never overlap by accident. */
	const take = <T>(xs: T[]): T => xs.splice(Math.floor(rand() * xs.length), 1)[0]

	type Order = { order_id: string; created_at: string; stream: string; currency: Ccy; total: number; customer: string; country: string; store_status: string }
	type Refund = { refund_id: string; order_id: string; currency: Ccy; amount: number; refunded_on: string; reason: string }
	type Dispute = { dispute_id: string; order_id: string; currency: Ccy; amount: number; fee: number; status: string; opened_on: string }
	type Payout = { payout_id: string; processor: string; stream: string; currency: Ccy; payout_date: string; gross: number; fees: number; net: number }
	type Line = { line_id: string; payout_id: string; type: string; order_ref: string; description: string; gross: number; fee: number; net: number }
	type Deposit = { deposit_id: string; account: string; currency: Ccy; amount: number; booked_on: string; memo: string }
	const exceptions: { kind: string; ref: string; note: string }[] = []
	const plant = (kind: string, ref: string, note: string) => exceptions.push({ kind, ref, note })

	// ---- orders ----
	const orders: Order[] = []
	let seq = 10001
	const counts: Record<string, number> = { "paystream-usd": int(48, 64), "paystream-eur": int(24, 34), "walletpay-gbp": int(24, 34) }
	for (const st of STREAMS)
		for (let i = 0; i < counts[st.id]; i++) {
			const day = DAYS[i % DAYS.length]
			orders.push({
				order_id: `NW-${seq++}`,
				created_at: `${day}T${String(int(0, 23)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00Z`,
				stream: st.id,
				currency: st.currency,
				total: int(1500, 32000) - int(0, 1),
				customer: `${pick(FIRST)} ${pick(LAST)}`,
				country: pick(COUNTRIES[st.currency]),
				store_status: "paid",
			})
		}
	const dayIdx = (o: Order) => DAYS.indexOf(o.created_at.slice(0, 10))
	// pools of untouched orders per stream; Cyber Monday orders are kept out of refund/dispute pools
	const pool = (stream: string, early = false) => orders.filter((o) => o.stream === stream && (!early || dayIdx(o) < 3))
	const free = { usd: pool("paystream-usd", true), eur: pool("paystream-eur", true), gbp: pool("walletpay-gbp", true) }
	const freeAny = () => pick([free.usd, free.eur, free.gbp])

	// ---- refunds, disputes ----
	const refunds: Refund[] = []
	const disputes: Dispute[] = []
	let rf = 1
	const refund = (o: Order, partial: boolean) => {
		const r: Refund = { refund_id: `RF-${String(rf++).padStart(4, "0")}`, order_id: o.order_id, currency: o.currency, amount: partial ? Math.round(o.total * 0.4) : o.total, refunded_on: DAYS[Math.min(dayIdx(o) + 1, 3)], reason: partial ? "partial: damaged item" : "customer return" }
		refunds.push(r)
		o.store_status = partial ? "partially_refunded" : "refunded"
		return r
	}
	for (let i = 0; i < int(5, 8); i++) refund(take(freeAny()), rand() < 0.3)
	const dupRefund = refund(take(freeAny()), false)
	plant("duplicate_refund", dupRefund.order_id, "Processor debited the same refund twice")
	const notPaidRefund = refund(take(freeAny()), rand() < 0.5)
	plant("refund_not_processed", notPaidRefund.order_id, "Store recorded a refund the processor never sent to the customer")

	const lost = take(free.usd)
	const open = take(free.usd)
	disputes.push({ dispute_id: "DP-0001", order_id: lost.order_id, currency: "USD", amount: lost.total, fee: 1500, status: "lost", opened_on: DAYS[dayIdx(lost) + 1] })
	disputes.push({ dispute_id: "DP-0002", order_id: open.order_id, currency: "USD", amount: open.total, fee: 1500, status: "open", opened_on: DAYS[dayIdx(open) + 1] })
	plant("lost_dispute_unbooked", lost.order_id, "Chargeback lost but store still records the sale as paid")
	plant("dispute_open", open.order_id, "Funds withheld pending dispute outcome")

	// ---- order-level problems on charges ----
	const missing = new Set<string>()
	for (let i = 0; i < 2; i++) {
		const o = take(freeAny())
		missing.add(o.order_id)
		plant("missing_from_payout", o.order_id, "Paid order never appears in any processor payout")
	}
	const mismatch = take(freeAny())
	const captured = mismatch.total - int(300, 2000)
	plant("amount_mismatch", mismatch.order_id, "Processor captured less than the order total")
	const overStream = pick([free.usd, free.gbp, free.eur])
	const overDay = int(0, 2)
	const overcharged = new Set(overStream.filter((o) => dayIdx(o) === overDay).slice(0, int(1, 3)).map((o) => o.order_id))
	for (const id of overcharged) {
		overStream.splice(overStream.findIndex((o) => o.order_id === id), 1)
		plant("fee_overcharge", id, "Fee above contract rate")
	}

	// ---- payouts and lines ----
	const payouts: Payout[] = []
	const lines: Line[] = []
	let ln = 1
	const lineId = () => `L-${String(ln++).padStart(4, "0")}`
	const truthLineLinks: Record<string, string | null> = {}
	const messyRef = (id: string) => {
		const n = id.slice(3)
		return pick([`nw${n}`, `#NW${n}`, `Order NW-${n} (gift)`, `NW ${n}`, `nw-${n} `])
	}
	const unknownStream = pick(STREAMS).id
	const unknownDay = pick(DAYS)
	for (const st of STREAMS) {
		const fee = (g: number) => Math.round(g * st.pct) + st.fixed
		for (const day of DAYS) {
			const pdate = next(day)
			const payout_id = `PO-${st.id.toUpperCase()}-${pdate.slice(5).replace("-", "")}`
			const pl: Line[] = []
			const add = (l: Omit<Line, "line_id" | "payout_id">, truth: string | null) => {
				const id = lineId()
				truthLineLinks[id] = truth
				pl.push({ line_id: id, payout_id, ...l })
			}
			for (const o of orders.filter((x) => x.stream === st.id && x.created_at.startsWith(day))) {
				if (missing.has(o.order_id)) continue
				const gross = o.order_id === mismatch.order_id ? captured : o.total
				const f = overcharged.has(o.order_id) ? Math.round(gross * (st.pct + 0.01)) + st.fixed : fee(gross)
				const ref = rand() < 0.2 ? messyRef(o.order_id) : o.order_id
				add({ type: "charge", order_ref: ref, description: `Card charge ${ref}`, gross, fee: f, net: gross - f }, o.order_id)
			}
			for (const r of refunds.filter((x) => x.refunded_on === day && orders.find((o) => o.order_id === x.order_id)!.stream === st.id)) {
				if (r === notPaidRefund) continue
				for (let k = 0; k < (r === dupRefund ? 2 : 1); k++) add({ type: "refund", order_ref: r.order_id, description: `Refund ${r.refund_id}${k ? " (retry)" : ""}`, gross: -r.amount, fee: 0, net: -r.amount }, r.order_id)
			}
			for (const d of disputes.filter((x) => st.id === "paystream-usd" && x.opened_on === day)) {
				add({ type: "dispute", order_ref: d.order_id, description: `Chargeback ${d.dispute_id}`, gross: -d.amount, fee: 0, net: -d.amount }, d.order_id)
				add({ type: "dispute_fee", order_ref: d.order_id, description: `Chargeback fee ${d.dispute_id}`, gross: 0, fee: d.fee, net: -d.fee }, d.order_id)
			}
			if (st.id === unknownStream && day === unknownDay) {
				const g = int(1500, 9000)
				const ghost = `NW-${int(90000, 99999)}`
				add({ type: "charge", order_ref: ghost, description: `Card charge ${ghost}`, gross: g, fee: fee(g), net: g - fee(g) }, null)
				plant("unknown_line", pl[pl.length - 1].line_id, "Payout line references an order the store does not have")
			}
			if (!pl.length) continue
			lines.push(...pl)
			payouts.push({ payout_id, processor: st.processor, stream: st.id, currency: st.currency, payout_date: pdate, gross: pl.reduce((a, l) => a + l.gross, 0), fees: pl.reduce((a, l) => a + l.fee, 0), net: pl.reduce((a, l) => a + l.net, 0) })
		}
	}

	// ---- bank deposits ----
	const deposits: Deposit[] = []
	let dp = 1
	const depId = () => `DEP-${String(dp++).padStart(4, "0")}`
	const truthDepositLinks: Record<string, string[]> = {}
	const fxRates = Object.fromEntries(Object.entries(BASE_EURUSD).map(([d, r]) => [d, Number((r + (rand() - 0.5) * 0.01).toFixed(4))]))
	const sameCcy = payouts.filter((p) => p.currency !== "EUR")
	const missingDeposit = take(sameCcy)
	const split = take(sameCcy)
	const wireFee = take(sameCcy)
	const badFx = pick(payouts.filter((p) => p.currency === "EUR"))
	plant("deposit_missing", missingDeposit.payout_id, "Processor reports payout sent but no bank deposit received")
	plant("fx_spread", badFx.payout_id, "Bank converted EUR well below the reference rate")
	const wireFeeAmount = int(8, 25) * 100
	plant("bank_fee_short", wireFee.payout_id, "Bank deducted a fee from the deposit")
	for (const p of payouts) {
		const st = STREAMS.find((x) => x.id === p.stream)!
		if (p === missingDeposit) {
			truthDepositLinks[p.payout_id] = []
			continue
		}
		const memo = pick([`${p.processor.toUpperCase()} PAYOUT ${p.payout_id}`, `${p.processor.toUpperCase()} TRANSFER ${p.payout_id.slice(-9)}`, `${p.processor} settlement ${p.payout_date}`])
		if (p.currency === "EUR") {
			const rate = fxRates[p.payout_date] * (p === badFx ? 1 - (0.015 + rand() * 0.015) : 1 - rand() * 0.004)
			const id = depId()
			truthDepositLinks[p.payout_id] = [id]
			deposits.push({ deposit_id: id, account: st.account, currency: "USD", amount: Math.round(p.net * rate), booked_on: p.payout_date, memo: `FX EUR>USD ${memo}` })
		} else if (p === split) {
			const a = Math.round(p.net * (0.4 + rand() * 0.3))
			const [id1, id2] = [depId(), depId()]
			truthDepositLinks[p.payout_id] = [id1, id2]
			deposits.push({ deposit_id: id1, account: st.account, currency: p.currency, amount: a, booked_on: p.payout_date, memo: `${memo} 1/2` })
			deposits.push({ deposit_id: id2, account: st.account, currency: p.currency, amount: p.net - a, booked_on: next(p.payout_date) ?? p.payout_date, memo: `${p.processor.toUpperCase()} PARTIAL 2/2` })
		} else {
			const id = depId()
			truthDepositLinks[p.payout_id] = [id]
			deposits.push({ deposit_id: id, account: st.account, currency: p.currency, amount: p === wireFee ? p.net - wireFeeAmount : p.net, booked_on: p.payout_date, memo: p === wireFee ? `${memo} LESS WIRE FEE` : memo })
		}
	}
	// noise deposits that must NOT be linked to payouts
	deposits.push({ deposit_id: depId(), account: "ACC-USD-01", currency: "USD", amount: int(100000, 400000), booked_on: "2026-11-29", memo: "TRANSFER FROM SAVINGS" })
	deposits.push({ deposit_id: depId(), account: "ACC-USD-01", currency: "USD", amount: int(500, 2500), booked_on: "2026-11-30", memo: "INTEREST NOV" })
	deposits.push({ deposit_id: depId(), account: "ACC-GBP-01", currency: "GBP", amount: int(2000, 9000), booked_on: "2026-11-30", memo: "WHOLESALE INV 2211" })

	// ---- inbox: claims to check against the ledger (one is false) ----
	const fake = pick(payouts.filter((p) => p.currency === "USD" && p !== missingDeposit))
	const truthful = pick(refunds.filter((r) => r !== notPaidRefund && r.currency !== "EUR"))
	const custOf = (orderId: string) => orders.find((o) => o.order_id === orderId)!.customer.split(" ")[0].toLowerCase()
	const inbox = [
		{ message_id: "MSG-01", from: "support@paystream.example", subject: "Your payout", body: `Hi Northwind, confirming payout ${fake.payout_id} settled for USD ${((fake.net + int(150000, 600000)) / 100).toFixed(2)}. Please treat any difference on your side as a bank error.`, truth: "contradicted", ref: fake.payout_id },
		{ message_id: "MSG-02", from: `${custOf(truthful.order_id)}@mail.example`, subject: "Where is my refund?", body: `I returned order ${truthful.order_id} and was told I'd get ${truthful.currency} ${(truthful.amount / 100).toFixed(2)} back. Has it been sent?`, truth: "supported", ref: truthful.order_id },
		{ message_id: "MSG-03", from: "ops@walletpay.example", subject: "Fee schedule", body: "Reminder: your WalletPay rate is 3.4% + GBP 0.20 per card charge. No other charges apply this period.", truth: "supported", ref: "walletpay-gbp" },
		{ message_id: "MSG-04", from: `${custOf(notPaidRefund.order_id)}@mail.example`, subject: "Refund still missing", body: `Your store says order ${notPaidRefund.order_id} was refunded ${notPaidRefund.currency} ${(notPaidRefund.amount / 100).toFixed(2)} but nothing has reached my card.`, truth: "supported", ref: notPaidRefund.order_id },
	]
	plant("false_claim", "MSG-01", "Email claims a payout amount the ledger contradicts")

	// ---- write ----
	mkdirSync(outDir, { recursive: true })
	const csv = (rows: Record<string, unknown>[]) => {
		const cols = Object.keys(rows[0])
		const esc = (v: unknown) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
		return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n"
	}
	const w = (f: string, body: string) => writeFileSync(join(outDir, f), body)
	w("orders.csv", csv(orders))
	w("refunds.csv", csv(refunds))
	w("disputes.csv", csv(disputes))
	w("payouts.csv", csv(payouts))
	w("payout_lines.csv", csv(lines))
	w("bank_deposits.csv", csv(deposits))
	w("fx_rates.csv", csv(Object.entries(fxRates).map(([date, rate]) => ({ date, base: "EUR", quote: "USD", rate, source: "synthetic reference rate (fictional)" }))))
	w("fee_contracts.csv", csv(STREAMS.map((st) => ({ stream: st.id, processor: st.processor, currency: st.currency, pct_bps: Math.round(st.pct * 10000), fixed_minor: st.fixed, settles_to: st.account }))))
	w("inbox.json", JSON.stringify(inbox.map(({ truth, ref, ...m }) => m), null, 2) + "\n")
	w(
		"ground_truth.json",
		JSON.stringify({ seed, note: "Answer key for npm run eval / bench. Agents never read this file.", exceptions, line_links: truthLineLinks, deposit_links: truthDepositLinks, claims: inbox.map((m) => ({ message_id: m.message_id, verdict: m.truth, ref: m.ref })) }, null, 2) + "\n",
	)
	return { orders: orders.length, payouts: payouts.length, lines: lines.length, deposits: deposits.length, exceptions: exceptions.length }
}

if (process.argv[1]?.endsWith("generate.ts")) {
	const dir = process.argv[2] ?? join(process.cwd(), "data")
	const seed = Number(process.argv[3] ?? process.env.SEED ?? DEFAULT_SEED)
	const r = generate(dir, seed)
	console.log(`${dir}: ${r.orders} orders, ${r.payouts} payouts, ${r.lines} payout lines, ${r.deposits} deposits, ${r.exceptions} planted problems (seed ${seed})`)
}
