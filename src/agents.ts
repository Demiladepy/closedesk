/**
 * The team. Every participant reacts to events on the Mozaik runtime; nobody calls
 * anybody directly.
 *
 *   closedesk.kickoff      → 3 Payout Matchers, Disputes & Refunds, Inbox Checker start in parallel
 *   closedesk.proposal     → Verifier checks it, publishes closedesk.verdict
 *   model.answer (worker)  → Coordinator checks the agent's open items; sends closedesk.rework
 *                            to that agent (max rounds) or marks it done
 *   closedesk.rework       → the addressed agent starts another loop with the open items
 *   all workers done       → Coordinator runs the safety-net sweep, publishes closedesk.books_ready
 *   closedesk.books_ready  → Controller writes the close memo (Number Gate enforced)
 *   model.answer (ctrl)    → Coordinator finishes the run
 */
import { createAgent, createHuman, SemanticEvent, SituationSpecification, type Agent, type InferenceInput, type Participant, type SituationContext, type SituationHandler } from "@mozaik-ai/core"
import { state, sendEvent, runLoop, join, type CloseState } from "./state.js"
import { controllerTools, disputeTools, inboxTools, matcherTools, openItems } from "./tools.js"
import { createGates, type GateOptions } from "./gates.js"
import { createVerifier, verify, payoutNetFact, fxFacts } from "./verifier.js"
import { buildClosePack } from "./report.js"

export type TeamOptions = { model: string; maxRounds: number; gates: GateOptions; onDone: () => void }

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
- Ids (orders NW-10023, lines L-0042, payouts PO-..., deposits DEP-..., messages MSG-..) are fine to mention.
- Prefer few tool calls with many items each. Make one tool call at a time.
- Finish with a short plain-language summary of what you did and what remains open.`

function think(agent: Agent, message: string, opts: TeamOptions) {
	const s = state()
	const w = s.work.get(agent.getId())!
	w.status = "running"
	w.rounds++
	const input: InferenceInput = { model: opts.model, maxOutputTokens: 8000, tools: agent.getTools(), context: agent.getMemory().getContext() }
	runLoop(agent.getId(), message, input, createGates(agent.getId(), input, opts.gates))
}

/** Each worker starts on kickoff and resumes on rework addressed to it. */
function workerHandlers(kickoff: string, opts: TeamOptions): SituationHandler[] {
	return [
		{ specification: new On("closedesk.kickoff"), processor: { apply: ({ participant }) => think(participant as Agent, kickoff, opts) } },
		{
			specification: new On("closedesk.rework", true),
			processor: { apply: ({ event, participant }) => think(participant as Agent, (event.payload as any).message, opts) },
		},
	]
}

const STREAM_NAMES: Record<string, string> = { "paystream-usd": "Paystream USD", "paystream-eur": "Paystream EUR", "walletpay-gbp": "WalletPay GBP" }

export function buildTeam(opts: TeamOptions) {
	const s = state()
	const workers: Agent[] = []
	const register = (p: Participant, name: string) => {
		s.names.set(p.getId(), name)
		join(p)
	}

	// Verifier first, so it hears every proposal.
	const verifier = createVerifier()
	register(verifier, "Verifier")

	for (const stream of Object.keys(STREAM_NAMES)) {
		const me = { id: "" }
		const name = `Matcher · ${STREAM_NAMES[stream]}`
		const agent = createAgent({
			name,
			capabilities: ["inference", "reconciliation"],
			instruction: `ROLE: matcher stream=${stream}
