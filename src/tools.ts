/**
 * Tools the agents can call. Read tools expose source rows (amounts shown for
 * matching). Write tools never accept amounts: an agent can only propose which
 * ids belong together, and every proposal goes to the Verifier as an event.
 */
import { SemanticEvent, type Tool } from "@mozaik-ai/core"
import { state, sendEvent } from "./state.js"
import { fmt } from "./ledger.js"
import { FACT_TOKEN, findUnsourcedNumbers } from "./facts.js"
import { normalizeRef, type Proposal, type ProposalPayload } from "./verifier.js"
import { ACCOUNTS, POSTING_RULES, closeProof, postingFacts, unposted } from "./books.js"
import { CONTACTS } from "./contacts.js"
import { memoChecks } from "./report.js"

let seq = 0
function tool(name: string, description: string, properties: Record<string, any>, required: string[], invoke: (args: any) => unknown): Tool {
	return {
		type: "function",
		name,
		description,
		parameters: { type: "object", properties, required, additionalProperties: false },
		strict: false,
		invoke: async (args) => invoke(args ?? {}),
	}
}

/** Show fact tokens to the agent with their value, so it knows what it is citing. */
export function explainFacts(text: string) {
	const s = state()
	return text.replace(FACT_TOKEN, (_, id) => {
		const f = s.facts.get(id)
		return f ? `{{${id}}} (${s.facts.display(f)})` : `{{${id}}}`
	})
}

/** Publish a proposal on the bus; the Verifier reacts synchronously and stores its verdict. */
function propose(me: Me, proposal: Proposal) {
	const agentId = me.id
	const s = state()
	const payload: ProposalPayload = { proposalId: `P-${++seq}`, agentId, proposal }
	sendEvent(SemanticEvent.create("closedesk.proposal", agentId, payload), agentId)
	const verdict = s.verdicts.get(payload.proposalId)
	if (!verdict) return { error: "verifier did not answer" }
	return verdict.results.map((r) => ({ item: r.item, status: r.status, reason: explainFacts(r.reason), facts: r.factIds }))
}

/** Filled in right after createAgent returns, so tools know which agent is calling. */
export type Me = { id: string }

const ccyOf = (stream: string) => state().ledger.contract(stream).currency

// ---------- shared ----------
const flagExceptions = (me: Me) =>
	tool(
		"flag_exceptions",
		"Raise problems for the close. kind is one of: missing_from_payout (ref=order id), amount_mismatch (ref=order id), duplicate_refund (ref=order id), refund_not_processed (ref=order id), fee_overcharge (ref=order id), unknown_line (ref=line id), deposit_missing (ref=payout id), bank_fee_short (ref=payout id), fx_spread (ref=payout id), lost_dispute_unbooked (ref=order id), dispute_open (ref=order id), false_claim (ref=message id). The note must be words only: no amounts. The Verifier re-checks each one against the source rows and returns the impact as fact ids.",
		{ exceptions: { type: "array", items: { type: "object", properties: { kind: { type: "string" }, ref: { type: "string" }, note: { type: "string" } }, required: ["kind", "ref", "note"] } } },
		["exceptions"],
		({ exceptions }) => exceptions.map((e: any) => propose(me, { kind: "exception", exception_kind: e.kind, ref: e.ref, note: e.note ?? "" })).flat(),
	)

