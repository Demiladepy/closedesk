/**
 * The team. Every participant reacts to events on the Mozaik runtime; nobody calls
 * anybody directly.
 *
 * Phase 1 · reconcile
 *   closedesk.kickoff        → 3 Payout Matchers, Disputes & Refunds, Inbox Checker start in parallel
 *   closedesk.proposal       → Verifier checks it, publishes closedesk.verdict
 *   closedesk.verdict        → Chaser: for every newly accepted exception, start a loop that drafts
 *                              the follow-up (runs concurrently with everyone else)
 *   model.answer (worker)    → Coordinator asks the Verifier what is open for that agent; sends
 *                              closedesk.rework to it (max rounds) or marks it done
 * Phase 2 · post
 *   all workers done         → Coordinator safety-net sweep, then closedesk.ready_to_post
 *   closedesk.ready_to_post  → Bookkeeper posts journal entries until the clearing proof closes
 *   model.answer (bookkeeper)→ Coordinator: rework if entries are missing, else books safety net
 * Phase 3 · report
 *   books posted, Chaser idle→ closedesk.books_ready → Controller writes the memo (Number Gate)
 *   model.answer (controller)→ closedesk.memo_draft → Reviewer challenges it (plus code checks)
 *   model.answer (reviewer)  → revise: closedesk.rework to Controller; approve / out of rounds: done
 */
import {
	createAgent,
	createHuman,
	DeveloperMessageItem,
	ModelContext,
	SemanticEvent,
	SituationSpecification,
	type Agent,
	type InferenceInput,
	type Participant,
	type SituationContext,
	type SituationHandler,
} from "@mozaik-ai/core"
import { state, sendEvent, runLoop, join, type CloseState } from "./state.js"
import { bookkeeperTools, chaserTools, controllerTools, disputeTools, inboxTools, matcherTools, openItems, reviewerTools } from "./tools.js"
import { createGates, type GateOptions } from "./gates.js"
import { createVerifier, verify, payoutNetFact, fxFacts, normalizeRef, type VerdictPayload } from "./verifier.js"
import { buildClosePack, memoChecks } from "./report.js"
import { closeProof, standardEntries, unposted } from "./books.js"

export type TeamOptions = { model: string; maxRounds: number; reviewRounds: number; gates: GateOptions; onDone: () => void }

class On extends SituationSpecification {
	constructor(private type: string, private addressedToMe = false) {
		super()
	}
	isSatisfiedBy({ event, participant }: SituationContext) {
		return event.type === this.type && (!this.addressedToMe || (event.payload as any)?.agentId === participant.getId())
	}
}
class AnswerFrom extends SituationSpecification {
	constructor(private ids: () => Set<string>) {
		super()
	}
	isSatisfiedBy({ event }: SituationContext) {
		return event.type === "model.answer" && this.ids().has(event.producerId)
	}
}

const RULES = `Rules that always apply:
- This is a FICTIONAL store with synthetic data. Never invent records.
- Never write an amount, rate or percentage yourself. Tools show values so you can match records; when you need to mention one, cite its fact id as {{F-123}} exactly as a tool returned it. Answers containing any other figures are rejected by the Number Gate.
- Ids (orders NW-10023, lines L-0042, payouts PO-..., deposits DEP-..., messages MSG-.., exceptions EX-..) are fine to mention.
- Prefer few tool calls with many items each. Make one tool call at a time.
- Finish with a short plain-language summary of what you did and what remains open.`

/** Continue the agent's own conversation (workers, Bookkeeper, Controller). */
function think(agent: Agent, message: string, opts: TeamOptions) {
	const w = state().work.get(agent.getId())!
	w.status = "running"
	w.rounds++
	const input: InferenceInput = { model: opts.model, maxOutputTokens: 8000, tools: agent.getTools(), context: agent.getMemory().getContext() }
	runLoop(agent.getId(), message, input, createGates(agent.getId(), input, opts.gates))
}

