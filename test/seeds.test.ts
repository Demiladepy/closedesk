import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { generate } from "../src/data/generate.js"
import { CloseState } from "../src/state.js"
import { verify } from "../src/verifier.js"
import { closeProof, standardEntries } from "../src/books.js"

// For many random datasets: the answer key must pass every Verifier check, and the
// textbook journal must balance and close the clearing proof. If this fails, either the
// generator plants something the Verifier cannot prove, or a check is wrong.
test("generator and Verifier agree on 25 random seeds", () => {
	for (let seed = 1; seed <= 25; seed++) {
		const dir = mkdtempSync(join(tmpdir(), "closedesk-"))
		try {
			generate(dir, seed)
			const truth = JSON.parse(readFileSync(join(dir, "ground_truth.json"), "utf8"))
			process.env.CLOSEDESK_DATA = dir
			const s = new CloseState()
			for (const st of ["paystream-usd", "paystream-eur", "walletpay-gbp"]) s.assignment.set(`m-${st}`, st)
			let n = 0
			const run = (proposal: any, agentId = "x") => verify(s, { proposalId: `s${seed}-${++n}`, agentId, proposal }).results
			for (const [line, order] of Object.entries(truth.line_links)) {
				const stream = s.ledger.payout(s.ledger.line(line)!.payout_id)!.stream
				const [r] = run({ kind: "line_links", links: [{ line_id: line, order_id: order }] }, `m-${stream}`)
				assert.equal(r.status, "accepted", `seed ${seed} ${line}: ${r.reason}`)
			}
			for (const [p, deps] of Object.entries(truth.deposit_links)) assert.equal(run({ kind: "deposit_link", payout_id: p, deposit_ids: deps })[0].status, "accepted", `seed ${seed} ${p}`)
			for (const c of truth.claims) assert.equal(run({ kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })[0].status, "accepted", `seed ${seed} ${c.message_id}`)
			for (const e of truth.exceptions) {
				const [r] = run({ kind: "exception", exception_kind: e.kind, ref: e.ref, note: "planted" })
				assert.equal(r.status, "accepted", `seed ${seed} ${e.kind} ${e.ref}: ${r.reason}`)
			}
			for (const e of standardEntries(s)) assert.equal(run({ kind: "journal", ...e })[0].status, "accepted", `seed ${seed} ${e.ref}`)
			const proof = closeProof(s)
			assert.ok(proof.balanced && proof.fullyExplained, `seed ${seed}: ${JSON.stringify(proof.clearing)}`)
		} finally {
			delete process.env.CLOSEDESK_DATA
			rmSync(dir, { recursive: true, force: true })
		}
	}
})