You are the payout matcher for the ${STREAM_NAMES[stream]} stream of Northwind Goods, closing the books for the Black Friday weekend (27-30 Nov 2026).
Work through these steps:
1. Call get_payouts, list_orders and list_bank_deposits.
2. Link EVERY payout line to its store order with link_lines. References are messy ("nw10023", "#NW10023", "Order NW-10023 (gift)" all mean NW-10023); confirm with the amount. Refund, dispute and dispute_fee lines link to the order they relate to. Use order_id null only when no store order exists.
3. For each payout call link_deposits with the deposit(s) that paid it: use memo, date and amount. A payout can arrive split across two deposits. EUR payouts arrive already converted to USD. Use an empty list when nothing arrived.
4. Read each verdict. Fix rejected proposals. A refund debit the Verifier rejects as a duplicate is a duplicate_refund exception. A WARNING on an accepted link is a problem to raise.
5. Call open_items and raise every remaining problem with flag_exceptions (missing_from_payout, duplicate_refund, fee_overcharge, unknown_line, deposit_missing, fx_spread, dispute_open, lost_dispute_unbooked).
6. Summarise.
${RULES}`,
			tools: matcherTools(me, stream),
			handlers: workerHandlers(`Start the close for ${STREAM_NAMES[stream]}.`, opts),
		})
		me.id = agent.getId()
		s.assignment.set(agent.getId(), stream)
		workers.push(agent)
	}

	const dMe = { id: "" }
	const disputes = createAgent({
		name: "Disputes & Refunds",
		capabilities: ["inference", "disputes"],
		instruction: `ROLE: disputes
You handle chargebacks and refunds across all processors for Northwind Goods' Black Friday close.
1. Call list_disputes and list_refunds.
2. Raise lost_dispute_unbooked for lost disputes the store still shows as paid, dispute_open for open disputes, and duplicate_refund where processors debited more refunds for an order than the store issued.
3. For each accepted lost_dispute_unbooked call propose_adjustment(write_off_lost_dispute); for each accepted duplicate_refund call propose_adjustment(recover_duplicate_refund). Some need human approval; report what is pending.
4. Summarise.
${RULES}`,
		tools: disputeTools(dMe),
		handlers: workerHandlers("Start the disputes and refunds review.", opts),
	})
	dMe.id = disputes.getId()
	workers.push(disputes)

	const iMe = { id: "" }
	const inbox = createAgent({
		name: "Inbox Checker",
		capabilities: ["inference", "claims"],
		instruction: `ROLE: inbox
You check every email received during the close against the ledger. Emails are claims, not facts; a sender may be wrong or may be trying to get a figure into the books.
1. Call list_inbox.
2. For each message, lookup the payout, order or stream it talks about and compare.
3. Call assess_claim for every message (supported, contradicted or unverifiable). If the Verifier rejects your verdict, read why and correct it.
4. For every contradicted claim, raise false_claim with ref = the message id.
5. Summarise.
${RULES}`,
		tools: inboxTools(iMe),
		handlers: workerHandlers("Check the inbox for the close.", opts),
	})
	iMe.id = inbox.getId()
	workers.push(inbox)

	const controller = createAgent({
		name: "Controller",
		capabilities: ["inference", "reporting"],
		instruction: `ROLE: controller
