import { RuntimeState, defineRuntime } from "@mozaik-ai/core"
import { Ledger } from "./ledger.js"
import { FactRegistry, setIdDigits } from "./facts.js"

export type Verdict = { status: "accepted" | "rejected"; reason: string; factIds: string[] }

export type LineLink = Verdict & { lineId: string; orderId: string | null; by: string }
export type DepositLink = Verdict & { payoutId: string; depositIds: string[]; by: string }
export type ExceptionRec = Verdict & { id: string; kind: string; ref: string; note: string; raisedBy: string }
export type ClaimRec = Verdict & { messageId: string; ref: string; verdict: string; by: string }
export type Adjustment = { id: string; orderId: string; kind: string; factId: string; requestedBy: string; decision: "auto_approved" | "approved" | "pending_human" | "rejected"; decidedBy: string; reason: string }
export type Draft = Verdict & { id: string; exceptionId: string; to: string; subject: string; body: string; by: string }
export type Review = { round: number; verdict: "approve" | "revise"; issues: string[]; automatic: string[]; by: string }
export type MemoAction = { exception_id: string; party: string; action: string; approval_pending: boolean }
export type Memo = { status: "closed" | "open"; headline: string; summary: string; actions: MemoAction[]; verified: string }
export type Warning = { kind: string; ref: string; detail: string; factIds: string[] }

export const EXCEPTION_KINDS = [
	"missing_from_payout",
	"duplicate_refund",
	"fee_overcharge",
	"unknown_line",
	"deposit_missing",
	"fx_spread",
	"lost_dispute_unbooked",
	"dispute_open",
	"false_claim",
	"amount_mismatch",
	"refund_not_processed",
	"bank_fee_short",
] as const

/** Everything the team shares. Agents read it through tools; only the Verifier marks things accepted. */
export class CloseState extends RuntimeState {
	ledger = (() => {
		const l = new Ledger()
		setIdDigits([...l.orders.map((o) => o.order_id), ...l.payouts.map((p) => p.payout_id), ...l.lines.map((x) => x.line_id), ...l.deposits.map((d) => d.deposit_id), ...l.refunds.map((r) => r.refund_id), ...l.disputes.map((d) => d.dispute_id), ...l.inbox.map((m) => m.message_id)])
		return l
	})()
	facts = new FactRegistry()
	lineLinks = new Map<string, LineLink>() // accepted links only, by line id
	depositLinks = new Map<string, DepositLink>() // accepted decisions, by payout id
	exceptions: ExceptionRec[] = [] // accepted + rejected
	claims = new Map<string, ClaimRec>()
	adjustments: Adjustment[] = []
	warnings: Warning[] = [] // things the Verifier noticed while checking links
	rejected: { by: string; what: string; reason: string }[] = []
	gateLog: { agent: string; gate: string; detail: string }[] = []
	work = new Map<string, { status: "pending" | "running" | "done" | "failed"; rounds: number; answer?: string }>()
	assignment = new Map<string, string>() // agent id → stream id (matchers)
	names = new Map<string, string>() // agent id → display name
	report?: string
	postingRoles = new Map<string, string>() // fact id → posting role (see books.ts)
	journal: import("./books.js").JournalEntry[] = []
	drafts: Draft[] = []
	reviews: Review[] = []
	reviewRequests = 0
	memo?: Memo
	proofRoot?: string
	/** Compact event log for the interactive demo replay (ms since start). */
	replay: { t: number; agent: string; type: string; text: string; ok?: boolean }[] = []
	/** One span per agent loop, for the timeline (ms since start). */
	spans: { agent: string; loopId: string; start: number; end?: number; calls: number }[] = []
	startedAt = Date.now() // memo drafts sent to the Reviewer
	chaser = { queued: new Set<string>(), running: 0 }
	phase: "reconcile" | "post" | "report" | "review" | "done" = "reconcile"
	verdicts = new Map<string, { results: (Verdict & { item: string })[] }>() // by proposal id

	acceptedExceptions = () => this.exceptions.filter((e) => e.status === "accepted")
	hasException = (kind: string, ref: string) => this.acceptedExceptions().some((e) => e.kind === kind && e.ref === ref)
	nameOf = (id: string) => this.names.get(id) ?? id
}

export const { initializeRuntime, resolveRuntime, join, sendEvent, sendMessage, runLoop } = defineRuntime<CloseState>()
export const state = () => resolveRuntime().state
