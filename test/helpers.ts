import { readFileSync } from "node:fs"
import { join } from "node:path"
import { CloseState } from "../src/state.js"
import { verify } from "../src/verifier.js"

// The Verifier is pure code over shared state, so it is tested without a runtime or a model.
// Refs come from the answer key, so the tests hold for any seed.
export const truth = JSON.parse(readFileSync(join(process.cwd(), "data", "ground_truth.json"), "utf8"))
export const planted = (kind: string) => truth.exceptions.find((e: any) => e.kind === kind).ref as string

export const fresh = () => {
	const s = new CloseState()
	for (const stream of ["paystream-usd", "paystream-eur", "walletpay-gbp"]) {
		s.names.set(`m-${stream}`, `Matcher ${stream}`)
		s.assignment.set(`m-${stream}`, stream)
	}
	return s
}
let n = 0
export const run = (s: CloseState, proposal: any, agentId = "m-paystream-usd") => verify(s, { proposalId: `t${++n}`, agentId, proposal }).results
export const matcherFor = (s: CloseState, lineId: string) => `m-${s.ledger.payout(s.ledger.line(lineId)!.payout_id)!.stream}`
export const linkAll = (s: CloseState) => {
	for (const [line, order] of Object.entries(truth.line_links)) run(s, { kind: "line_links", links: [{ line_id: line, order_id: order }] }, matcherFor(s, line))
	for (const [payout, deps] of Object.entries(truth.deposit_links)) run(s, { kind: "deposit_link", payout_id: payout, deposit_ids: deps })
}

