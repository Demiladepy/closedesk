/**
 * CloseDesk — a Mozaik agent team that closes a store's Black Friday books.
 *
 *   npm start                     real run (needs ANTHROPIC_API_KEY, or OPENAI_API_KEY with --model gpt-5.4-mini)
 *   npm start -- --offline        no key: rule-based stand-in model drives the same pipeline
 *
 * Flags: --model <name>  --approve (ask y/N at the approval gate)  --approve-all
 *        --limit <amount in major units, default 100>  --concurrency <n, default 3>  --rounds <n, default 3>  --quiet
 */
import "dotenv/config"
import { mkdirSync, writeFileSync, createWriteStream } from "node:fs"
import { join } from "node:path"
import { createHuman, SemanticEvent, SituationSpecification } from "@mozaik-ai/core"
import { CloseState, initializeRuntime, join as joinRuntime, sendEvent, state } from "./state.js"
import { buildTeam } from "./agents.js"
import { ResilientRunner, providerRunner, usage } from "./runner.js"
import { OfflineModel } from "./mock-model.js"
import { renderReport } from "./report.js"
import { renderHtml } from "./html.js"
import { renderDemo } from "./demo.js"
import { buildManifest, verifyManifest } from "./proof.js"
import { evaluate } from "./eval.js"
import { explainFacts } from "./tools.js"

const argv = process.argv.slice(2)
const flag = (n: string) => argv.includes(`--${n}`)
const opt = (n: string, d: string) => {
	const i = argv.indexOf(`--${n}`)
	return i >= 0 && argv[i + 1] ? argv[i + 1] : d
}
const offline = flag("offline")
const model = offline ? "offline-stand-in" : opt("model", process.env.CLOSEDESK_MODEL ?? "claude-sonnet-4-6")
const quiet = flag("quiet")

if (!offline) {
	const need = model.startsWith("claude") ? "ANTHROPIC_API_KEY" : model.startsWith("gemini") ? "GEMINI_API_KEY" : "OPENAI_API_KEY"
	if (!process.env[need]) {
		console.error(`\n${need} is not set. Put it in .env (see .env.example), or run without a key:\n\n  npm start -- --offline\n`)
		process.exit(1)
	}
}

if (argv.includes("--data")) process.env.CLOSEDESK_DATA = opt("data", "data")
const OUT = opt("out", join(process.cwd(), "out"))
mkdirSync(OUT, { recursive: true })
const audit = createWriteStream(join(OUT, "audit.jsonl"))

initializeRuntime({
	state: new CloseState(),
	inferenceRunnerConfig: { runner: new ResilientRunner(offline ? new OfflineModel() : providerRunner(), Number(opt("concurrency", "3")), Number(opt("max-calls", offline ? "100000" : "400"))) },
})
process.on("unhandledRejection", (e) => console.error("[unhandled]", e))
// Mozaik's cloud client warns once per loop when MOZAIK_API_KEY is unset (telemetry is then off). Show it once.
const warn = console.warn.bind(console)
const seen = new Set<string>()
console.warn = (...a: any[]) => {
	const k = String(a[0])
	if (k.startsWith("mozaik cloud:")) {
		if (seen.has(k)) return
		seen.add(k)
	}
	warn(...a)
}

