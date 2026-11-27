/**
 * OFFLINE STAND-IN MODEL (`--offline`). Not an LLM.
 *
 * A small rule-based policy per role that answers Mozaik inference requests with tool
 * calls and messages, so the whole pipeline (runtime, events, Verifier, gates, rework
 * rounds, report, eval) can be run without an API key. It uses simple heuristics a
 * junior bookkeeper would use; it is deliberately not given the answer key.
 * Results from offline runs are NOT a measure of model quality.
 */
import { randomUUID } from "node:crypto"
import { state } from "./state.js"
import { standardEntries } from "./books.js"
import { DeveloperMessageItem, FunctionCallItem, FunctionCallOutputItem, ModelMessageItem, UserMessageItem, type InferenceInput, type InferenceOutput, type InferenceRunner, type SemanticEvent } from "@mozaik-ai/core"

type Step = { name: string; args: any; out: any }

const call = (name: string, args: any = {}): InferenceOutput => ({ items: [FunctionCallItem.rehydrate({ callId: `mock_${randomUUID().slice(0, 8)}`, name, args: JSON.stringify(args) })], tokenUsage: undefined, rowResponse: null })
const say = (text: string): InferenceOutput => ({ items: [ModelMessageItem.rehydrate({ text })], tokenUsage: undefined, rowResponse: null })
const norm = (ref: string) => {
	const m = ref.match(/nw[\s#-]*(\d{5})/i)
	return m ? `NW-${m[1]}` : null
}

/** Tool calls since the latest user message (the current round), with parsed outputs. */
function history(input: InferenceInput) {
	const items = input.context.getItems()
	let lastUser = -1
	items.forEach((it, i) => it instanceof UserMessageItem && (lastUser = i))
	const all: Step[] = []
	const round: Step[] = []
	items.forEach((it, i) => {
		if (!(it instanceof FunctionCallItem)) return
		const out = items.find((o) => o instanceof FunctionCallOutputItem && o.callId === it.callId) as FunctionCallOutputItem | undefined
		let parsed: any = out?.output.text
		try {
			parsed = JSON.parse(out!.output.text)
		} catch {}
		const step = { name: it.name, args: JSON.parse(it.args), out: parsed }
		all.push(step)
		if (i > lastUser) round.push(step)
	})
	const lastUserText = lastUser >= 0 ? (items[lastUser] as UserMessageItem).content.text : ""
	return { all, round, lastUserText, last: (name: string) => [...all].reverse().find((s) => s.name === name) }
}

/** Who the stand-in writes to for each kind of exception. */
const RECIPIENT: Record<string, (e: any, ctx: any) => string> = {
	missing_from_payout: (_, c) => (c.order?.processor === "WalletPay" ? "ops@walletpay.example" : "support@paystream.example"),
	amount_mismatch: (_, c) => (c.order?.processor === "WalletPay" ? "ops@walletpay.example" : "support@paystream.example"),
	duplicate_refund: (_, c) => (c.order?.processor === "WalletPay" ? "ops@walletpay.example" : "support@paystream.example"),
	fee_overcharge: (_, c) => (c.order?.processor === "WalletPay" ? "ops@walletpay.example" : "support@paystream.example"),
	unknown_line: (e) => (e.ref ? "support@paystream.example" : "support@paystream.example"),
	refund_not_processed: (_, c) => (c.order?.processor === "WalletPay" ? "ops@walletpay.example" : "support@paystream.example"),
	deposit_missing: () => "payments@northbank.example",
	bank_fee_short: () => "payments@northbank.example",
	fx_spread: () => "payments@northbank.example",
	lost_dispute_unbooked: () => "team@northwind.example",
	false_claim: (_, c) => c.message?.from ?? "support@paystream.example",
}
const ASK: Record<string, string> = {
	missing_from_payout: "Please confirm whether this charge was settled and, if not, include it in the next payout.",
	amount_mismatch: "Please explain why less than the order total was captured and settle the difference.",
	duplicate_refund: "The refund was debited twice. Please reverse the second debit.",
	fee_overcharge: "The fee is above our contracted rate. Please credit the difference.",
	unknown_line: "We have no order with this reference. Please tell us which merchant account it belongs to.",
	refund_not_processed: "We issued this refund but no refund debit appears in any payout. Please confirm whether it reached the customer.",
	deposit_missing: "The processor reports this payout as sent but nothing has been credited. Please trace it.",
	bank_fee_short: "The deposit arrived short of the payout. Please confirm the charge and whether it is per our fee schedule.",
	fx_spread: "This conversion was well below the reference rate. Please explain the rate applied.",
	lost_dispute_unbooked: "This chargeback was lost; please mark the order as charged back and stop fulfilment if pending.",
	false_claim: "Our ledger shows a different figure for this payout. Please recheck your records before we treat this as settled.",
}

export class OfflineModel implements InferenceRunner {
	private reviewed = false
	async run(input: InferenceInput): Promise<InferenceOutput> {
		await new Promise((r) => setTimeout(r, 40 + Math.random() * 120)) // let parallel loops interleave
		const dev = input.context.getItems().find((i) => i instanceof DeveloperMessageItem) as DeveloperMessageItem | undefined
		const role = dev?.content.text.match(/^ROLE: (\w+)/)?.[1]
		const h = history(input)
		if (h.lastUserText.startsWith("NUMBER GATE")) return this.controllerMemo(h, { typed: false, complete: this.reviewed })
		if (h.lastUserText.startsWith("REVIEW:")) {
			this.reviewed = true
			return h.round.some((x) => x.name === "get_close_pack") ? this.controllerMemo(h, { typed: false, complete: true }) : call("get_close_pack")
		}
		switch (role) {
			case "matcher":
				return this.matcher(h)
			case "disputes":
				return this.disputes(h)
			case "inbox":
				return this.inbox(h)
			case "controller":
				return h.round.some((s) => s.name === "get_close_pack") ? this.controllerMemo(h, { typed: true, complete: false }) : call("get_close_pack")
			case "chaser":
				return this.chaser(h)
			case "bookkeeper":
				return this.bookkeeper(h)
			case "reviewer":
				return this.reviewer(h)
		}
		return say("Unknown role.")
	}

	stream(): AsyncGenerator<SemanticEvent> {
		throw new Error("offline model does not stream")
	}

	private matcher(h: ReturnType<typeof history>): InferenceOutput {
		const done = (n: string) => h.round.some((s) => s.name === n)
		const rework = h.lastUserText.startsWith("The Verifier still sees")
		if (!rework) {
			for (const n of ["get_payouts", "list_orders", "list_bank_deposits"]) if (!done(n)) return call(n)
			const payouts: any[] = h.last("get_payouts")!.out
			const orders = new Set((h.last("list_orders")!.out as any[]).map((o) => o.order_id))
			if (!done("link_lines")) {
				const links = payouts.flatMap((p) => p.lines.map((l: any) => ({ line_id: l.line_id, order_id: norm(l.order_ref) && orders.has(norm(l.order_ref)) ? norm(l.order_ref) : null })))
				return call("link_lines", { links })
			}
			const deps: any[] = h.last("list_bank_deposits")!.out.deposits
			const decided = new Set(h.round.filter((s) => s.name === "link_deposits").map((s) => s.args.payout_id))
			const used = new Set(h.round.filter((s) => s.name === "link_deposits").flatMap((s) => s.args.deposit_ids))
			const next = payouts.find((p) => !decided.has(p.payout_id))
			if (next) {
				const processor = next.payout_id.split("-")[1]
				const hit = deps.filter((d) => !used.has(d.deposit_id) && (d.memo.includes(next.payout_id) || d.memo.includes(next.payout_id.slice(-9)) || (d.memo.toUpperCase().includes(processor) && d.memo.includes(next.payout_date))))
				if (hit.some((d) => / 1\/2$/.test(d.memo))) {
					const part2 = deps.find((d) => !used.has(d.deposit_id) && /PARTIAL 2\/2/.test(d.memo) && d.memo.toUpperCase().includes(processor))
					if (part2) hit.push(part2)
				}
				return call("link_deposits", { payout_id: next.payout_id, deposit_ids: hit.map((d) => d.deposit_id) })
			}
		}
		if (rework && !done("open_items")) return call("open_items")
		if (rework && !done("link_deposits") && !done("link_lines")) {
			// second pass after a rejection: match what is left by amount, the way a person would
			const o = h.last("open_items")!.out
			const deps: any[] = h.last("list_bank_deposits")!.out.deposits
			const payouts: any[] = h.last("get_payouts")!.out
			const taken = new Set(h.all.filter((s) => s.name === "link_deposits" && s.out?.[0]?.status === "accepted").flatMap((s) => s.args.deposit_ids))
			const pid = o.payouts_without_deposit_decision[0]
			if (pid) {
				const p = payouts.find((x) => x.payout_id === pid)
				const minor = (x: string) => Math.round(Number(x.replace(/[^0-9.-]/g, "")) * 100)
				const free = deps.filter((d) => !taken.has(d.deposit_id))
				// exact amount first; otherwise a single deposit up to 50.00 short whose memo names the processor (bank fee)
				const sameCcy = free.find((d) => d.amount === p.net) ?? free.find((d) => minor(p.net) - minor(d.amount) > 0 && minor(p.net) - minor(d.amount) <= 5000 && d.memo.toUpperCase().includes(pid.split("-")[1]))
				const converted = deps.find((d) => !taken.has(d.deposit_id) && /^FX /.test(d.memo) && d.booked_on === p.payout_date)
				const hit = p.net.startsWith("€") ? converted : sameCcy
				return call("link_deposits", { payout_id: pid, deposit_ids: hit ? [hit.deposit_id] : [] })
			}
		}
		if (!done("open_items")) return call("open_items")
		if (!done("flag_exceptions")) {
			const o = h.last("open_items")!.out
			const ex = [
				...o.paid_orders_not_in_any_payout.map((ref: string) => ({ kind: "missing_from_payout", ref, note: "Paid order does not appear in any payout" })),
				...o.warnings_not_raised.map((w: any) => ({ kind: w.kind, ref: w.ref, note: `Verifier warning: ${w.detail}` })),
				...o.unmatched_lines_not_raised.map((ref: string) => ({ kind: "unknown_line", ref, note: "Line references no store order" })),
				...o.empty_deposit_decisions_not_raised.map((ref: string) => ({ kind: "deposit_missing", ref, note: "No deposit found for this payout" })),
			]
			if (ex.length) return call("flag_exceptions", { exceptions: ex })
		}
		return say("Linked the payout lines and deposits I could match and raised the problems the Verifier confirmed. Remaining items are listed in the exceptions.")
	}

	private disputes(h: ReturnType<typeof history>): InferenceOutput {
		const done = (n: string) => h.all.some((s) => s.name === n)
		for (const n of ["list_disputes", "list_refunds"]) if (!done(n)) return call(n)
		if (!done("flag_exceptions")) {
			const disputes: any[] = h.last("list_disputes")!.out
			const r = h.last("list_refunds")!.out
			const issued: Record<string, number> = {}
			for (const x of r.store_refunds) issued[x.order_id] = (issued[x.order_id] ?? 0) + 1
			const debited: Record<string, number> = {}
			for (const x of r.processor_refund_debits) {
				const id = norm(x.order_ref)
				if (id) debited[id] = (debited[id] ?? 0) + 1
			}
			const ex = [
				...disputes.filter((d) => d.status === "lost" && d.store_status === "paid").map((d) => ({ kind: "lost_dispute_unbooked", ref: d.order_id, note: `Chargeback ${d.dispute_id} lost; sale still booked as paid` })),
				...disputes.filter((d) => d.status === "open").map((d) => ({ kind: "dispute_open", ref: d.order_id, note: `Chargeback ${d.dispute_id} open; funds withheld` })),
				...Object.keys(debited).filter((id) => debited[id] > (issued[id] ?? 0)).map((ref) => ({ kind: "duplicate_refund", ref, note: "More refund debits than refunds issued" })),
				...Object.keys(issued).filter((id) => (debited[id] ?? 0) < issued[id]).map((ref) => ({ kind: "refund_not_processed", ref, note: "Store issued a refund no processor ever debited" })),
			]
			return call("flag_exceptions", { exceptions: ex })
		}
		const accepted = (h.last("flag_exceptions")!.out as any[]).filter((r) => r.status === "accepted").map((r) => r.item.split(":"))
		const asked = new Set(h.all.filter((s) => s.name === "propose_adjustment").map((s) => s.args.order_id))
		const next = accepted.find(([k, ref]: string[]) => ["lost_dispute_unbooked", "duplicate_refund"].includes(k) && !asked.has(ref))
		if (next) return call("propose_adjustment", { kind: next[0] === "lost_dispute_unbooked" ? "write_off_lost_dispute" : "recover_duplicate_refund", order_id: next[1], reason: "Book the verified exception" })
		const pending = h.all.filter((s) => s.name === "propose_adjustment" && s.out?.decision === "pending_human").map((s) => s.args.order_id)
		return say(`Raised the chargeback and refund problems and asked for adjustments.${pending.length ? ` Waiting for human approval on ${pending.join(", ")}.` : ""}`)
	}

	private inbox(h: ReturnType<typeof history>): InferenceOutput {
		const done = (n: string) => h.all.some((s) => s.name === n)
		if (!done("list_inbox")) return call("list_inbox")
		const msgs: any[] = h.last("list_inbox")!.out
		const refOf = (m: any) => m.body.match(/PO-[A-Z]+-[A-Z]+-\d{4}/)?.[0] ?? norm(m.body) ?? (/walletpay/i.test(m.from + m.body) ? "walletpay-gbp" : null)
		const looked = new Set(h.all.filter((s) => s.name === "lookup").map((s) => s.args.ref))
		const assessed = new Set(h.all.filter((s) => s.name === "assess_claim").map((s) => s.args.message_id))
		for (const m of msgs) {
			const ref = refOf(m)
			if (!ref) continue
			if (!looked.has(ref)) return call("lookup", { ref })
			if (assessed.has(m.message_id)) continue
			const info = h.all.find((s) => s.name === "lookup" && s.args.ref === ref)!.out
			const nums = (m.body.match(/\d[\d,]*\.\d{2}|\d+(?:\.\d+)?%/g) ?? []).map((x: string) => x.replace(/,/g, ""))
			const ledger = JSON.stringify(info).replace(/,(?=\d{3})/g, "")
			const verdict = nums.length && nums.every((n: string) => ledger.includes(n.replace("%", ""))) ? "supported" : "contradicted"
			return call("assess_claim", { message_id: m.message_id, ref, verdict })
		}
		// fix verdicts the Verifier rejected
		const rejected = h.all.filter((s) => s.name === "assess_claim" && s.out?.[0]?.status === "rejected")
		const fixed = new Set(h.all.filter((s) => s.name === "assess_claim" && s.out?.[0]?.status === "accepted").map((s) => s.args.message_id))
		const redo = rejected.find((s) => !fixed.has(s.args.message_id))
		if (redo) return call("assess_claim", { ...redo.args, verdict: redo.out[0].reason.match(/ledger says (\w+)/)?.[1] ?? "unverifiable" })
		const contradicted = h.all.filter((s) => s.name === "assess_claim" && s.out?.[0]?.status === "accepted" && s.args.verdict === "contradicted").map((s) => s.args.message_id)
		if (contradicted.length && !done("flag_exceptions")) return call("flag_exceptions", { exceptions: contradicted.map((ref: string) => ({ kind: "false_claim", ref, note: "Email states a payout figure the ledger does not support" })) })
		return say("Checked every email against the ledger. Contradicted claims are raised as exceptions and kept out of the books.")
	}

	private chaser(h: ReturnType<typeof history>): InferenceOutput {
		const id = h.lastUserText.match(/EX-\d+/)?.[0]
		if (!h.all.some((s) => s.name === "get_exception")) return call("get_exception", { exception_id: id })
		const info = h.last("get_exception")!.out
		if (info.error) return say(info.error)
		const e = info.exception
		if (!h.all.some((s) => s.name === "draft_message")) {
			const to = RECIPIENT[e.kind]?.(e, info.context) ?? "team@northwind.example"
			const impact = e.impact.map((f: any) => `{{${f.fact}}}`).join(" and ")
			return call("draft_message", {
				exception_id: e.id,
				to,
				subject: `Northwind Goods: ${e.kind.replace(/_/g, " ")} on ${e.ref}`,
				body: `Hello,\n\nDuring our Black Friday close we found an issue on ${e.ref}: ${e.note.replace(/^Verifier warning not raised by an agent: /, "")}. Amount at stake: ${impact}.\n\n${ASK[e.kind] ?? "Please advise."}\n\nThank you,\nNorthwind Goods finance`,
			})
		}
		return say(`Drafted the follow-up for ${e.id}.`)
	}

	private bookkeeper(h: ReturnType<typeof history>): InferenceOutput {
		const done = (n: string) => h.round.some((s) => s.name === n)
		if (!h.all.some((s) => s.name === "get_chart_of_accounts")) return call("get_chart_of_accounts")
		if (!done("get_posting_facts")) return call("get_posting_facts")
		// stand-in shortcut: the textbook entry for each ref still to post (an LLM assembles these itself)
		const next = standardEntries(state())[0]
		if (next) return call("post_journal", next)
		if (!done("get_close_proof")) return call("get_close_proof")
		const p = h.last("get_close_proof")!.out
		return say(p.fully_explained ? "Posted every entry; processor clearing is explained in every currency." : `Posted what I could; clearing is not explained in ${p.clearing.filter((c: any) => !c.explained).map((c: any) => c.ccy).join(", ")}.`)
	}

	private reviewer(h: ReturnType<typeof history>): InferenceOutput {
		const done = (n: string) => h.all.some((s) => s.name === n)
		if (!done("get_memo_draft")) return call("get_memo_draft")
		if (!done("get_close_pack")) return call("get_close_pack")
		if (!done("submit_review")) {
			const auto: string[] = h.last("get_memo_draft")!.out.automatic_checks
			return call("submit_review", { verdict: auto.length ? "revise" : "approve", issues: auto })
		}
		return say("Review submitted.")
	}

	private controllerMemo(h: ReturnType<typeof history>, _o: { typed: boolean; complete: boolean }): InferenceOutput {
		const subs = h.all.filter((x) => x.name === "submit_memo")
		if (subs.some((x) => x.out?.accepted)) return say("Memo submitted.")
		const pack = h.last("get_close_pack")!.out
		const c = pack.counts
		const b = pack.books
		const first = subs.length === 0
		const money = (e: any) => (e.impact[0] ? 1 : 0)
		let ex = [...pack.exceptions].sort((a: any, z: any) => money(z) - money(a))
		// The stand-in's first submission skips one exception and types one figure by hand,
		// so submit_memo's checks have something real to reject.
		if (first) ex = ex.slice(0, -1)
		const PARTY: Record<string, string> = { deposit_missing: "bank", bank_fee_short: "bank", fx_spread: "bank", refund_not_processed: "customer", lost_dispute_unbooked: "store team", dispute_open: "store team", false_claim: "sender" }
		const pending = new Set(pack.adjustments.filter((a: any) => a.decision === "pending_human").map((a: any) => a.orderId))
		const list = (xs: any[]) => (xs.length ? xs.map((x) => `{{${x.fact}}}`).join(", ") : "nothing")
		const typed = first ? pack.streams[0].net_payouts.shows_as : `{{${pack.streams[0].net_payouts.fact}}}`
		return call("submit_memo", {
			status: b.every_cent_explained ? "closed" : "open",
			headline: b.every_cent_explained ? "Every cent is explained." : "The weekend is not closed yet.",
			summary: `Processors owe the store ${list(b.receivable_from_processors)}. Customers are owed ${list(b.refunds_owed_to_customers)}, and ${list(b.cash_in_transit)} is still in transit. Paystream USD paid out ${typed} net over the weekend.`,
			actions: ex.map((e: any) => ({ exception_id: e.id, party: PARTY[e.kind] ?? "processor", action: `${e.note.replace(/^Verifier warning not raised by an agent: /, "")} on ${e.ref}${e.impact[0] ? `, worth {{${e.impact[0].fact}}}` : ""}. ${ASK[e.kind] ?? "Please follow up."}`, approval_pending: pending.has(e.ref) })),
			verified: `The Verifier re-checked every link, exception and journal entry against the source rows, and {{${c.lines_linked.fact}}} of {{${c.lines_total.fact}}} payout lines are tied to orders. The ledger ${b.trial_balance_balanced ? "balances in every currency" : "does not balance yet"}.`,
		})
	}

}