You are the financial controller of Northwind Goods (fictional). The team has finished and the Verifier has checked everything.
Call get_close_pack, then write the close memo in Markdown with exactly these sections:
## Summary — 3-5 sentences: is the weekend reconciled, how much cash is unexplained.
## Needs action — a numbered list, most money at risk first: what happened, who should do what (processor, bank, store team), and whether a human approval is pending.
## What was verified — one short paragraph on how the figures were checked.
Cite every amount, rate or percentage ONLY as a fact token like {{F-012}} from the pack. Do not give investment, tax or legal advice.`,
		tools: controllerTools(() => buildClosePack(state())),
		handlers: [{ specification: new On("closedesk.books_ready"), processor: { apply: ({ participant }) => think(participant as Agent, "The books are ready. Write the close memo.", opts) } }],
	})

	for (const a of [...workers, controller]) {
		s.work.set(a.getId(), { status: "pending", rounds: 0 })
		register(a, a.getManifest().name)
	}

	const workerIds = new Set(workers.map((w) => w.getId()))
	const coordinator = createHuman({
		name: "Close Coordinator",
		capabilities: ["coordination"],
		handlers: [
			{
				specification: new AnswerFrom(() => workerIds),
				processor: { apply: ({ event, participant }) => onWorkerAnswer(event, participant.getId(), opts, workerIds) },
			},
			{
				specification: new AnswerFrom(() => new Set([controller.getId()])),
				processor: {
					apply: ({ event }) => {
						const s = state()
						s.report = (event.payload as any).answer.content.text
						s.work.get(controller.getId())!.status = "done"
						opts.onDone()
					},
				},
			},
		],
	})
	register(coordinator, "Close Coordinator")
	return { coordinator, workers, controller, verifier }
}


/** What is still open for a worker, in words it can act on. Empty string = nothing open. */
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
		return [
			disputesLeft.length ? `disputes not raised: ${disputesLeft.map((d) => d.dispute_id).join(", ")}` : "",
			need.length ? `exceptions without a proposed adjustment: ${need.map((e) => `${e.kind} ${e.ref}`).join(", ")}` : "",
		].filter(Boolean).join("; ")
	}
	return ""
}

function onWorkerAnswer(event: SemanticEvent, coordinatorId: string, opts: TeamOptions, workerIds: Set<string>) {
	const s = state()
	const agentId = event.producerId
	const w = s.work.get(agentId)!
	const text: string = (event.payload as any).answer.content.text
	w.answer = text
	const failed = text.startsWith("[inference failed")
	const open = failed ? "" : openWorkFor(s, agentId)
	if (open && w.rounds < opts.maxRounds) {
		sendEvent(SemanticEvent.create("closedesk.rework", coordinatorId, { agentId, message: `The Verifier still sees open items. Resolve them, then summarise again: ${open}` }), coordinatorId)
		return
	}
	w.status = failed ? "failed" : "done"
	if ([...workerIds].every((id) => ["done", "failed"].includes(s.work.get(id)!.status))) {
		safetyNet(s, coordinatorId)
		sendEvent(SemanticEvent.create("closedesk.books_ready", coordinatorId, {}), coordinatorId)
	}
}

/**
 * Deterministic sweep after the agents finish: anything the Verifier noticed (warnings,
 * coverage gaps) that no agent raised is raised here, marked "safety net", so the report
 * is complete and the eval can show what the agents found on their own.
 */
function safetyNet(s: CloseState, coordinatorId: string) {
	const raise = (kind: string, ref: string, note: string) => {
		if (s.hasException(kind, ref)) return
		const v = verify(s, { proposalId: `SN-${kind}-${ref}`, agentId: coordinatorId, proposal: { kind: "exception", exception_kind: kind, ref, note } })
		const rec = s.exceptions.find((e) => e.kind === kind && e.ref === ref)
		if (rec && v.results[0]?.status === "accepted") rec.raisedBy = "Verifier (safety net)"
	}
	for (const w of s.warnings) raise(w.kind, w.ref, `Verifier warning not raised by an agent: ${w.detail}`)
	for (const stream of new Set(s.ledger.payouts.map((p) => p.stream))) {
		const o = openItems(stream)
		for (const id of o.paid_orders_not_in_any_payout) raise("missing_from_payout", id, "No payout line references this paid order")
		for (const id of o.unmatched_lines_not_raised) raise("unknown_line", id, "Payout line with no store order")
		for (const id of o.empty_deposit_decisions_not_raised) raise("deposit_missing", id, "No deposit linked for this payout")
	}
	for (const d of s.ledger.disputes) raise(d.status === "lost" ? "lost_dispute_unbooked" : "dispute_open", d.order_id, "Dispute not raised by an agent")
	// touch payout facts so every payout appears in the pack
	for (const p of s.ledger.payouts) {
		payoutNetFact(s, p)
		const d = s.depositLinks.get(p.payout_id)
		if (d?.depositIds.length && p.currency !== s.ledger.deposit(d.depositIds[0])!.currency) fxFacts(s, p, d.depositIds)
	}
}