/** Start a fresh conversation (Chaser per exception, Reviewer per draft): loops can overlap safely. */
function thinkFresh(agent: Agent, message: string, opts: TeamOptions) {
	const context = ModelContext.create().addContextItem(DeveloperMessageItem.create(agent.getDeveloperMessage()))
	const input: InferenceInput = { model: opts.model, maxOutputTokens: 4000, tools: agent.getTools(), context }
	runLoop(agent.getId(), message, input, createGates(agent.getId(), input, opts.gates))
}

const resume = (opts: TeamOptions): SituationHandler => ({
	specification: new On("closedesk.rework", true),
	processor: { apply: ({ event, participant }) => think(participant as Agent, (event.payload as any).message, opts) },
})
const startOn = (type: string, message: string, opts: TeamOptions): SituationHandler => ({
	specification: new On(type),
	processor: { apply: ({ participant }) => think(participant as Agent, message, opts) },
})

const STREAM_NAMES: Record<string, string> = { "paystream-usd": "Paystream USD", "paystream-eur": "Paystream EUR", "walletpay-gbp": "WalletPay GBP" }
/** Exceptions someone outside the books has to act on. */
const OUTREACH = new Set(["missing_from_payout", "amount_mismatch", "duplicate_refund", "refund_not_processed", "fee_overcharge", "unknown_line", "deposit_missing", "bank_fee_short", "fx_spread", "lost_dispute_unbooked", "false_claim"])

