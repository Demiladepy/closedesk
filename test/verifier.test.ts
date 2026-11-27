import { test } from "node:test"
import assert from "node:assert/strict"
import { normalizeRef, amountsInText } from "../src/verifier.js"
import { fresh, run, linkAll, truth, planted, matcherFor } from "./helpers.js"
import { findUnsourcedNumbers } from "../src/facts.js"

test("ref normalisation handles messy processor references", () => {
	for (const r of ["nw10023", "#NW10023", "Order NW-10023 (gift)", "NW 10023", "nw-10023 "]) assert.equal(normalizeRef(r), "NW-10023")
})

test("a charge line links to the order with the same amount", () => {
	const s = fresh()
	const line = s.ledger.lines.find((l) => l.type === "charge" && l.payout_id.includes("USD") && truth.line_links[l.line_id] && s.ledger.order(truth.line_links[l.line_id])!.total === l.gross)!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: line.line_id, order_id: truth.line_links[line.line_id] }] })
	assert.equal(r.status, "accepted")
})

test("linking a line to the wrong order is rejected with the reason", () => {
	const s = fresh()
	const line = s.ledger.lines.find((l) => l.type === "charge" && l.payout_id.includes("USD") && truth.line_links[l.line_id])!
	const other = s.ledger.orders.find((o) => o.stream === "paystream-usd" && o.total !== line.gross)!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: line.line_id, order_id: other.order_id }] })
	assert.equal(r.status, "rejected")
	assert.match(r.reason, /does not equal order total/)
})

test("a matcher cannot touch another stream's lines", () => {
	const s = fresh()
	const gbp = s.ledger.lines.find((l) => l.payout_id.includes("GBP") && truth.line_links[l.line_id])!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: gbp.line_id, order_id: truth.line_links[gbp.line_id] }] })
	assert.equal(r.status, "rejected")
})

test("a captured amount that differs from the order total is linked with a warning", () => {
	const s = fresh()
	const order = planted("amount_mismatch")
	const line = s.ledger.lines.find((l) => l.type === "charge" && normalizeRef(l.order_ref) === order)!
	const [r] = run(s, { kind: "line_links", links: [{ line_id: line.line_id, order_id: order }] }, matcherFor(s, line.line_id))
	assert.equal(r.status, "accepted")
	assert.match(r.reason, /WARNING captured amount differs/)
})

test("the second refund debit for one refund is linked with a duplicate warning", () => {
	const s = fresh()
	const order = planted("duplicate_refund")
	const lines = s.ledger.lines.filter((l) => l.type === "refund" && l.order_ref === order)
	assert.equal(lines.length, 2)
	const agent = matcherFor(s, lines[0].line_id)
	const res = run(s, { kind: "line_links", links: lines.map((l) => ({ line_id: l.line_id, order_id: order })) }, agent)
	assert.equal(res[0].status, "accepted")
	assert.match(res[1].reason, /duplicate refund/)
})

test("deposits must add up to the payout net, except a small bank fee which is flagged", () => {
	const s = fresh()
	const split = Object.entries(truth.deposit_links as Record<string, string[]>).find(([, d]) => d.length === 2)!
	const [bad] = run(s, { kind: "deposit_link", payout_id: split[0], deposit_ids: [split[1][0]] })
	assert.equal(bad.status, "rejected")
	const [good] = run(s, { kind: "deposit_link", payout_id: split[0], deposit_ids: split[1] })
	assert.equal(good.status, "accepted")
	const short = planted("bank_fee_short")
	const [fee] = run(s, { kind: "deposit_link", payout_id: short, deposit_ids: truth.deposit_links[short] })
	assert.match(fee.reason, /WARNING deposit is .* short/)
})

test("an EUR payout converted below the reference rate is flagged", () => {
	const s = fresh()
	const p = planted("fx_spread")
	const [r] = run(s, { kind: "deposit_link", payout_id: p, deposit_ids: truth.deposit_links[p] })
	assert.match(r.reason, /WARNING/)
	const [e] = run(s, { kind: "exception", exception_kind: "fx_spread", ref: p, note: "bank rate below reference" })
	assert.equal(e.status, "accepted")
})

test("an exception without evidence in the source rows is rejected", () => {
	const s = fresh()
	const fine = s.ledger.orders.find((o) => !truth.exceptions.some((e: any) => e.ref === o.order_id))!
	for (const kind of ["missing_from_payout", "refund_not_processed", "amount_mismatch", "fee_overcharge"]) {
		const [r] = run(s, { kind: "exception", exception_kind: kind, ref: fine.order_id, note: "looks wrong" })
		assert.equal(r.status, "rejected", kind)
	}
})

test("a refund the processor never debited is confirmed", () => {
	const s = fresh()
	const [r] = run(s, { kind: "exception", exception_kind: "refund_not_processed", ref: planted("refund_not_processed"), note: "customer not paid" })
	assert.equal(r.status, "accepted")
})

test("exception notes may not contain typed amounts", () => {
	const s = fresh()
	const [r] = run(s, { kind: "exception", exception_kind: "missing_from_payout", ref: planted("missing_from_payout"), note: "order worth $44.23 is missing" })
	assert.equal(r.status, "rejected")
	assert.match(r.reason, /figures not taken from facts/)
})

test("the processor email's payout figure is contradicted by the ledger", () => {
	const s = fresh()
	const claim = truth.claims.find((c: any) => c.message_id === "MSG-01")
	const msg = s.ledger.inbox.find((m) => m.message_id === "MSG-01")!
	assert.equal(amountsInText(msg.body).length, 1)
	const [wrong] = run(s, { kind: "claim", message_id: "MSG-01", ref: claim.ref, verdict: "supported" })
	assert.equal(wrong.status, "rejected")
	const [right] = run(s, { kind: "claim", message_id: "MSG-01", ref: claim.ref, verdict: "contradicted" })
	assert.equal(right.status, "accepted")
})

test("every inbox verdict in the answer key is accepted by the Verifier", () => {
	const s = fresh()
	for (const c of truth.claims) assert.equal(run(s, { kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })[0].status, "accepted", c.message_id)
})

test("the answer key itself passes every check (no planted problem is unprovable)", () => {
	const s = fresh()
	linkAll(s)
	for (const c of truth.claims) run(s, { kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })
	for (const e of truth.exceptions) {
		const [r] = run(s, { kind: "exception", exception_kind: e.kind, ref: e.ref, note: "planted" })
		assert.equal(r.status, "accepted", `${e.kind} ${e.ref}: ${r.reason}`)
	}
})

test("number gate: ids, dates and fact tokens pass; typed figures do not", () => {
	assert.deepEqual(findUnsourcedNumbers("Order NW-10023 on PO-PAYSTREAM-USD-1129 (2026-11-29), line L-0042, cost {{F-012}}; 3 items"), [])
	assert.deepEqual(findUnsourcedNumbers("Paid $1,234.56 and €12 at 1.0812, a 2.2% spread, about 4200 total"), ["$1,234.56", "€12", "1.0812", "2.2%", "4200"])
})


test("number gate: bare digits from real ids pass, amounts still do not", () => {
	fresh() // loads the ledger and its id digits
	const order = truth.exceptions.find((e: any) => e.ref.startsWith("NW-")).ref.slice(3)
	assert.deepEqual(findUnsourcedNumbers(`payout 1129 and order ${order} were checked`), [])
	assert.deepEqual(findUnsourcedNumbers("short by 4237 and $12.50"), ["4237", "$12.50"])
})