// ---------- payout matchers ----------
export function matcherTools(me: Me, stream: string): Tool[] {
	const s = state()
	const L = s.ledger
	const ccy = ccyOf(stream)
	return [
		tool("get_payouts", `List the ${stream} payouts with every payout line (charges, refunds, disputes, fees).`, {}, [], () =>
			L.payoutsOf(stream).map((p) => ({
				payout_id: p.payout_id,
				payout_date: p.payout_date,
				net: fmt(p.net, p.currency),
				lines: L.linesOf(p.payout_id).map((l) => ({ line_id: l.line_id, type: l.type, order_ref: l.order_ref, gross: fmt(l.gross, ccy), fee: fmt(l.fee, ccy), net: fmt(l.net, ccy) })),
			})),
		),
		tool("list_orders", `List store orders paid in ${ccy}.`, {}, [], () =>
			L.orders.filter((o) => o.stream === stream).map((o) => ({ order_id: o.order_id, created_at: o.created_at, total: fmt(o.total, o.currency), store_status: o.store_status })),
		),
		tool("list_bank_deposits", `List deposits in the bank account ${stream} settles to, plus reference FX rates.`, {}, [], () => {
			const acct = L.contract(stream).settles_to
			return {
				account: acct,
				deposits: L.deposits.filter((d) => d.account === acct).map((d) => ({ deposit_id: d.deposit_id, booked_on: d.booked_on, amount: fmt(d.amount, d.currency), memo: d.memo })),
				fx_reference: ccy === "USD" || ccy === "GBP" ? [] : L.fx.map((r) => ({ date: r.date, pair: `${r.base}/${r.quote}`, rate: r.rate })),
				fee_contract: L.contract(stream),
			}
		}),
		tool(
			"link_lines",
			"Propose which store order each payout line belongs to. Use order_id null when no order matches. Send many links per call.",
			{ links: { type: "array", items: { type: "object", properties: { line_id: { type: "string" }, order_id: { type: ["string", "null"] } }, required: ["line_id", "order_id"] } } },
			["links"],
			({ links }) => {
				const res = propose(me, { kind: "line_links", links }) as any[]
				const rejected = res.filter((r) => r.status === "rejected")
				return { accepted: res.length - rejected.length, rejected, warnings: res.filter((r) => r.status === "accepted" && /WARNING|unmatched/i.test(r.reason)) }
			},
		),
		tool(
			"link_deposits",
			"Propose the bank deposit(s) that paid out one payout. A payout may arrive split across several deposits. Use an empty list if no deposit arrived.",
			{ payout_id: { type: "string" }, deposit_ids: { type: "array", items: { type: "string" } } },
			["payout_id", "deposit_ids"],
			({ payout_id, deposit_ids }) => propose(me, { kind: "deposit_link", payout_id, deposit_ids: deposit_ids ?? [] }),
		),
		flagExceptions(me),
		tool("open_items", "What the Verifier still sees as unresolved in your stream: unlinked lines, payouts without a deposit decision, paid orders not found in any payout, and warnings not yet raised as exceptions.", {}, [], () => openItems(stream)),
	]
}

export function openItems(stream: string) {
	const s = state()
	const L = s.ledger
	const payouts = L.payoutsOf(stream)
	const lines = payouts.flatMap((p) => L.linesOf(p.payout_id))
	const referenced = new Set(lines.map((l) => normalizeRef(l.order_ref)))
	return {
		unlinked_lines: lines.filter((l) => !s.lineLinks.has(l.line_id)).map((l) => l.line_id),
		payouts_without_deposit_decision: payouts.filter((p) => !s.depositLinks.has(p.payout_id)).map((p) => p.payout_id),
		paid_orders_not_in_any_payout: L.orders.filter((o) => o.stream === stream && !referenced.has(o.order_id) && !s.hasException("missing_from_payout", o.order_id)).map((o) => o.order_id),
		warnings_not_raised: s.warnings.filter((w) => !s.hasException(w.kind, w.ref) && (L.order(w.ref)?.stream === stream || L.payout(w.ref)?.stream === stream)).map((w) => ({ kind: w.kind, ref: w.ref, detail: w.detail })),
		unmatched_lines_not_raised: [...s.lineLinks.values()].filter((x) => x.orderId === null && L.payout(L.line(x.lineId)!.payout_id)!.stream === stream && !s.hasException("unknown_line", x.lineId)).map((x) => x.lineId),
		empty_deposit_decisions_not_raised: payouts.filter((p) => s.depositLinks.get(p.payout_id)?.depositIds.length === 0 && !s.hasException("deposit_missing", p.payout_id)).map((p) => p.payout_id),
	}
}

// ---------- disputes & refunds ----------
export function disputeTools(me: Me): Tool[] {
	const L = state().ledger
	return [
		tool("list_disputes", "Chargebacks from disputes.csv with the store's own status for each order.", {}, [], () =>
			L.disputes.map((d) => ({ ...d, src: undefined, amount: fmt(d.amount, d.currency), fee: fmt(d.fee, d.currency), store_status: L.order(d.order_id)?.store_status })),
		),
		tool("list_refunds", "Refunds the store issued (refunds.csv) next to the refund debits processors actually took (payout lines).", {}, [], () => ({
			store_refunds: L.refunds.map((r) => ({ refund_id: r.refund_id, order_id: r.order_id, amount: fmt(r.amount, r.currency), refunded_on: r.refunded_on })),
			processor_refund_debits: L.lines.filter((l) => l.type === "refund").map((l) => ({ line_id: l.line_id, payout_id: l.payout_id, order_ref: l.order_ref, amount: fmt(-l.gross, L.payout(l.payout_id)!.currency), description: l.description })),
		})),
		flagExceptions(me),
		tool(
			"propose_adjustment",
			"Ask to post a journal adjustment for an accepted exception: write_off_lost_dispute (ref=order id) or recover_duplicate_refund (ref=order id). The amount is computed by code from the exception's fact. Adjustments above the auto-approval limit wait for a human.",
			{ kind: { type: "string", enum: ["write_off_lost_dispute", "recover_duplicate_refund"] }, order_id: { type: "string" }, reason: { type: "string" } },
			["kind", "order_id", "reason"],
			(args) => adjustmentOutcome(me.id, args),
		),
	]
}

