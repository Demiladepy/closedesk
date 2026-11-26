/**
 * Interception handlers (Mozaik's loop breakpoints). They run BEFORE a loop step executes.
 *
 * NumberGate    – before an agent's answer is committed, scan it for figures that are not
 *                 {{F-xxx}} fact tokens. If any are found the answer is sent back with the
 *                 offending figures listed, and the loop goes to inference again instead of
 *                 publishing. After 3 attempts the figures are redacted, never published.
 * ApprovalGate  – before propose_adjustment runs, look up the amount (from code, not from the
 *                 agent), auto-approve under the policy limit, otherwise ask a human (or leave
 *                 it pending), and stamp the decision into the call so the tool records it.
 */
import { createInterface } from "node:readline/promises"
import { FunctionCallItem, ModelMessageItem, SemanticEvent, UserMessageItem, type ExecutableTransition, type InferenceInput, type InterceptionHandler } from "@mozaik-ai/core"
import { FACT_TOKEN, findUnsourcedNumbers } from "./facts.js"
import { state, sendEvent } from "./state.js"
import { adjustmentAmount } from "./tools.js"

export type ApprovalMode = "pending" | "interactive" | "approve-all"
export type GateOptions = { approvalLimitMinor: number; approvalMode: ApprovalMode }

function logGate(agentId: string, gate: string, detail: string) {
	const s = state()
	s.gateLog.push({ agent: s.nameOf(agentId), gate, detail })
	sendEvent(SemanticEvent.create("closedesk.gate", agentId, { gate, detail }), agentId)
}

export function createGates(agentId: string, input: InferenceInput, opts: GateOptions): InterceptionHandler {
	let attempts = 0
	return {
		isSatisfiedBy(t: ExecutableTransition) {
			return t.nextStateId === "model_message" || (t.nextStateId === "function_call" && t.input.call.name === "propose_adjustment")
		},
		async handle(t: ExecutableTransition): Promise<ExecutableTransition> {
			if (t.nextStateId === "model_message") {
				const text = t.input.answer.content.text
				const s = state()
				const unsourced = findUnsourcedNumbers(text)
				const unknownFacts = [...text.matchAll(FACT_TOKEN)].map((m) => m[1]).filter((id) => !s.facts.get(id))
				if (!unsourced.length && !unknownFacts.length) return t
				attempts++
				const problems = [...unsourced.map((u) => `"${u}" has no source`), ...unknownFacts.map((f) => `${f} is not a known fact`)]
				if (attempts <= 3) {
					logGate(agentId, "number-gate", `sent back: ${problems.join("; ")}`)
					const feedback = `NUMBER GATE: your answer was not published. ${problems.join("; ")}. Every amount, rate or percentage must be written as a fact token like {{F-012}} taken from tool results. Rewrite the whole answer.`
					return { nextStateId: "inference", input: { ...input, context: input.context.addContextItem(UserMessageItem.create(feedback)) } }
				}
				let redacted = text
				for (const u of unsourced) redacted = redacted.split(u).join("[unsourced figure removed]")
				for (const f of unknownFacts) redacted = redacted.split(f).join("[unknown fact removed]")
				logGate(agentId, "number-gate", `redacted after 3 attempts: ${problems.join("; ")}`)
				return { nextStateId: "model_message", input: { answer: ModelMessageItem.rehydrate({ text: redacted }) } }
			}
			if (t.nextStateId === "function_call") {
				const call = t.input.call
				let args: any = {}
				try {
					args = JSON.parse(call.args)
				} catch {}
				const fact = adjustmentAmount(args)
				let decision: { decision: string; by: string; reason: string }
				if (!fact) decision = { decision: "rejected", by: "ApprovalGate", reason: "no verified exception backs this adjustment" }
				else if (Math.abs(fact.value) <= opts.approvalLimitMinor)
					decision = { decision: "auto_approved", by: "ApprovalGate (policy)", reason: `within auto-approval limit` }
				else if (opts.approvalMode === "approve-all") decision = { decision: "approved", by: "Human (--approve-all)", reason: "approved by flag" }
				else if (opts.approvalMode === "interactive" && process.stdin.isTTY) {
					const rl = createInterface({ input: process.stdin, output: process.stdout })
					const ans = await rl.question(`\n[ApprovalGate] ${args.kind} for ${args.order_id}: ${state().facts.display(fact)} (${fact.id}). Approve? [y/N] `)
					rl.close()
					decision = /^y/i.test(ans) ? { decision: "approved", by: "Human", reason: "approved at prompt" } : { decision: "rejected", by: "Human", reason: "declined at prompt" }
				} else decision = { decision: "pending_human", by: "ApprovalGate", reason: "above auto-approval limit; waiting for a human" }
				logGate(agentId, "approval-gate", `${args.kind} ${args.order_id}: ${decision.decision}`)
				const stamped = FunctionCallItem.rehydrate({ callId: call.callId, name: call.name, args: JSON.stringify({ ...args, __decision: decision }) })
				return { nextStateId: "function_call", input: { ...t.input, call: stamped } }
			}
			return t
		},
	}
}
