/**
 * Benchmark: run the whole team on N freshly generated datasets and aggregate the scores.
 *
 *   npm run bench -- --offline                  10 seeds, offline stand-in
 *   npm run bench -- --seeds 5 --model claude-sonnet-4-6
 *   npm run bench -- --seeds 5 -- --rounds 1    anything after a second "--" goes to every run
 *
 * Writes out/bench/summary.md and out/bench/summary.json; each run keeps its own report.
 */
import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { generate } from "./data/generate.js"

const argv = process.argv.slice(2)
const split = argv.indexOf("--")
const own = split >= 0 ? argv.slice(0, split) : argv
const passthrough = split >= 0 ? argv.slice(split + 1) : []
const opt = (n: string, d: string) => (own.includes(`--${n}`) ? own[own.indexOf(`--${n}`) + 1] : d)
const offline = own.includes("--offline")
const seeds = Number(opt("seeds", "10"))
const first = Number(opt("first-seed", "1"))
const parallel = Number(opt("parallel", offline ? "4" : "1"))
const model = opt("model", "")
const root = join(process.cwd(), "out", "bench")
mkdirSync(root, { recursive: true })

type Eval = Record<string, any>
const ratio = (v: string) => v.split("/").map(Number) as [number, number]

async function runSeed(seed: number): Promise<{ seed: number; ev?: Eval; error?: string; ms: number }> {
	const dir = join(root, `seed-${seed}`)
	generate(join(dir, "data"), seed)
	const args = ["tsx", "src/main.ts", "--quiet", "--data", join(dir, "data"), "--out", join(dir, "out"), ...(offline ? ["--offline"] : []), ...(model ? ["--model", model] : []), ...passthrough]
	const t0 = Date.now()
	const code = await new Promise<number>((resolve) => {
		const p = spawn("npx", args, { stdio: ["ignore", "ignore", "pipe"] })
		let err = ""
		p.stderr.on("data", (d) => (err += d))
		p.on("close", (c) => {
			if (c) writeFileSync(join(dir, "stderr.txt"), err)
			resolve(c ?? 1)
		})
	})
	if (code) return { seed, error: `exit ${code}, see ${join(dir, "stderr.txt")}`, ms: Date.now() - t0 }
	return { seed, ev: JSON.parse(readFileSync(join(dir, "out", "eval.json"), "utf8")), ms: Date.now() - t0 }
}

const queue = Array.from({ length: seeds }, (_, i) => first + i)
const results: Awaited<ReturnType<typeof runSeed>>[] = []
await Promise.all(
	Array.from({ length: parallel }, async () => {
		while (queue.length) {
			const seed = queue.shift()!
			const r = await runSeed(seed)
			results.push(r)
			console.log(`seed ${seed}: ${r.error ?? `exceptions ${r.ev!.exceptions_found_by_agents} by agents, lines ${r.ev!.line_links_correct}, deposits ${r.ev!.deposit_links_correct}, books ${r.ev!.every_cent_explained ? "closed" : "OPEN"}`} (${(r.ms / 1000).toFixed(1)}s)`)
		}
	}),
)
results.sort((a, b) => a.seed - b.seed)
const ok = results.filter((r) => r.ev)
const sumRatio = (key: string) => {
	const [a, b] = ok.reduce(([x, y], r) => { const [p, q] = ratio(r.ev![key]); return [x + p, y + q] }, [0, 0])
	return { got: a, of: b, pct: b ? (100 * a) / b : 0 }
}
const rows: [string, string][] = [
	["Runs completed", `${ok.length} / ${results.length}`],
	["Payout lines linked correctly", fmtR(sumRatio("line_links_correct"))],
	["Payouts matched to the right deposit(s)", fmtR(sumRatio("deposit_links_correct"))],
	["Planted problems found by agents", fmtR(sumRatio("exceptions_found_by_agents"))],
	["Planted problems found in total (with safety net)", fmtR(sumRatio("exceptions_found_total"))],
	["False exceptions (total)", String(ok.reduce((a, r) => a + r.ev!.false_exceptions.length, 0))],
	["Inbox claims judged correctly", fmtR(sumRatio("claims_correct"))],
	["Journal entries posted by the agent", fmtR(sumRatio("journal_entries_by_agent"))],
	["Runs with books balanced and every cent explained", `${ok.filter((r) => r.ev!.books_balanced && r.ev!.every_cent_explained).length} / ${ok.length}`],
	["Unsourced numbers in any output", String(ok.reduce((a, r) => a + r.ev!.unsourced_numbers_in_output.length, 0))],
	["Proposals rejected by the Verifier (mean per run)", (ok.reduce((a, r) => a + r.ev!.proposals_rejected_by_verifier, 0) / Math.max(ok.length, 1)).toFixed(1)],
	["Number Gate send-backs (total)", String(ok.reduce((a, r) => a + r.ev!.number_gate_sendbacks, 0))],
	["Model calls / tokens (total)", `${ok.reduce((a, r) => a + (r.ev!.usage?.calls ?? 0), 0)} / ${ok.reduce((a, r) => a + (r.ev!.usage?.inputTokens ?? 0) + (r.ev!.usage?.outputTokens ?? 0), 0).toLocaleString()}`],
	["Mean run time", `${(results.reduce((a, r) => a + r.ms, 0) / Math.max(results.length, 1) / 1000).toFixed(1)}s`],
]
function fmtR(r: { got: number; of: number; pct: number }) {
	return `${r.got} / ${r.of} (${r.pct.toFixed(1)}%)`
}
const missedKinds: Record<string, number> = {}
for (const r of ok) for (const m of r.ev!.missed_exceptions) missedKinds[m.split("|")[0]] = (missedKinds[m.split("|")[0]] ?? 0) + 1
const label = offline ? "offline stand-in (not an LLM)" : model || "default model"
const md = [
	`# CloseDesk benchmark — ${label}`,
	``,
	`Seeds ${first}–${first + seeds - 1}${passthrough.length ? ` · run flags: \`${passthrough.join(" ")}\`` : ""}`,
	``,
	`| Metric | Result |`,
	`|---|---|`,
	...rows.map(([k, v]) => `| ${k} | ${v} |`),
	``,
	Object.keys(missedKinds).length ? `Missed problems by kind: ${Object.entries(missedKinds).map(([k, v]) => `${k} ×${v}`).join(", ")}` : `No planted problem was missed.`,
	``,
	`| Seed | Exceptions (agents) | Lines | Deposits | Claims | Books | Review |`,
	`|---|---|---|---|---|---|---|`,
	...results.map((r) => (r.ev ? `| ${r.seed} | ${r.ev.exceptions_found_by_agents} | ${r.ev.line_links_correct} | ${r.ev.deposit_links_correct} | ${r.ev.claims_correct} | ${r.ev.every_cent_explained ? "closed" : "open"} | ${r.ev.memo_review} |` : `| ${r.seed} | ${r.error} | | | | | |`)),
].join("\n")
writeFileSync(join(root, "summary.md"), md + "\n")
writeFileSync(join(root, "summary.json"), JSON.stringify({ label, seeds: results, rows: Object.fromEntries(rows) }, null, 2))
console.log(`\n${md}\n\nWritten: out/bench/summary.md`)
