import { test } from "node:test"
import assert from "node:assert/strict"
import { closeProof, postingFacts, standardEntries, unposted } from "../src/books.js"
import { fresh, run, linkAll, truth } from "./helpers.js"

/** A state where the reconciliation matches the answer key and every planted exception is accepted. */
function reconciled() {
	const s = fresh()
	linkAll(s)
	for (const c of truth.claims) run(s, { kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })
	for (const e of truth.exceptions) run(s, { kind: "exception", exception_kind: e.kind, ref: e.ref, note: "planted" })
	return s
}
const post = (s: any, e: any) => run(s, { kind: "journal", ...e }, "bookkeeper")[0]

test("textbook entries balance, obey posting rules and close the clearing proof in every currency", () => {
	const s = reconciled()
	for (const e of standardEntries(s)) assert.equal(post(s, e).status, "accepted", e.ref)
	assert.deepEqual(unposted(s), [])
	const proof = closeProof(s)
	assert.ok(proof.balanced, "trial balance balances per currency")
	assert.ok(proof.fullyExplained, `clearing: ${JSON.stringify(proof.clearing)}`)
})

test("without the exception entries, clearing is NOT explained (the proof has teeth)", () => {
	const s = reconciled()
	for (const e of standardEntries(s).filter((x) => !x.ref.startsWith("exc:"))) post(s, e)
	assert.equal(closeProof(s).fullyExplained, false)
})

test("an unbalanced entry is rejected", () => {
	const s = reconciled()
	const settle = standardEntries(s).find((e) => e.ref.startsWith("settle:"))!
	const r = post(s, { ...settle, lines: settle.lines.slice(0, -1) })
	assert.equal(r.status, "rejected")
	assert.match(r.reason, /does not balance/)
})

test("posting rules: a fee cannot be posted to sales", () => {
	const s = reconciled()
	const sales = standardEntries(s).find((e) => e.ref.startsWith("sales:"))!
	const settle = standardEntries(s).find((e) => e.ref.startsWith("settle:"))!
	const bad = settle.lines.map((l) => (l.account === "6100" ? { ...l, account: "4000" } : l))
	assert.match(post(s, { ...settle, lines: bad }).reason, /posting rule/)
	assert.equal(post(s, sales).status, "accepted")
})

test("the same figure cannot be posted twice on the same side", () => {
	const s = reconciled()
	const [a] = standardEntries(s).filter((e) => e.ref.startsWith("exc:"))
	assert.equal(post(s, a).status, "accepted")
	const again = post(s, { ...a, ref: standardEntries(s).find((e) => e.ref.startsWith("exc:"))!.ref })
	assert.equal(again.status, "rejected")
})

test("an entry may not mix currencies", () => {
	const s = reconciled()
	const pf = postingFacts(s)
	const usd = pf.streams.find((x) => x.ref === "paystream-usd")!.facts[0].fact
	const eur = pf.streams.find((x) => x.ref === "paystream-eur")!.facts[0].fact
	const r = post(s, { ref: "sales:paystream-usd", memo: "mixed", lines: [{ account: "1150", side: "debit", fact: usd }, { account: "4000", side: "credit", fact: eur }] })
	assert.equal(r.status, "rejected")
})

test("an unknown entry ref is rejected", () => {
	const s = reconciled()
	const e = standardEntries(s)[0]
	assert.match(post(s, { ...e, ref: "made-up" }).reason, /unknown entry ref/)
})