// ---------- observer: live console + append-only audit log ----------
const t0 = Date.now()
const C = { dim: "\x1b[2m", reset: "\x1b[0m", green: "\x1b[32m", red: "\x1b[31m", yellow: "\x1b[33m", cyan: "\x1b[36m", bold: "\x1b[1m" }
const ts = () => `${C.dim}${((Date.now() - t0) / 1000).toFixed(1).padStart(5)}s${C.reset}`
class AnyEvent extends SituationSpecification {
	isSatisfiedBy() {
		return true
	}
}
const observer = createHuman({
	name: "Auditor",
	capabilities: ["audit"],
	handlers: [
		{
			specification: new AnyEvent(),
			processor: {
				apply({ event }) {
					const s = state()
					const who = s.nameOf(event.producerId)
					const p: any = event.payload
					if (event.type !== "inference.stream") audit.write(JSON.stringify({ t: event.occurredAt, type: event.type, producer: who, payload: event.type === "message_received.completed" || event.type === "inference.started" || event.type === "function_call.started" ? undefined : p }) + "\n")
					const at = Date.now() - s.startedAt
					if (event.type === "message_received.started") s.spans.push({ agent: who, loopId: p.loopId, start: at, calls: 0 })
					if (event.type === "function_call.started") { const sp = s.spans.find((x) => x.loopId === p.loopId); if (sp) sp.calls++ }
					const rp = (type: string, text: string, ok?: boolean) => s.replay.push({ t: at, agent: who, type, text, ok })
					switch (event.type) {
						case "message_received.started": rp("start", "started"); break
						case "function_call.started": rp("tool", p.call.name); break
						case "closedesk.verdict": {
							const res = p.results as any[]
							const target = s.nameOf(p.agentId)
							const links = res.filter((r) => r.item.includes("→L") || /^L-\d+→/.test(r.item))
							if (links.length) rp("verdict", `${links.filter((r) => r.status === "accepted").length} payout lines confirmed for ${target}`, true)
							for (const r of res) {
								if (/^L-\d+→/.test(r.item) && r.status === "accepted") continue
								if (r.status === "rejected") { rp("reject", `${r.item}: ${explainFacts(r.reason).replace(/\{\{(F-\d+)\}\} /g, "")}`, false); continue }
								const [kind, ref] = r.item.split(":")
								const exc = s.acceptedExceptions().find((e) => e.kind === kind && e.ref === ref)
								if (exc) { const f = s.facts.get(exc.factIds[0]); rp("problem", `${exc.id}|${kind}|${ref}|${f ? s.facts.display(f) : ""}|${exc.raisedBy}`, true); continue }
								if (r.item.startsWith("journal ")) { rp("entry", r.item.slice(8), true); continue }
								if (r.item.startsWith("draft ")) { rp("draft", r.item.slice(6), true); continue }
								if (r.item.includes("→[")) { rp("deposit", r.item, true); continue }
								if (/^MSG-/.test(r.item)) { rp("claim", r.item, true); continue }
							}
							break
						}
						case "closedesk.gate": rp("gate", `${p.gate}: ${p.detail}`, false); break
						case "closedesk.rework": rp("rework", s.nameOf(p.agentId)); break
						case "closedesk.ready_to_post": rp("phase", "Reconciliation verified. Posting the books."); break
						case "closedesk.books_ready": rp("phase", "Books posted. Writing the memo."); break
						case "closedesk.memo_draft": rp("phase", "Memo drafted. Reviewer checking it."); break
						case "model.answer": rp("done", String(p.answer?.content?.text ?? "").slice(0, 140)); break
					}
					if (event.type === "model.answer") { const sp = s.spans.find((x) => x.loopId === p.loopId); if (sp) sp.end = at }
					if (quiet) return
					const line = (color: string, text: string) => console.log(`${ts()} ${color}${who.padEnd(24)}${C.reset} ${text}`)
					switch (event.type) {
						case "function_call.started":
							return line(C.cyan, `→ ${p.call.name}${p.call.args.length > 2 ? ` ${p.call.args.slice(0, 90)}${p.call.args.length > 90 ? "…" : ""}` : ""}`)
						case "closedesk.verdict": {
							const acc = p.results.filter((r: any) => r.status === "accepted").length
							const rej = p.results.filter((r: any) => r.status === "rejected")
							line(C.green, `✓ ${acc} accepted${rej.length ? `${C.red}  ✗ ${rej.length} rejected` : ""}${C.reset} ${C.dim}(for ${s.nameOf(p.agentId)})${C.reset}`)
							for (const r of rej.slice(0, 3)) console.log(`        ${C.red}✗ ${r.item}: ${explainFacts(r.reason).slice(0, 140)}${C.reset}`)
							return
						}
						case "closedesk.gate":
							return line(C.yellow, `⛔ ${p.gate}: ${p.detail.slice(0, 140)}`)
						case "closedesk.rework":
							return line(C.yellow, `↻ rework for ${s.nameOf(p.agentId)}: ${p.message.slice(40, 200)}`)
						case "closedesk.books_ready":
							return line(C.bold, "📒 books ready → Controller")
						case "model.answer":
							return line(C.bold, `✎ ${p.answer.content.text.split("\n")[0].slice(0, 120)}`)
					}
				},
			},
		},
	],
})
joinRuntime(observer)
state().names.set(observer.getId(), "Auditor")