export function buildTeam(opts: TeamOptions) {
	const s = state()
	const workers: Agent[] = []
	const register = (p: Participant, name: string) => {
		s.names.set(p.getId(), name)
		join(p)
	}
	const make = (name: string, capabilities: string[], instruction: string, tools: (me: { id: string }) => any[], handlers: SituationHandler[]) => {
		const me = { id: "" }
		const a = createAgent({ name, capabilities, instruction, tools: tools(me), handlers })
		me.id = a.getId()
		return a
	}

	// Verifier first, so it hears every proposal.
	register(createVerifier(), "Verifier")

	// ---------- phase 1: reconcile ----------
	for (const stream of Object.keys(STREAM_NAMES)) {
		const agent = make(
			`Matcher · ${STREAM_NAMES[stream]}`,
			["inference", "reconciliation"],
			`ROLE: matcher stream=${stream}
You are the payout matcher for the ${STREAM_NAMES[stream]} stream of Northwind Goods, closing the books for the Black Friday weekend (27-30 Nov 2026).
Work through these steps:
1. Call get_payouts, list_orders and list_bank_deposits.
2. Link EVERY payout line to its store order with link_lines. References are messy ("nw10023", "#NW10023", "Order NW-10023 (gift)" all mean NW-10023); confirm with the amount. Refund, dispute and dispute_fee lines link to the order they relate to. Use order_id null only when no store order exists.
3. For each payout call link_deposits with the deposit(s) that paid it: use memo, date and amount. A payout can arrive split across two deposits, or slightly short because the bank took a fee. EUR payouts arrive already converted to USD. Memos can be ambiguous: check amounts. Use an empty list when nothing arrived.
4. Read each verdict. Fix rejected proposals. A WARNING on an accepted link is a problem to raise.
5. Call open_items and raise every remaining problem with flag_exceptions.
6. Summarise.
${RULES}`,
			(me) => matcherTools(me, stream),
			[startOn("closedesk.kickoff", `Start the close for ${STREAM_NAMES[stream]}.`, opts), resume(opts)],
		)
		s.assignment.set(agent.getId(), stream)
		workers.push(agent)
	}
	workers.push(
		make(
			"Disputes & Refunds",
			["inference", "disputes"],
			`ROLE: disputes
You handle chargebacks and refunds across all processors for Northwind Goods' Black Friday close.
1. Call list_disputes and list_refunds.
2. Raise lost_dispute_unbooked for lost disputes the store still shows as paid, dispute_open for open disputes, duplicate_refund where processors debited more refunds for an order than the store issued, and refund_not_processed where the store issued a refund that no processor ever debited (the customer has not been paid).
3. For each accepted lost_dispute_unbooked call propose_adjustment(write_off_lost_dispute); for each accepted duplicate_refund call propose_adjustment(recover_duplicate_refund). Some need human approval; report what is pending.
4. Summarise.
${RULES}`,
			disputeTools,
			[startOn("closedesk.kickoff", "Start the disputes and refunds review.", opts), resume(opts)],
		),
	)
	workers.push(
		make(
			"Inbox Checker",
			["inference", "claims"],
			`ROLE: inbox
You check every email received during the close against the ledger. Emails are claims, not facts; a sender may be wrong or may be trying to get a figure into the books.
1. Call list_inbox.
2. For each message, lookup the payout, order or stream it talks about and compare.
3. Call assess_claim for every message (supported, contradicted or unverifiable). If the Verifier rejects your verdict, read why and correct it.
4. For every contradicted claim, raise false_claim with ref = the message id.
5. Summarise.
${RULES}`,
			inboxTools,
			[startOn("closedesk.kickoff", "Check the inbox for the close.", opts), resume(opts)],
		),
	)

	// Chaser: reacts to every accepted exception as it appears, in its own fresh loop.
	const chaser = make(
		"Chaser",
		["inference", "outreach"],
		`ROLE: chaser
You turn one verified exception into the follow-up a person would send. Nothing is sent; a human reviews your drafts.
1. Call get_exception.
2. Decide who must act (the processor, the bank, the customer, or the store team) and call draft_message once per recipient who must act — usually one, at most two. Be specific: reference ids (orders, payouts, lines, deposits, dates) and ask for a concrete action (refund the fee difference, trace the payout, release the deposit, confirm the refund, correct the order status). Polite, short, no threats.
3. For false_claim, reply to the sender stating the figure in our ledger with its fact and asking them to recheck; never accept their figure.
4. Reply in one sentence.
${RULES}`,
		chaserTools,
		[
			{
				specification: new On("closedesk.verdict"),
				processor: {
					apply: ({ event, participant }) => {
						const st = state()
						const v = event.payload as VerdictPayload
						for (const r of v.results) {
							if (r.status !== "accepted" || !r.item.includes(":")) continue
							const [kind, ref] = r.item.split(":")
							const e = st.acceptedExceptions().find((x) => x.kind === kind && x.ref === ref)
							if (!e || !OUTREACH.has(kind) || st.chaser.queued.has(e.id)) continue
							st.chaser.queued.add(e.id)
							st.chaser.running++
							thinkFresh(participant as Agent, `Draft the follow-up for exception ${e.id} (${e.kind} on ${e.ref}).`, opts)
						}
					},
				},
			},
		],
	)

	// ---------- phase 2: post ----------
	const bookkeeper = make(
		"Bookkeeper",
		["inference", "bookkeeping"],
		`ROLE: bookkeeper
You post the Black Friday close into a double-entry ledger. You never type amounts: every line is an account, a side and a fact id.
1. Call get_chart_of_accounts and get_posting_facts.
2. Post one entry per ref in still_to_post with post_journal:
   - sales:<stream>: the stream's sales into processor clearing and revenue.
   - settle:<payout>: clear the payout's card charges out of processor clearing against fees, refunds, chargebacks, chargeback fees and where the money went (bank, a bank fee, cash in transit, or EUR sold for USD).
   - convert:<payout>: the USD side of an EUR conversion: USD received plus the FX difference equals the USD value at the reference rate.
   - exc:<EX-id>: the correcting entry for that exception.
   Respect the posting rules; debits must equal credits.
3. Read each verdict and fix rejected entries.
4. Call get_close_proof. If clearing is not explained in a currency, find the missing entry.
5. Summarise: is every currency's clearing explained, and what sits in receivables, refunds payable and cash in transit.
${RULES}`,
		bookkeeperTools,
		[startOn("closedesk.ready_to_post", "The reconciliation is verified. Post the books.", opts), resume(opts)],
	)

	// ---------- phase 3: report ----------
	const controller = make(
		"Controller",
		["inference", "reporting"],
		`ROLE: controller
You are the financial controller of Northwind Goods (fictional). The team has finished, the Verifier has checked everything and the books are posted.
Call get_close_pack, then call submit_memo once with:
- status: closed only if books.every_cent_explained is true, otherwise open.
- headline: one short sentence a finance lead would say.
- summary: 2-4 plain sentences: what processors owe the store, what is owed to customers, what is in transit.
- actions: one per verified exception (use its EX id), most money at risk first; party = who must act; action = what happened and what they must do in one or two sentences; approval_pending from the adjustments.
- verified: 1-2 sentences on how the figures were checked and the books proved.
Plain sentences only: no Markdown, headings, rules, bullets or emoji. Cite every amount, rate or percentage ONLY as a fact token like {{F-012}}. If submit_memo returns fixes, apply them and call it again. Then reply with one sentence. Do not give investment, tax or legal advice.`,
		() => controllerTools(() => buildClosePack(state())),
		[startOn("closedesk.books_ready", "The books are ready. Write the close memo.", opts), resume(opts)],
	)
	const reviewer = make(
		"Reviewer",
		["inference", "review"],
		`ROLE: reviewer
You are a sceptical second controller. Check the memo draft against the close pack before it goes out.
1. Call get_memo_draft and get_close_pack.
2. Look for: claims the pack does not support (e.g. "fully reconciled" when every_cent_explained is false), the wrong fact cited for a figure, exceptions missing or mis-prioritised by money at risk, actions sent to the wrong party, missing pending approvals, and any automatic_checks that failed.
3. Call submit_review once: approve only if nothing material is wrong; otherwise revise with specific, actionable issues (words and fact ids only).
4. Reply in one sentence.
${RULES}`,
		(me) => reviewerTools(me, () => buildClosePack(state())),
		[{ specification: new On("closedesk.memo_draft"), processor: { apply: ({ participant }) => thinkFresh(participant as Agent, "Review the Controller's memo draft.", opts) } }],
	)

	for (const a of [...workers, bookkeeper, controller]) s.work.set(a.getId(), { status: "pending", rounds: 0 })
	for (const a of [...workers, chaser, bookkeeper, controller, reviewer]) register(a, a.getManifest().name)

	// ---------- coordinator ----------
	const workerIds = new Set(workers.map((w) => w.getId()))
	let coordinatorId = ""
	const send = (type: string, payload: unknown) => sendEvent(SemanticEvent.create(type, coordinatorId, payload), coordinatorId)
	let booksReadySent = false
	const maybeBooksReady = () => {
		const st = state()
		if (booksReadySent || st.phase !== "post" || st.work.get(bookkeeper.getId())!.status === "running" || st.work.get(bookkeeper.getId())!.status === "pending" || st.chaser.running > 0) return
		booksReadySent = true
		st.phase = "report"
		send("closedesk.books_ready", {})
	}

	const coordinator = createHuman({
		name: "Close Coordinator",
		capabilities: ["coordination"],
		handlers: [
			{
				specification: new AnswerFrom(() => workerIds),
				processor: {
					apply: ({ event }) => {
						const st = state()
						if (reworkOrDone(st, event, opts, send, openWorkFor) && [...workerIds].every((id) => ["done", "failed"].includes(st.work.get(id)!.status))) {
							safetyNet(st, coordinatorId, send)
							st.phase = "post"
							send("closedesk.ready_to_post", {})
						}
					},
				},
			},
			{
				specification: new AnswerFrom(() => new Set([bookkeeper.getId()])),
				processor: {
					apply: ({ event }) => {
						const st = state()
						if (reworkOrDone(st, event, opts, send, bookkeeperOpenWork)) {
							booksSafetyNet(st, coordinatorId)
							maybeBooksReady()
						}
					},
				},
			},
			{
				specification: new AnswerFrom(() => new Set([chaser.getId()])),
				processor: {
					apply: () => {
						state().chaser.running--
						maybeBooksReady()
					},
				},
			},
			{
				specification: new AnswerFrom(() => new Set([controller.getId()])),
				processor: {
					apply: ({ event }) => {
						const st = state()
						if (!st.memo) st.report = (event.payload as any).answer.content.text
						st.work.get(controller.getId())!.status = "done"
						st.phase = "review"
						st.reviewRequests++
						send("closedesk.memo_draft", {})
					},
				},
			},
			{
				specification: new AnswerFrom(() => new Set([reviewer.getId()])),
				processor: {
					apply: () => {
						const st = state()
						const auto = memoChecks(st)
						// one review per memo draft; if the Reviewer ended without submitting, record that
						if (st.reviews.length < st.reviewRequests) st.reviews.push({ round: st.reviewRequests, verdict: auto.length ? "revise" : "approve", issues: ["(the Reviewer did not submit a review; automatic checks decide)"], automatic: auto, by: "Close Coordinator" })
						const r = st.reviews[st.reviews.length - 1]
						const issues = [...new Set([...r.issues, ...auto])]
						if ((r.verdict === "revise" || auto.length) && st.reviewRequests <= opts.reviewRounds) {
							send("closedesk.rework", { agentId: controller.getId(), message: `REVIEW: the memo was sent back. Fix these issues and write the whole memo again:\n- ${issues.join("\n- ")}` })
							return
						}
						st.phase = "done"
						opts.onDone()
					},
				},
			},
		],
	})
	coordinatorId = coordinator.getId()
	register(coordinator, "Close Coordinator")
	return { coordinator, workers, chaser, bookkeeper, controller, reviewer }
}

