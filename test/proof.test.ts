import { test } from "node:test"
import { createHash } from "node:crypto"
import assert from "node:assert/strict"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { buildManifest, verifyManifest } from "../src/proof.js"
import { standardEntries } from "../src/books.js"
import { fresh, run, linkAll, truth } from "./helpers.js"

function closed() {
	const s = fresh()
	linkAll(s)
	for (const c of truth.claims) run(s, { kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })
	for (const e of truth.exceptions) run(s, { kind: "exception", exception_kind: e.kind, ref: e.ref, note: "planted" })
	for (const e of standardEntries(s)) run(s, { kind: "journal", ...e }, "bookkeeper")
	return s
}
const data = join(process.cwd(), "data")

test("a genuine close verifies with no model", () => {
	const r = verifyManifest(buildManifest(closed()), data)
	assert.ok(r.ok, JSON.stringify(r.checks.filter((c) => !c.ok)))
})

test("changing one byte of the source data breaks verification", () => {
	const m = buildManifest(closed())
	const dir = mkdtempSync(join(tmpdir(), "closedesk-tamper-"))
	try {
		cpSync(data, dir, { recursive: true })
		const f = join(dir, "bank_deposits.csv")
		writeFileSync(f, readFileSync(f, "utf8").replace(/,(\d)(\d*),2026-11-28/, (_, a, b) => `,${a === "9" ? "1" : Number(a) + 1}${b},2026-11-28`))
		const r = verifyManifest(m, dir)
		assert.equal(r.ok, false)
		assert.equal(r.checks.find((c) => c.name.startsWith("Source files"))!.ok, false)
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
})

test("editing a decision breaks the root hash", () => {
	const m = buildManifest(closed())
	m.decisions.exceptions[0].ref = "NW-99999"
	const r = verifyManifest(m, data)
	assert.equal(r.ok, false)
	assert.equal(r.checks[0].ok, false)
})

test("a forged decision with a re-computed root is still caught by the replay", () => {
	const m = buildManifest(closed())
	const line = m.decisions.line_links.find((l) => l.order)!
	const other = m.decisions.line_links.find((l) => l.order && l.order !== line.order)!
	line.order = other.order
	const { root, ...body } = m as any
	// attacker recomputes the root so the hash check passes
	const canon = (v: any): string => (Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v))
	m.root = createHash("sha256").update(canon(body)).digest("hex")
	const r = verifyManifest(m, data)
	assert.equal(r.checks[0].ok, true)
	assert.equal(r.ok, false, "replay must reject a line linked to the wrong order")
})

test("a rejected deposit pairing never leaves figures that a later correct pairing reuses", () => {
	const s = fresh()
	const eur = Object.keys(truth.deposit_links).find((p) => p.includes("EUR") && truth.deposit_links[p].length === 1)!
	const wrong = s.ledger.deposits.find((d) => d.account === "ACC-USD-01" && !truth.deposit_links[eur].includes(d.deposit_id) && /TRANSFER FROM SAVINGS/.test(d.memo))!
	assert.equal(run(s, { kind: "deposit_link", payout_id: eur, deposit_ids: [wrong.deposit_id] })[0].status, "rejected")
	// now close properly and check the proof still verifies
	linkAll(s)
	for (const c of truth.claims) run(s, { kind: "claim", message_id: c.message_id, ref: c.ref, verdict: c.verdict })
	for (const e of truth.exceptions) run(s, { kind: "exception", exception_kind: e.kind, ref: e.ref, note: "planted" })
	for (const e of standardEntries(s)) run(s, { kind: "journal", ...e }, "bookkeeper")
	const r = verifyManifest(buildManifest(s), data)
	assert.ok(r.ok, JSON.stringify(r.checks.filter((c) => !c.ok)))
})
