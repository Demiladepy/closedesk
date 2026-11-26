/**
 * Scores a finished run against data/ground_truth.json (which no agent reads).
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { type CloseState } from "./state.js"
import { findUnsourcedNumbers } from "./facts.js"

type Truth = {
	exceptions: { kind: string; ref: string }[]
	line_links: Record<string, string | null>
	deposit_links: Record<string, string[]>
	claims: { message_id: string; verdict: string }[]
}

export function evaluate(s: CloseState) {
	const t: Truth = JSON.parse(readFileSync(join(s.ledger.dir, "ground_truth.json"), "utf8"))
	const key = (k: string, r: string) => `${k}|${r}`
	const truthEx = new Set(t.exceptions.map((e) => key(e.kind, e.ref)))
	const accepted = s.acceptedExceptions()
	const byAgents = accepted.filter((e) => !e.raisedBy.includes("safety net"))
	const found = (list: typeof accepted) => list.filter((e) => truthEx.has(key(e.kind, e.ref))).length

	const lineTotal = Object.keys(t.line_links).length
	let lineCorrect = 0
	for (const [line, order] of Object.entries(t.line_links)) if (s.lineLinks.get(line)?.orderId === order && s.lineLinks.has(line)) lineCorrect++
	const depTotal = Object.keys(t.deposit_links).length
	let depCorrect = 0
	for (const [p, ids] of Object.entries(t.deposit_links)) {
		const got = s.depositLinks.get(p)?.depositIds
		if (got && got.length === ids.length && ids.every((i) => got.includes(i))) depCorrect++
	}
	const claimsCorrect = t.claims.filter((c) => s.claims.get(c.message_id)?.verdict === c.verdict).length

	const prose = [s.report ?? "", ...accepted.map((e) => e.note)].join("\n")
	return {
		line_links_correct: `${lineCorrect}/${lineTotal}`,
		deposit_links_correct: `${depCorrect}/${depTotal}`,
		exceptions_found_by_agents: `${found(byAgents)}/${truthEx.size}`,
		exceptions_found_total: `${found(accepted)}/${truthEx.size}`,
		false_exceptions: accepted.filter((e) => !truthEx.has(key(e.kind, e.ref))).map((e) => `${e.kind}:${e.ref}`),
		missed_exceptions: [...truthEx].filter((k) => !accepted.some((e) => key(e.kind, e.ref) === k)),
		claims_correct: `${claimsCorrect}/${t.claims.length}`,
		unsourced_numbers_in_output: findUnsourcedNumbers(prose),
		proposals_rejected_by_verifier: s.rejected.length,
		number_gate_sendbacks: s.gateLog.filter((g) => g.gate === "number-gate").length,
	}
}