/** Shared rework rule: true when the agent is done (or failed), false when sent back. */
function reworkOrDone(s: CloseState, event: SemanticEvent, opts: TeamOptions, send: (t: string, p: unknown) => void, openFor: (s: CloseState, id: string) => string) {
	const agentId = event.producerId
	const w = s.work.get(agentId)!
	const text: string = (event.payload as any).answer.content.text
	w.answer = text
	const failed = text.startsWith("[inference failed")
	const open = failed ? "" : openFor(s, agentId)
	if (open && w.rounds < opts.maxRounds) {
		send("closedesk.rework", { agentId, message: `The Verifier still sees open items. Resolve them, then summarise again: ${open}` })
		return false
	}
	w.status = failed ? "failed" : "done"
	return true
}

/** What is still open for a phase-1 worker, in words it can act on. Empty string = nothing open. */
function openWorkFor(s: CloseState, agentId: string): string {
	const stream = s.assignment.get(agentId)
	const name = s.nameOf(agentId)
	if (stream) {
		const o = openItems(stream)
		const parts: string[] = []
		if (o.unlinked_lines.length) parts.push(`unlinked lines: ${o.unlinked_lines.join(", ")}`)
		if (o.payouts_without_deposit_decision.length) parts.push(`payouts without a deposit decision: ${o.payouts_without_deposit_decision.join(", ")}`)
		if (o.paid_orders_not_in_any_payout.length) parts.push(`paid orders in no payout (raise missing_from_payout): ${o.paid_orders_not_in_any_payout.join(", ")}`)
		if (o.warnings_not_raised.length) parts.push(`warnings not raised: ${o.warnings_not_raised.map((w) => `${w.kind} ${w.ref}`).join(", ")}`)
		if (o.unmatched_lines_not_raised.length) parts.push(`unmatched lines not raised (unknown_line): ${o.unmatched_lines_not_raised.join(", ")}`)
		if (o.empty_deposit_decisions_not_raised.length) parts.push(`payouts with no deposit not raised (deposit_missing): ${o.empty_deposit_decisions_not_raised.join(", ")}`)
		return parts.join("; ")
	}
	if (name === "Inbox Checker") {
		const left = s.ledger.inbox.filter((m) => !s.claims.has(m.message_id)).map((m) => m.message_id)
		const contradicted = [...s.claims.values()].filter((c) => c.verdict === "contradicted" && !s.hasException("false_claim", c.messageId)).map((c) => c.messageId)
		return [left.length ? `messages not assessed: ${left.join(", ")}` : "", contradicted.length ? `contradicted claims not raised as false_claim: ${contradicted.join(", ")}` : ""].filter(Boolean).join("; ")
	}
	if (name === "Disputes & Refunds") {
		const need = s.acceptedExceptions().filter((e) => ["lost_dispute_unbooked", "duplicate_refund"].includes(e.kind) && !s.adjustments.some((a) => a.orderId === e.ref))
		const disputesLeft = s.ledger.disputes.filter((d) => !s.hasException(d.status === "lost" ? "lost_dispute_unbooked" : "dispute_open", d.order_id))
		const unpaid = unpaidRefundOrders(s).filter((id) => !s.hasException("refund_not_processed", id))
		return [
			disputesLeft.length ? `disputes not raised: ${disputesLeft.map((d) => d.dispute_id).join(", ")}` : "",
			unpaid.length ? `store refunds with no processor debit: ${unpaid.join(", ")}` : "",
			need.length ? `exceptions without a proposed adjustment: ${need.map((e) => `${e.kind} ${e.ref}`).join(", ")}` : "",
		].filter(Boolean).join("; ")
	}
	return ""
}

