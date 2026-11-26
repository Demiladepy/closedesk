import { test } from "node:test"
import assert from "node:assert/strict"
import { CloseState } from "../src/state.js"
import { verify, normalizeRef, amountsInText } from "../src/verifier.js"
import { findUnsourcedNumbers } from "../src/facts.js"

// The Verifier is pure code over shared state, so it can be tested without a runtime or a model.
const fresh = () => {
	const s = new CloseState()
	s.names.set("m-usd", "Matcher USD")
	s.assignment.set("m-usd", "paystream-usd")
	return s
}
let n = 0
const run = (s: CloseState, proposal: any, agentId = "m-usd") => verify(s, { proposalId: `t${++n}`, agentId, proposal }).results

test("ref normalisation handles messy processor references", () => {
	for (const r of ["nw10023", "#NW10023", "Order NW-10023 (gift)", "NW 10023", "nw-10023 "]) assert.equal(normalizeRef(r), "NW-10023")
})

test("a charge line links to the order with the same amount", () => {
	const s = fresh()
	const line = s.ledger.lines.find((l) => l.type === "charge" && l.payout_id.includes("USD"))!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: line.line_id, order_id: normalizeRef(line.order_ref) }] })
	assert.equal(r.status, "accepted")
})

test("linking a line to the wrong order is rejected with the reason", () => {
	const s = fresh()
	const line = s.ledger.lines.find((l) => l.type === "charge" && l.payout_id.includes("USD"))!
	const other = s.ledger.orders.find((o) => o.stream === "paystream-usd" && o.total !== line.gross)!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: line.line_id, order_id: other.order_id }] })
	assert.equal(r.status, "rejected")
	assert.match(r.reason, /does not equal order total/)
})

test("a matcher cannot touch another stream's lines", () => {
	const s = fresh()
	const gbp = s.ledger.lines.find((l) => l.payout_id.includes("GBP"))!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: gbp.line_id, order_id: normalizeRef(gbp.order_ref) }] })
	assert.equal(r.status, "rejected")
})

test("the second refund debit for one refund is linked with a duplicate warning", () => {
	const s = fresh()
	const lines = s.ledger.lines.filter((l) => l.type === "refund" && l.order_ref === "NW-10018")
	assert.equal(lines.length, 2)
	const res = run(s, { kind: "line_links", links: lines.map((l) => ({ line_id: l.line_id, order_id: "NW-10018" })) })
	assert.equal(res[0].status, "accepted")
	assert.match(res[1].reason, /duplicate refund/)
	assert.ok(s.warnings.some((w) => w.kind === "duplicate_refund"))
})

test("deposits must add up to the payout net to the cent", () => {
	const s = fresh()
	const [bad] = run(s, { kind: "deposit_link", payout_id: "PO-PAYSTREAM-USD-1129", deposit_ids: ["DEP-0002"] })
	assert.equal(bad.status, "rejected")
	const [good] = run(s, { kind: "deposit_link", payout_id: "PO-PAYSTREAM-USD-1129", deposit_ids: ["DEP-0002", "DEP-0003"] })
	assert.equal(good.status, "accepted")
})

test("an EUR payout converted below the reference rate is flagged", () => {
	const s = fresh()
	const [r] = run(s, { kind: "deposit_link", payout_id: "PO-PAYSTREAM-EUR-1130", deposit_ids: ["DEP-0007"] })
	assert.equal(r.status, "accepted")
	assert.match(r.reason, /WARNING/)
	const [e] = run(s, { kind: "exception", exception_kind: "fx_spread", ref: "PO-PAYSTREAM-EUR-1130", note: "bank rate below reference" })
	assert.equal(e.status, "accepted")
})

test("an exception without evidence in the source rows is rejected", () => {
	const s = fresh()
	const [r] = run(s, { kind: "exception", exception_kind: "missing_from_payout", ref: "NW-10001", note: "looks missing" })
	assert.equal(r.status, "rejected")
})

test("exception notes may not contain typed amounts", () => {
	const s = fresh()
	const [r] = run(s, { kind: "exception", exception_kind: "missing_from_payout", ref: "NW-10014", note: "order worth $44.23 is missing" })
	assert.equal(r.status, "rejected")
	assert.match(r.reason, /figures not taken from facts/)
})

test("the processor email's payout figure is contradicted by the ledger", () => {
	const s = fresh()
	const msg = s.ledger.inbox.find((m) => m.message_id === "MSG-01")!
	assert.equal(amountsInText(msg.body).length, 1)
	const [wrong] = run(s, { kind: "claim", message_id: "MSG-01", ref: "PO-PAYSTREAM-USD-1130", verdict: "supported" })
	assert.equal(wrong.status, "rejected")
	const [right] = run(s, { kind: "claim", message_id: "MSG-01", ref: "PO-PAYSTREAM-USD-1130", verdict: "contradicted" })
	assert.equal(right.status, "accepted")
})

test("number gate: ids, dates and fact tokens pass; typed figures do not", () => {
	assert.deepEqual(findUnsourcedNumbers("Order NW-10023 on PO-PAYSTREAM-USD-1129 (2026-11-29), line L-0042, cost {{F-012}}; 3 items"), [])
	assert.deepEqual(findUnsourcedNumbers("Paid $1,234.56 and €12 at 1.0812, a 2.2% spread, about 4200 total"), ["$1,234.56", "€12", "1.0812", "2.2%", "4200"])
})