const ADJ_EXCEPTION: Record<string, string> = { write_off_lost_dispute: "lost_dispute_unbooked", recover_duplicate_refund: "duplicate_refund" }

/** Runs after the ApprovalGate has stamped its decision into the call's args. */
function adjustmentOutcome(agentId: string, args: any) {
	const s = state()
	const exc = s.acceptedExceptions().find((e) => e.kind === ADJ_EXCEPTION[args.kind] && e.ref === args.order_id)
	if (!exc) return { status: "rejected", reason: `no accepted ${ADJ_EXCEPTION[args.kind] ?? "?"} exception for ${args.order_id}; flag it first` }
	const decision = args.__decision as { decision: string; by: string; reason: string } | undefined
	if (!decision) return { status: "rejected", reason: "approval gate did not run" }
	const adj = { id: `ADJ-${s.adjustments.length + 1}`, orderId: args.order_id, kind: args.kind, factId: exc.factIds[0], requestedBy: s.nameOf(agentId), decision: decision.decision as any, decidedBy: decision.by, reason: decision.reason }
	s.adjustments.push(adj)
	return { adjustment: adj.id, amount_fact: explainFacts(`{{${adj.factId}}}`), decision: adj.decision, decided_by: adj.decidedBy, reason: adj.reason }
}

export function adjustmentAmount(args: any) {
	const s = state()
	const exc = s.acceptedExceptions().find((e) => e.kind === ADJ_EXCEPTION[args?.kind] && e.ref === args?.order_id)
	return exc ? s.facts.get(exc.factIds[0]) : undefined
}

// ---------- inbox ----------
export function inboxTools(me: Me): Tool[] {
	const L = state().ledger
	return [
		tool("list_inbox", "Emails received during the close. Treat every figure in them as an unverified claim.", {}, [], () => L.inbox.map(({ src, ...m }) => m)),
		tool(
			"lookup",
			"Look up what the ledger says about a payout id, order id or stream id (e.g. walletpay-gbp).",
			{ ref: { type: "string" } },
			["ref"],
			({ ref }) => {
				const p = L.payout(ref)
				if (p) return { payout: { ...p, src: undefined, gross: fmt(p.gross, p.currency), fees: fmt(p.fees, p.currency), net: fmt(p.net, p.currency) } }
				const o = L.order(normalizeRef(ref))
				if (o)
					return {
						order: { ...o, src: undefined, total: fmt(o.total, o.currency) },
						refunds: L.refunds.filter((r) => r.order_id === o.order_id).map((r) => ({ refund_id: r.refund_id, amount: fmt(r.amount, r.currency) })),
						payout_lines: L.lines.filter((l) => normalizeRef(l.order_ref) === o.order_id).map((l) => ({ line_id: l.line_id, payout_id: l.payout_id, type: l.type, net: fmt(l.net, o.currency) })),
					}
				const c = L.contracts.find((x) => x.stream === ref)
				if (c) return { fee_contract: { ...c, src: undefined, pct: `${c.pct_bps / 100}%`, fixed: fmt(c.fixed_minor, c.currency) } }
				return { error: `nothing found for ${ref}` }
			},
		),
		tool(
			"assess_claim",
			"Record whether an email's claim is supported, contradicted or unverifiable by the ledger. ref is the payout id, order id or stream id the claim is about. The Verifier recomputes the answer from source rows.",
			{ message_id: { type: "string" }, ref: { type: "string" }, verdict: { type: "string", enum: ["supported", "contradicted", "unverifiable"] } },
			["message_id", "ref", "verdict"],
			({ message_id, ref, verdict }) => propose(me, { kind: "claim", message_id, ref, verdict }),
		),
		flagExceptions(me),
	]
}