// ---------- team ----------
const finished = new Promise<void>((resolve) => {
	const { coordinator } = buildTeam({
		model,
		maxRounds: Number(opt("rounds", "3")),
		reviewRounds: Number(opt("review-rounds", "2")),
		gates: { approvalLimitMinor: Math.round(Number(opt("limit", "100")) * 100), approvalMode: flag("approve-all") ? "approve-all" : flag("approve") ? "interactive" : "pending" },
		onDone: resolve,
	})
	console.log(`${C.bold}CloseDesk${C.reset} · Northwind Goods (fictional) · Black Friday close · model ${model}${offline ? ` ${C.yellow}(offline stand-in, not an LLM)${C.reset}` : ""}\n`)
	sendEvent(SemanticEvent.create("closedesk.kickoff", coordinator.getId(), { period: "2026-11-27..2026-11-30" }), coordinator.getId())
})

const timeout = new Promise<"timeout">((r) => setTimeout(() => r("timeout"), Number(opt("timeout", "900")) * 1000).unref())
const result = await Promise.race([finished, timeout])
const s = state()
if (result === "timeout") console.error(`\n${C.red}Timed out; writing what the team has so far.${C.reset}`)

const tokens = offline ? "offline: 0 tokens" : `${usage.calls} model calls, ${usage.inputTokens.toLocaleString()} in / ${usage.outputTokens.toLocaleString()} out tokens${usage.failures ? `, ${usage.failures} failed` : ""}${usage.budgetHit ? " (call budget reached)" : ""}`
const report = renderReport(s, { model, mode: offline ? "offline stand-in" : "live", durationMs: Date.now() - t0, tokens })
writeFileSync(join(OUT, "close-report.md"), report)
const ev = evaluate(s)
const manifest = buildManifest(s)
s.proofRoot = manifest.root
writeFileSync(join(OUT, "close-manifest.json"), JSON.stringify(manifest, null, 2))
const proofCheck = verifyManifest(manifest, s.ledger.dir)
const meta = { model, mode: offline ? "offline stand-in" : "live", durationMs: Date.now() - t0, tokens, ev, proof: { root: manifest.root, ...proofCheck } }
writeFileSync(join(OUT, "close-report.html"), renderHtml(s, meta, { standalone: true }))
writeFileSync(join(OUT, "demo.html"), renderDemo(s, meta))
writeFileSync(join(OUT, "close-report.fragment.html"), renderHtml(s, meta, { standalone: false }))
writeFileSync(join(OUT, "facts.json"), JSON.stringify(s.facts.all(), null, 2))
writeFileSync(join(OUT, "exceptions.json"), JSON.stringify(s.exceptions, null, 2))
writeFileSync(join(OUT, "eval.json"), JSON.stringify({ model, offline, ...ev, usage }, null, 2))
audit.end()

console.log(`\n${C.bold}Score against the answer key${C.reset} (data/ground_truth.json — agents never see it)`)
for (const [k, v] of Object.entries(ev)) console.log(`  ${k.replace(/_/g, " ").padEnd(32)} ${Array.isArray(v) ? (v.length ? v.join(", ") : "none") : v}`)
const rel = (f: string) => join(OUT, f).replace(process.cwd() + "/", "")
console.log(`\nReport: ${rel("close-report.html")} (and .md) · facts: ${rel("facts.json")} · audit trail: ${rel("audit.jsonl")} · ${tokens}`)
process.exit(0)
