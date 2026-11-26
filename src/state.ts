import { RuntimeState, defineRuntime } from "@mozaik-ai/core"
import { Ledger } from "./ledger.js"
import { FactRegistry } from "./facts.js"

export type Verdict = { status: "accepted" | "rejected"; reason: string; factIds: string[] }

export type LineLink = Verdict & { lineId: string; orderId: string | null; by: string }
export type DepositLink = Verdict & { payoutId: string; depositIds: string[]; by: string }
export type ExceptionRec = Verdict & { id: string; kind: string; ref: string; note: string; raisedBy: string }
export type ClaimRec = Verdict & { messageId: string; ref: string; verdict: string; by: string }
export type Adjustment = { id: string; orderId: string; kind: string; factId: string; requestedBy: string; decision: "auto_approved" | "approved" | "pending_human" | "rejected"; decidedBy: string; reason: string }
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
] as const

/** Everything the team shares. Agents read it through tools; only the Verifier marks things accepted. */
export class CloseState extends RuntimeState {
	ledger = new Ledger()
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
	verdicts = new Map<string, { results: (Verdict & { item: string })[] }>() // by proposal id

	acceptedExceptions = () => this.exceptions.filter((e) => e.status === "accepted")
	hasException = (kind: string, ref: string) => this.acceptedExceptions().some((e) => e.kind === kind && e.ref === ref)
	nameOf = (id: string) => this.names.get(id) ?? id
}

export const { initializeRuntime, resolveRuntime, join, sendEvent, sendMessage, runLoop } = defineRuntime<CloseState>()
export const state = () => resolveRuntime().state