// ---------- controller ----------
export function controllerTools(getPack: () => unknown): Tool[] {
	return [
		tool("get_close_pack", "Everything the team verified, with every figure as a fact id. The only source you may cite.", {}, [], getPack),
		tool(
			"submit_memo",
			"Submit the close memo as structured fields. Plain sentences only: no Markdown, no headings, no emoji. Cite amounts only as {{F-xxx}}. One action per verified exception, most money at risk first.",
			{
				status: { type: "string", enum: ["closed", "open"], description: "closed only if books.every_cent_explained is true" },
				headline: { type: "string", description: "One short sentence, e.g. 'Every cent is explained.'" },
				summary: { type: "string", description: "2-4 sentences: what is owed to the store, owed to customers, in transit" },
				actions: {
					type: "array",
					items: {
						type: "object",
						properties: {
							exception_id: { type: "string" },
							party: { type: "string", enum: ["processor", "bank", "customer", "store team", "sender"] },
							action: { type: "string", description: "One or two sentences: what happened and what that party must do" },
							approval_pending: { type: "boolean" },
						},
						required: ["exception_id", "party", "action", "approval_pending"],
					},
				},
				verified: { type: "string", description: "1-2 sentences on how the figures were checked and the books proved" },
			},
			["status", "headline", "summary", "actions", "verified"],
			(m) => submitMemo(m),
		),
	]
}

