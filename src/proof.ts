/**
 * Proof of Close.
 *
 * A close manifest records what the source files were (SHA-256 of each), every decision the
 * team made and the Verifier accepted (line links, deposit links, exceptions, inbox verdicts,
 * journal entries), the resulting proof (trial balance per currency, clearing per currency),
 * and one root hash over all of it.
 *
 * verifyManifest() replays every decision through a fresh Verifier against the raw files:
 * no model, no API key, nothing the agents wrote. Every decision must be accepted again, the
 * recomputed proof must equal the recorded one, and the root must match. Changing a byte of
 * the data or any decision breaks verification.
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { CloseState } from "./state.js"
import { verify } from "./verifier.js"
import { closeProof, postingFacts } from "./books.js"

export const SOURCE_FILES = ["orders.csv", "refunds.csv", "disputes.csv", "payouts.csv", "payout_lines.csv", "bank_deposits.csv", "fx_rates.csv", "fee_contracts.csv", "inbox.json"]
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest("hex")
/** Canonical JSON: keys sorted, so the same content always hashes the same. */
const canon = (v: unknown): string =>
	Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canon((v as any)[k])}`).join(",")}}` : JSON.stringify(v)

export type Manifest = {
	protocol: "closedesk.proof-of-close/1"
	period: string
	sources: { file: string; sha256: string; bytes: number }[]
	decisions: {
		line_links: { line: string; order: string | null }[]
		deposit_links: { payout: string; deposits: string[] }[]
		claims: { message: string; ref: string; verdict: string }[]
		exceptions: { kind: string; ref: string }[]
		journal: { ref: string; memo: string; lines: { account: string; side: "debit" | "credit"; fact: string }[] }[]
	}
	result: { balanced: boolean; every_cent_explained: boolean; clearing: Record<string, number>; trial_balance: Record<string, number> }
	root: string
}

function resultOf(s: CloseState): Manifest["result"] {
	const p = closeProof(s)
	return {
		balanced: p.balanced,
		every_cent_explained: p.fullyExplained,
		clearing: Object.fromEntries(p.clearing.map((c) => [c.ccy, c.value])),
		trial_balance: Object.fromEntries(p.tb.map((t) => [`${t.account}|${t.ccy}`, t.value])),
	}
}
const rootOf = (m: Omit<Manifest, "root">) => sha(canon(m))

export function buildManifest(s: CloseState): Manifest {
	const sources = SOURCE_FILES.map((file) => {
		const b = readFileSync(join(s.ledger.dir, file))
		return { file, sha256: sha(b), bytes: b.length }
	})
	const body: Omit<Manifest, "root"> = {
		protocol: "closedesk.proof-of-close/1",
		period: "2026-11-27..2026-11-30",
		sources,
		decisions: {
			line_links: [...s.lineLinks.values()].map((l) => ({ line: l.lineId, order: l.orderId })),
			deposit_links: [...s.depositLinks.values()].map((d) => ({ payout: d.payoutId, deposits: d.depositIds })),
			claims: [...s.claims.values()].map((c) => ({ message: c.messageId, ref: c.ref, verdict: c.verdict })),
			exceptions: s.acceptedExceptions().map((e) => ({ kind: e.kind, ref: e.ref })),
			// fact ids depend on registration order, so entries reference facts by their stable key
			journal: s.journal.filter((j) => j.status === "accepted").map((j) => ({ ref: j.ref, memo: j.memo, lines: j.lines.map((l) => ({ account: l.account, side: l.side, fact: s.facts.keyOf(l.fact) ?? l.fact })) })),
		},
		result: resultOf(s),
	}
	return { ...body, root: rootOf(body) }
}

export type Check = { name: string; ok: boolean; detail: string }

export function verifyManifest(m: Manifest, dataDir: string): { ok: boolean; checks: Check[] } {
	const checks: Check[] = []
	const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail })
	const { root, ...body } = m
	add("Root hash matches the manifest's content", rootOf(body) === root, root.slice(0, 16) + "…")
	const bad = m.sources.filter((f) => {
		try {
			return sha(readFileSync(join(dataDir, f.file))) !== f.sha256
		} catch {
			return true
		}
	})
	add("Source files are the ones the close was made from", bad.length === 0, bad.length ? `changed or missing: ${bad.map((f) => f.file).join(", ")}` : `${m.sources.length} files, SHA-256 match`)

	process.env.CLOSEDESK_DATA = dataDir
	const s = new CloseState()
	const agentFor = new Map<string, string>()
	for (const st of new Set(s.ledger.payouts.map((p) => p.stream))) {
		s.assignment.set(`replay-${st}`, st)
		agentFor.set(st, `replay-${st}`)
	}
	let n = 0
	const replay = (proposal: any, agent = "replay") => verify(s, { proposalId: `R-${++n}`, agentId: agent, proposal }).results
	const run = (name: string, items: any[], toProposal: (x: any) => { proposal: any; agent?: string }) => {
		const failed: string[] = []
		for (const x of items) {
			const { proposal, agent } = toProposal(x)
			for (const r of replay(proposal, agent)) if (r.status !== "accepted") failed.push(`${r.item}: ${r.reason}`)
		}
		add(name, failed.length === 0, failed.length ? failed.slice(0, 3).join(" | ") : `${items.length} re-accepted`)
	}
	run("Every payout line link holds", m.decisions.line_links, (l) => {
		const line = s.ledger.line(l.line)
		const stream = line ? s.ledger.payout(line.payout_id)?.stream : undefined
		return { proposal: { kind: "line_links", links: [{ line_id: l.line, order_id: l.order }] }, agent: stream ? agentFor.get(stream) : undefined }
	})
	run("Every deposit link holds", m.decisions.deposit_links, (d) => ({ proposal: { kind: "deposit_link", payout_id: d.payout, deposit_ids: d.deposits } }))
	run("Every inbox verdict holds", m.decisions.claims, (c) => ({ proposal: { kind: "claim", message_id: c.message, ref: c.ref, verdict: c.verdict } }))
	run("Every exception is proven by the source rows", m.decisions.exceptions, (e) => ({ proposal: { kind: "exception", exception_kind: e.kind, ref: e.ref, note: "replay" } }))
	postingFacts(s)
	run("Every journal entry balances and obeys the posting rules", m.decisions.journal, (j) => ({
		proposal: { kind: "journal", ref: j.ref, memo: j.memo, lines: j.lines.map((l: any) => ({ ...l, fact: s.facts.idOf(l.fact) ?? l.fact })) },
	}))
	const got = resultOf(s)
	const same = canon(got) === canon(m.result)
	const diffs = Object.keys({ ...got.trial_balance, ...m.result.trial_balance }).filter((k) => got.trial_balance[k] !== m.result.trial_balance[k]).map((k) => `${k}: recorded ${m.result.trial_balance[k] ?? 0}, recomputed ${got.trial_balance[k] ?? 0}`)
	add("Recomputed books equal the recorded books", same, same ? (got.every_cent_explained ? "clearing nets to zero in every currency" : `clearing: ${JSON.stringify(got.clearing)}`) : diffs.join("; ") || "result differs")
	delete process.env.CLOSEDESK_DATA
	return { ok: checks.every((c) => c.ok), checks }
}