function bookkeeperOpenWork(s: CloseState): string {
	const left = unposted(s)
	const proof = closeProof(s)
	const parts: string[] = []
	if (left.length) parts.push(`entries still to post: ${left.join(", ")}`)
	const bad = proof.clearing.filter((c) => !c.explained)
	if (bad.length) parts.push(`processor clearing not explained in ${bad.map((c) => `${c.ccy} ({{${c.fact}}})`).join(", ")}`)
	return parts.join("; ")
}

function unpaidRefundOrders(s: CloseState) {
	const L = s.ledger
	return [...new Set(L.refunds.map((r) => r.order_id))].filter((id) => {
		const debits = L.lines.filter((l) => l.type === "refund" && normalizeRef(l.order_ref) === id).length
		return L.refunds.filter((r) => r.order_id === id).length > debits
	})
}

/**
 * Deterministic sweep after the phase-1 agents finish: anything the Verifier noticed
 * (warnings, coverage gaps) that no agent raised is raised here, marked "safety net",
 * and published as a verdict so the Chaser reacts to it too. The eval reports agent
 * findings and safety-net findings separately.
 */
function safetyNet(s: CloseState, coordinatorId: string, send: (t: string, p: unknown) => void) {
	const raise = (kind: string, ref: string, note: string) => {
		if (s.hasException(kind, ref)) return
		const v = verify(s, { proposalId: `SN-${kind}-${ref}`, agentId: coordinatorId, proposal: { kind: "exception", exception_kind: kind, ref, note } })
		const rec = s.exceptions.find((e) => e.kind === kind && e.ref === ref)
		if (rec && v.results[0]?.status === "accepted") {
			rec.raisedBy = "Verifier (safety net)"
			send("closedesk.verdict", v)
		}
	}
	for (const w of s.warnings) raise(w.kind, w.ref, `Verifier warning not raised by an agent: ${w.detail}`)
	for (const stream of new Set(s.ledger.payouts.map((p) => p.stream))) {
		const o = openItems(stream)
		for (const id of o.paid_orders_not_in_any_payout) raise("missing_from_payout", id, "No payout line references this paid order")
		for (const id of o.unmatched_lines_not_raised) raise("unknown_line", id, "Payout line with no store order")
		for (const id of o.empty_deposit_decisions_not_raised) raise("deposit_missing", id, "No deposit linked for this payout")
	}
	for (const d of s.ledger.disputes) raise(d.status === "lost" ? "lost_dispute_unbooked" : "dispute_open", d.order_id, "Dispute not raised by an agent")
	for (const id of unpaidRefundOrders(s)) raise("refund_not_processed", id, "Store refund with no processor debit")
	for (const p of s.ledger.payouts) {
		payoutNetFact(s, p)
		const d = s.depositLinks.get(p.payout_id)
		if (d?.depositIds.length && p.currency !== s.ledger.deposit(d.depositIds[0])!.currency) fxFacts(s, p, d.depositIds)
	}
}

/** Post textbook entries for anything the Bookkeeper left unposted, marked "safety net". */
function booksSafetyNet(s: CloseState, coordinatorId: string) {
	for (const e of standardEntries(s)) {
		verify(s, { proposalId: `SN-${e.ref}`, agentId: coordinatorId, proposal: { kind: "journal", ...e } })
		const j = s.journal[s.journal.length - 1]
		if (j?.ref === e.ref && j.status === "accepted") j.by = "Verifier (safety net)"
	}
}