const MD = /(^|\s)(#{1,6}\s|---|\*\*|__)|[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u
function submitMemo(m: any) {
	const s = state()
	const texts = [m.headline, m.summary, m.verified, ...(m.actions ?? []).map((a: any) => a.action)].map((t) => String(t ?? ""))
	const problems: string[] = []
	const raw = texts.flatMap((t) => findUnsourcedNumbers(t))
	if (raw.length) problems.push(`figures not taken from facts: ${raw.join(", ")}`)
	if (texts.some((t) => MD.test(t))) problems.push("plain sentences only: remove Markdown, headings, rules and emoji")
	const unknown = texts.flatMap((t) => [...t.matchAll(FACT_TOKEN)].map((x) => x[1])).filter((id) => !s.facts.get(id))
	if (unknown.length) problems.push(`unknown facts: ${unknown.join(", ")}`)
	const ids = new Set((m.actions ?? []).map((a: any) => a.exception_id))
	const missing = s.acceptedExceptions().filter((e) => !ids.has(e.id)).map((e) => e.id)
	if (missing.length) problems.push(`add one action for each of: ${missing.join(", ")}`)
	const bogus = [...ids].filter((id) => !s.acceptedExceptions().some((e) => e.id === id))
	if (bogus.length) problems.push(`not verified exceptions: ${bogus.join(", ")}`)
	const proof = closeProof(s)
	if (m.status === "closed" && !proof.fullyExplained) problems.push("status must be 'open': the clearing proof does not close")
	if (m.status === "open" && proof.fullyExplained) problems.push("status must be 'closed': the clearing proof closes")
	if (problems.length) return { accepted: false, fix: problems }
	s.memo = { status: m.status, headline: m.headline, summary: m.summary, actions: m.actions, verified: m.verified }
	s.report = memoText(s.memo)
	return { accepted: true, next: "Reply with one sentence; the memo is recorded." }
}

/** The structured memo as plain text (for the Markdown report and the Reviewer). */
export function memoText(m: { headline: string; summary: string; actions: { exception_id: string; party: string; action: string; approval_pending: boolean }[]; verified: string }) {
	return [`${m.headline}`, "", m.summary, "", ...m.actions.map((a, i) => `${i + 1}. ${a.exception_id} (${a.party}): ${a.action}${a.approval_pending ? " Human approval pending." : ""}`), "", m.verified, "", "This is not financial advice."].join("\n")
}

// ---------- bookkeeper ----------
export function bookkeeperTools(me: Me): Tool[] {
	const s = () => state()
	return [
		tool("get_chart_of_accounts", "The chart of accounts and the posting rules (which role of figure may go to which account).", {}, [], () => ({ accounts: ACCOUNTS, posting_rules: POSTING_RULES })),
		tool(
			"get_posting_facts",
			"Every postable figure as a fact id with its role, grouped by the entry it belongs to (sales per stream, settlement per payout, conversion per EUR payout, one entry per exception that needs one), plus the entry refs still to post.",
			{},
			[],
			() => ({ ...postingFacts(s()), still_to_post: unposted(s()) }),
		),
		tool(
			"post_journal",
			"Post one balanced journal entry. ref must be one of still_to_post (e.g. sales:paystream-usd, settle:PO-..., convert:PO-..., exc:EX-03). Each line is an account, a side and a fact id; amounts come from the facts. Debits must equal credits, in one currency.",
			{
				ref: { type: "string" },
				memo: { type: "string" },
				lines: { type: "array", items: { type: "object", properties: { account: { type: "string" }, side: { type: "string", enum: ["debit", "credit"] }, fact: { type: "string" } }, required: ["account", "side", "fact"] } },
			},
			["ref", "memo", "lines"],
			(args) => propose(me, { kind: "journal", ref: args.ref, memo: args.memo, lines: args.lines }),
		),
		tool("get_close_proof", "Trial balance per currency and the clearing proof: processor clearing must net to zero once every sale is matched to a payout or an explained exception.", {}, [], () => {
			const p = closeProof(s())
			return { balanced: p.balanced, fully_explained: p.fullyExplained, clearing: p.clearing.map((c) => ({ ccy: c.ccy, explained: c.explained, balance: explainFacts(`{{${c.fact}}}`) })), still_to_post: unposted(s()) }
		}),
	]
}

// ---------- chaser ----------
export function chaserTools(me: Me): Tool[] {
	return [
		tool("get_exception", "One verified exception: what happened, its impact as fact ids, related source rows, and who can be contacted.", { exception_id: { type: "string" } }, ["exception_id"], ({ exception_id }) => {
			const s = state()
			const L = s.ledger
			const e = s.acceptedExceptions().find((x) => x.id === exception_id)
			if (!e) return { error: `no accepted exception ${exception_id}` }
			const order = L.order(e.ref)
			const payout = L.payout(e.ref) ?? (order ? L.payouts.find((p) => p.stream === order.stream) : undefined)
			const customer = order ? `${order.customer.split(" ")[0].toLowerCase()}@mail.example` : undefined
			return {
				exception: { id: e.id, kind: e.kind, ref: e.ref, note: e.note, verifier: explainFacts(e.reason), impact: e.factIds.map((id) => s.facts.brief(s.facts.get(id)!)) },
				context: { order: order ? { order_id: order.order_id, created_at: order.created_at, store_status: order.store_status, processor: payout?.processor } : undefined, payout: L.payout(e.ref) ? { payout_id: e.ref, processor: L.payout(e.ref)!.processor, payout_date: L.payout(e.ref)!.payout_date } : undefined, message: L.inbox.find((m) => m.message_id === e.ref) },
				contacts: [...CONTACTS, ...(customer ? [{ address: customer, who: `the customer on ${order!.order_id}`, handles: "their own order and refund" }] : [])],
				already_drafted: s.drafts.filter((d) => d.status === "accepted" && d.exceptionId === e.id).map((d) => d.to),
			}
		}),
		tool(
			"draft_message",
			"Draft one email about an exception for a human to review and send (nothing is sent). Cite amounts only as {{F-xxx}}; include the exception's impact fact.",
			{ exception_id: { type: "string" }, to: { type: "string" }, subject: { type: "string" }, body: { type: "string" } },
			["exception_id", "to", "subject", "body"],
			(args) => propose(me, { kind: "draft", exception_id: args.exception_id, to: args.to, subject: args.subject, body: args.body }),
		),
	]
}

// ---------- reviewer ----------
export function reviewerTools(me: Me, getPack: () => unknown): Tool[] {
	return [
		tool("get_close_pack", "Everything the team verified, with every figure as a fact id.", {}, [], getPack),
		tool("get_memo_draft", "The Controller's current memo draft, with fact values shown, and the automatic checks code already ran on it.", {}, [], () => {
			const s = state()
			return { memo: explainFacts(s.report ?? ""), automatic_checks: memoChecks(s) }
		}),
		tool(
			"submit_review",
			"Approve the memo, or ask for a revision with specific issues (words only, cite facts as {{F-xxx}}).",
			{ verdict: { type: "string", enum: ["approve", "revise"] }, issues: { type: "array", items: { type: "string" } } },
			["verdict", "issues"],
			({ verdict, issues }) => {
				const s = state()
				const auto = memoChecks(s)
				if (s.reviews.length >= s.reviewRequests) return { recorded: false, note: "a review for this draft is already recorded" }
				s.reviews.push({ round: s.reviewRequests, verdict, issues: issues ?? [], automatic: auto, by: s.nameOf(me.id) })
				return { recorded: true, note: auto.length && verdict === "approve" ? "automatic checks still fail, so the memo will be sent back anyway" : undefined }
			},
		),
	]
}
