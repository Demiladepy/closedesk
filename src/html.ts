/**
 * The close as a web page (out/close-report.html, and docs/index.html for the sample).
 *
 * Design: Apple-style product page. System type with tight display tracking, white and
 * light-grey bands, spec-sheet tables, and Apple's own device for claims: every figure
 * carries a numbered superscript footnote. Here the footnotes are the fact registry, so
 * the fine print at the bottom lists the source rows behind every number on the page.
 *
 * Self-contained: one file, no scripts required, light and dark themes.
 */
import { type CloseState } from "./state.js"
import { FACT_TOKEN } from "./facts.js"
import { ACCOUNTS, closeProof } from "./books.js"
import { payoutRows } from "./report.js"

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const KIND: Record<string, { title: string; who: "Processor" | "Bank" | "Customer" | "Store team" | "Sender" }> = {
	missing_from_payout: { title: "Paid order missing from every payout", who: "Processor" },
	amount_mismatch: { title: "Captured less than the order total", who: "Processor" },
	duplicate_refund: { title: "Refund debited twice", who: "Processor" },
	refund_not_processed: { title: "Refund never reached the customer", who: "Customer" },
	fee_overcharge: { title: "Fee above the contract rate", who: "Processor" },
	unknown_line: { title: "Payout line for an unknown order", who: "Processor" },
	deposit_missing: { title: "Payout never reached the bank", who: "Bank" },
	bank_fee_short: { title: "Deposit short of the payout", who: "Bank" },
	fx_spread: { title: "Conversion below the reference rate", who: "Bank" },
	lost_dispute_unbooked: { title: "Lost chargeback still booked as a sale", who: "Store team" },
	dispute_open: { title: "Chargeback open, funds held", who: "Store team" },
	false_claim: { title: "Email claim contradicted by the ledger", who: "Sender" },
}
const WHO_ORDER = ["Processor", "Bank", "Customer", "Store team", "Sender"]

export function renderHtml(s: CloseState, meta: { model: string; mode: string; durationMs: number; tokens: string; ev?: Record<string, any>; proof?: { root: string; ok: boolean; checks: { name: string; ok: boolean; detail: string }[] } }, opts: { standalone: boolean }) {
	// ---------- footnotes: facts numbered in order of first use ----------
	const notes = new Map<string, number>()
	const fact = (id: string) => s.facts.get(id)
	const cite = (id: string) => {
		const f = fact(id)
		if (!f) return `<span class="redacted">[unknown fact]</span>`
		if (!notes.has(id)) notes.set(id, notes.size + 1)
		const n = notes.get(id)!
		return `<span class="fig">${esc(s.facts.display(f))}<a class="fn" href="#fn-${n}" title="${esc(`${f.label} · ${f.sources.slice(0, 3).join(", ")}${f.sources.length > 3 ? " …" : ""}`)}">${n}</a></span>`
	}
	const inline = (t: string) => esc(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\{\{\s*(F-\d{3,})\s*\}\}/g, (_, id) => cite(id))
	const prose = (t: string) => {
		const out: string[] = []
		let list: "ol" | "ul" | null = null
		const close = () => list && (out.push(`</${list}>`), (list = null))
		for (const raw of t.split("\n")) {
			const line = raw.trim()
			if (!line) { close(); continue }
			let m
			if ((m = line.match(/^#{2,3}\s+(.*)/))) { close(); out.push(`<h3>${inline(m[1])}</h3>`) }
			else if ((m = line.match(/^\d+\.\s+(.*)/))) { if (list !== "ol") { close(); out.push("<ol>"); list = "ol" } out.push(`<li>${inline(m[1])}</li>`) }
			else if ((m = line.match(/^[-*]\s+(.*)/))) { if (list !== "ul") { close(); out.push("<ul>"); list = "ul" } out.push(`<li>${inline(m[1])}</li>`) }
			else { close(); out.push(`<p>${inline(line)}</p>`) }
		}
		close()
		return out.join("\n")
	}

	const L = s.ledger
	const proof = closeProof(s)
	const rows = payoutRows(s)
	const exceptions = s.acceptedExceptions()
	const drafts = s.drafts.filter((d) => d.status === "accepted")
	const posted = s.journal.filter((j) => j.status === "accepted")
	const received = rows.filter((r) => r.status.startsWith("received")).length
	const tbFacts = (acct: string) => proof.tb.filter((t) => t.account === acct)
	const explained = proof.fullyExplained

	// ---------- hero ----------
	const unexplained = proof.clearing.filter((c) => !c.explained)
	const headline = explained ? "Every cent is explained." : "The weekend is not closed yet."
	const owed = tbFacts("1180")
	// liabilities carry a credit (negative) balance; quote the positive exception figures instead
	const payable = exceptions.filter((e) => e.kind === "refund_not_processed").map((e) => ({ fact: e.factIds[0] }))
	const transit = tbFacts("1160")
	const list = (xs: { fact: string }[]) => xs.map((x) => cite(x.fact)).join(" + ")
	const sub = [
		explained
			? `Black Friday to Cyber Monday reconciles to the cent across ${L.payouts.length} payouts in three currencies.`
			: `${unexplained.map((c) => `${cite(c.fact)} in ${c.ccy}`).join(" and ")} is still unexplained in processor clearing.`,
		owed.length ? `Processors owe the store ${list(owed)}.` : "",
		payable.length ? `Customers are owed ${list(payable)}.` : "",
		transit.length ? `${list(transit)} is still in transit.` : "",
	].filter(Boolean).join(" ")

	// ---------- highlights ----------
	const stat = (big: string, label: string, note?: string) => `<div class="stat"><div class="stat-big">${big}</div><div class="stat-label">${label}</div>${note ? `<div class="stat-note">${note}</div>` : ""}</div>`
	const highlights = [
		stat(`${received}<span class="of">/${rows.length}</span>`, "payouts matched to the bank", rows.length - received ? `${rows.length - received} ${rows.length - received === 1 ? "needs" : "need"} follow-up` : "all received"),
		stat(String(exceptions.length), "problems verified", `${exceptions.filter((e) => !e.raisedBy.includes("safety net")).length} found by agents`),
		stat(`${s.lineLinks.size}<span class="of">/${L.lines.length}</span>`, "payout lines tied to orders", "references checked to the cent"),
		stat(proof.balanced ? "Balanced" : "Off", "double-entry books", `${posted.length} journal entries`),
	].join("")

	// ---------- problems grouped by who must act ----------
	const draftFor = (id: string) => drafts.filter((d) => d.exceptionId === id)
	const groups = WHO_ORDER.map((who) => ({ who, items: exceptions.filter((e) => (KIND[e.kind]?.who ?? "Store team") === who) })).filter((g) => g.items.length)
	const problems = groups
		.map(
			(g) => `<div class="group"><h3 class="group-title">${g.who}<span class="count">${g.items.length}</span></h3><ul class="problems">${g.items
				.map((e) => {
					const d = draftFor(e.id)
					return `<li class="problem"><div class="p-main"><div class="p-title">${esc(KIND[e.kind]?.title ?? e.kind)}</div><div class="p-ref"><code>${esc(e.ref)}</code> · ${esc(e.id)} · ${e.raisedBy.includes("safety net") ? `<span class="tag tag-muted">raised by safety net</span>` : `found by ${esc(e.raisedBy)}`}</div></div><div class="p-impact">${e.factIds.slice(0, 2).map(cite).join("<br>") || "—"}</div><div class="p-state">${d.length ? `<a class="tag tag-ok" href="#draft-${esc(d[0].id)}">Draft ready</a>` : `<span class="tag tag-muted">No draft</span>`}</div></li>`
				})
				.join("")}</ul></div>`,
		)
		.join("")

	// ---------- payouts ----------
	const stateTag = (st: string) => (st === "received" || st === "received in parts" || st === "received (converted)" ? `<span class="tag tag-ok">${esc(st)}</span>` : st.startsWith("received") ? `<span class="tag tag-warn">${esc(st)}</span>` : `<span class="tag tag-bad">${esc(st)}</span>`)
	const payoutTable = `<div class="scroll"><table class="spec"><thead><tr><th>Payout</th><th class="num">Processor net</th><th class="num">Bank received</th><th>Deposits</th><th class="num">Lines</th><th>Status</th></tr></thead><tbody>${rows
		.map((r) => `<tr><td><code>${esc(r.p.payout_id)}</code><div class="sub">${esc(r.p.processor)} · ${esc(r.p.payout_date)}</div></td><td class="num">${cite(r.net.id)}</td><td class="num">${r.received ? cite(r.received.id) : "—"}</td><td>${r.deposits.map((d) => `<code>${esc(d)}</code>`).join(" ") || "—"}</td><td class="num">${r.linked}/${r.lines}</td><td>${stateTag(r.status)}</td></tr>`)
		.join("")}</tbody></table></div>`

	// ---------- books ----------
	const ccyName: Record<string, string> = { USD: "US dollar", EUR: "Euro", GBP: "Pound sterling" }
	const proofTiles = proof.clearing.map((c) => `<div class="tile ${c.explained ? "" : "tile-bad"}"><div class="tile-eyebrow">${esc(ccyName[c.ccy] ?? c.ccy)} clearing</div><div class="tile-big">${cite(c.fact)}</div><div class="tile-note">${c.explained ? "left unexplained" : "not yet explained"}</div></div>`).join("")
	const tbTable = `<div class="scroll"><table class="spec"><thead><tr><th>Account</th><th>Currency</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>${proof.tb
		.map((t) => `<tr><td><span class="acct">${t.account}</span> ${esc(t.name)}</td><td>${t.ccy}</td><td class="num">${t.value > 0 ? cite(t.fact) : ""}</td><td class="num">${t.value < 0 ? cite(t.fact) : ""}</td></tr>`)
		.join("")}</tbody></table></div>`
	const journal = `<div class="scroll"><table class="spec journal"><thead><tr><th>Entry</th><th>Account</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead><tbody>${posted
		.map((j) => j.lines.map((l, i) => `<tr${i ? "" : ' class="first"'}><td>${i ? "" : `<strong>${esc(j.id)}</strong><div class="sub">${esc(j.memo)}${j.by.includes("safety net") ? " · safety net" : ""}</div>`}</td><td><span class="acct">${l.account}</span> ${esc(ACCOUNTS[l.account].name)}</td><td class="num">${l.side === "debit" ? cite(l.fact) : ""}</td><td class="num">${l.side === "credit" ? cite(l.fact) : ""}</td></tr>`).join(""))
		.join("")}</tbody></table></div>`

	// ---------- outreach ----------
	const outreach = drafts
		.map((d) => {
			const e = exceptions.find((x) => x.id === d.exceptionId)
			return `<article class="mail" id="draft-${esc(d.id)}"><header><div class="mail-row"><span class="k">To</span><span>${esc(d.to)}</span></div><div class="mail-row"><span class="k">Subject</span><span>${esc(d.subject)}</span></div><div class="mail-row"><span class="k">About</span><span>${esc(d.exceptionId)}${e ? ` · ${esc(KIND[e.kind]?.title ?? e.kind)}` : ""}</span></div></header><div class="mail-body">${prose(d.body)}</div></article>`
		})

	// ---------- team timeline ----------
	const spans = s.spans.filter((x) => x.end !== undefined)
	const agents = [...new Set(spans.map((x) => x.agent))]
	const tEnd = Math.max(1, ...spans.map((x) => x.end!))
	const W = 980, labelW = 200, rowH = 30, top = 8, axisH = 28
	const H = top + agents.length * rowH + axisH
	const x = (t: number) => labelW + ((W - labelW - 12) * t) / tEnd
	const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((st) => tEnd / 1000 / st <= 8) ?? 600
	const ticks = Array.from({ length: Math.floor(tEnd / 1000 / step) + 1 }, (_, i) => i * step)
	const timeline = `<svg class="timeline" viewBox="0 0 ${W} ${H}" role="img" aria-label="When each agent was working">${ticks
		.map((t) => `<line class="grid" x1="${x(t * 1000)}" x2="${x(t * 1000)}" y1="${top}" y2="${H - axisH + 4}"/><text class="axis" x="${x(t * 1000)}" y="${H - 8}" text-anchor="middle">${t}s</text>`)
		.join("")}${agents
		.map((a, i) => {
			const y = top + i * rowH
			const bars = spans.filter((sp) => sp.agent === a).map((sp) => `<rect class="bar" x="${x(sp.start)}" y="${y + 9}" width="${Math.max(3, x(sp.end!) - x(sp.start))}" height="12" rx="6"><title>${esc(a)}: ${(sp.start / 1000).toFixed(1)}s–${(sp.end! / 1000).toFixed(1)}s, ${sp.calls} tool calls</title></rect>`).join("")
			return `<text class="lane" x="0" y="${y + 19}">${esc(a)}</text>${bars}`
		})
		.join("")}</svg>`
	const team = [...s.work.entries()].map(([id, w]) => `<tr><td>${esc(s.nameOf(id))}</td><td class="num">${w.rounds}</td><td>${w.status === "done" ? `<span class="tag tag-ok">done</span>` : `<span class="tag tag-bad">${esc(w.status)}</span>`}</td></tr>`).join("")
	const checks = [
		["Proposals checked by the Verifier", String(s.verdicts.size)],
		["Items rejected and sent back", String(s.rejected.length)],
		["Answers sent back by the Number Gate", String(s.gateLog.filter((g) => g.gate === "number-gate").length)],
		["Adjustments through the Approval Gate", String(s.gateLog.filter((g) => g.gate === "approval-gate").length)],
		["Memo reviews", s.reviews.map((r) => r.verdict).join(" → ") || "none"],
		["Follow-ups drafted", `${drafts.length} for ${s.chaser.queued.size} problems`],
	].map(([k, v]) => `<tr><td>${k}</td><td class="num">${esc(v)}</td></tr>`).join("")

	// memo last-but-one so its citations get numbers after the headline figures
	const PARTY_LABEL: Record<string, string> = { processor: "Processor", bank: "Bank", customer: "Customer", "store team": "Store team", sender: "Sender" }
	const memo = s.memo
		? `<div class="memo-head"><span class="tag ${s.memo.status === "closed" ? "tag-ok" : "tag-warn"}">${s.memo.status === "closed" ? "Closed" : "Open"}</span><h3 class="memo-headline">${inline(s.memo.headline)}</h3></div>
<p class="memo-summary">${inline(s.memo.summary)}</p>
<ol class="actions">${s.memo.actions
				.map((a) => {
					const e = exceptions.find((x) => x.id === a.exception_id)
					return `<li class="action"><div class="a-top"><span class="a-id">${esc(a.exception_id)}</span><span class="a-title">${esc(e ? KIND[e.kind]?.title ?? e.kind : "")}</span><span class="tag tag-muted">${esc(PARTY_LABEL[a.party] ?? a.party)}</span>${a.approval_pending ? '<span class="tag tag-warn">Approval pending</span>' : ""}</div><p>${inline(a.action)}</p></li>`
				})
				.join("")}</ol>
<p class="memo-verified">${inline(s.memo.verified)}</p>
<p class="memo-note">Written by the Controller agent, checked by the Reviewer agent. Not financial advice.</p>`
		: s.report
			? prose(s.report.replace(/^\s*-{3,}\s*$/gm, "").replace(/(^|\s)\*(?!\*)([^*\n]+)\*(?!\*)/g, "$1$2"))
			: `<p class="muted">The Controller did not produce a memo.</p>`
	const footnotes = [...notes.entries()]
		.map(([id, n]) => {
			const f = fact(id)!
			return `<li id="fn-${n}" value="${n}"><span class="fn-val">${esc(s.facts.display(f))}</span> ${esc(f.label)}. ${esc(f.derivation.charAt(0).toUpperCase() + f.derivation.slice(1))}. Source: ${f.sources.map((x) => `<code>${esc(x)}</code>`).join(", ")}. <span class="fn-id">${id}</span></li>`
		})
		.join("")

	const body = `
<nav class="nav"><div class="wrap nav-in"><a class="brand" href="#top"><svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" class="mark-bg"/><circle cx="32" cy="32" r="17" fill="none" class="mark-fg-stroke" stroke-width="4"/><rect x="23" y="25.5" width="18" height="4" rx="2" class="mark-fg"/><rect x="23" y="34.5" width="18" height="4" rx="2" class="mark-fg"/></svg><span>CloseDesk</span></a><div class="nav-links"><a href="#problems">Problems</a><a href="#payouts">Payouts</a><a href="#books">Books</a><a href="#outreach">Follow-ups</a><a href="#team">Team</a>${meta.proof ? '<a href="#proof">Proof</a>' : ""}${meta.ev ? '<a href="#score">Score</a>' : ""}<a href="#memo">Memo</a></div></div></nav>
<main id="top">
<section class="hero"><div class="wrap">
<p class="eyebrow">Northwind Goods · Black Friday close · 27–30 November 2026</p>
<h1>${headline}</h1>
<p class="lede">${sub}</p>
<p class="hero-cta"><a class="cta" href="demo.html">Try the demo</a><a class="cta-2" href="#proof">See the proof</a></p>
<p class="meta">Prepared by ten agents on Mozaik · ${esc(meta.mode === "live" ? meta.model : "offline stand-in model")} · ${(meta.durationMs / 1000).toFixed(1)} seconds</p>
</div></section>

<section class="band"><div class="wrap"><div class="stats">${highlights}</div></div></section>

<section id="problems"><div class="wrap">
<h2>What needs someone's attention.</h2>
<p class="section-lede">Each problem below was proposed by an agent and confirmed by the Verifier against the source rows. Grouped by who has to act.</p>
${problems}
</div></section>

<section id="payouts" class="band"><div class="wrap">
<h2>Every payout, traced to the bank.</h2>
<p class="section-lede">Processor statements on the left, bank deposits on the right. Split deposits, bank fees and euro conversions included.</p>
${payoutTable}
</div></section>

<section id="books"><div class="wrap">
<h2>Books that prove themselves.</h2>
<p class="section-lede">Sales go into processor clearing. Settlements and corrections take them out. When clearing reaches exactly zero, every cent between the store and the bank is accounted for.</p>
<div class="tiles">${proofTiles}</div>
<details><summary>Trial balance <span class="summary-note">${proof.tb.length} accounts</span></summary>${tbTable}</details>
<details><summary>Journal <span class="summary-note">${posted.length} entries</span></summary>${journal}</details>
</div></section>

${drafts.length ? `<section id="outreach" class="band"><div class="wrap">
<h2>Follow-ups, written and waiting.</h2>
<p class="section-lede">Drafted by the Chaser the moment each problem was confirmed. Nothing has been sent; a person reviews each one.</p>
<div class="mails">${outreach.slice(0, 4).join("")}</div>${outreach.length > 4 ? `<details class="more"><summary>${outreach.length - 4} more follow-ups</summary><div class="mails">${outreach.slice(4).join("")}</div></details>` : ""}
</div></section>` : ""}

<section id="team"><div class="wrap">
<h2>Ten participants. One runtime.</h2>
<p class="section-lede">Agents react to events instead of waiting their turn. Each bar is one agent loop; overlapping bars ran at the same time.</p>
<div class="scroll">${timeline}</div>
<div class="two">
<div><h3 class="small-h">Agents</h3><table class="spec"><thead><tr><th>Agent</th><th class="num">Rounds</th><th>Status</th></tr></thead><tbody>${team}</tbody></table></div>
<div><h3 class="small-h">Checks</h3><table class="spec"><tbody>${checks}</tbody></table></div>
</div>
</div></section>

${meta.proof ? `<section id="proof" class="proof"><div class="wrap">
<p class="eyebrow-l">Proof of Close</p>
<h2>Don't trust the agents. Check them.</h2>
<p class="section-lede">Every close ships with a manifest: hashes of the source files, every decision the team made, and the resulting books, sealed under one root hash. Anyone can replay it through a fresh Verifier against the raw files, with no model and no API key.</p>
<div class="root"><span class="root-label">Root</span><code>${esc(meta.proof.root)}</code></div>
<ul class="checks">${meta.proof.checks.map((c) => `<li class="${c.ok ? "ok" : "bad"}"><span class="mark-ok">${c.ok ? "✓" : "✗"}</span><span class="c-name">${esc(c.name)}</span><span class="c-detail">${esc(c.detail)}</span></li>`).join("")}</ul>
<p class="cmd"><code>npm run verify</code> <span>${meta.proof.ok ? "Verified, no model used." : "Not verified."}</span></p>
</div></section>` : ""}
${meta.ev ? scoreSection(meta.ev, meta.mode) : ""}
<section id="memo" class="band"><div class="wrap narrow">
<h2>The controller's memo.</h2>
<div class="memo">${memo}</div>
</div></section>

<footer class="fine"><div class="wrap">
<p class="disclaimer">Synthetic data for a fictional store. No real customers, accounts or money. Nothing on this page is financial, tax or legal advice.</p>
<details class="sources" id="sources"><summary>Sources for every figure <span class="summary-note">${notes.size} footnotes</span></summary><ol class="notes">${footnotes}</ol></details>
<p class="foot-meta">${esc(meta.tokens)} · Generated by CloseDesk</p>
</div></footer>
</main>
<script>
// A footnote link opens the sources list (and the follow-up list) before jumping.
function openFor(hash) { var el = hash && document.getElementById(hash.slice(1)); if (!el) return; var d = el.closest("details"); if (d) d.open = true; el.scrollIntoView() }
document.addEventListener("click", function (e) { var a = e.target.closest && e.target.closest('a[href^="#fn-"], a[href^="#draft-"]'); if (a) { e.preventDefault(); history.replaceState(null, "", a.getAttribute("href")); openFor(a.getAttribute("href")) } })
openFor(location.hash)
</script>`

	const style = `
/* Layout: Apple-style product page. Full-width bands alternating white and grey, a 980px column, spec-sheet tables, footnoted figures. */
:root {
  --bg: #ffffff; --band: #f5f5f7; --fg: #1d1d1f; --muted: #6e6e73; --hair: #d2d2d7; --link: #0066cc;
  --ok: #1d7d35; --ok-bg: #e8f5eb; --warn: #9a4a00; --warn-bg: #fdf0e1; --bad: #c8102e; --bad-bg: #fdeaec;
  --bar: #1d1d1f; --nav: rgba(251,251,253,.8);
  --display: "Montserrat", "Helvetica Neue", Arial, sans-serif;
  --text: "Varela Round", "Montserrat", "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, "SF Mono", "JetBrains Mono", Menlo, monospace;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {
  --bg: #000000; --band: #161617; --fg: #f5f5f7; --muted: #a1a1a6; --hair: #424245; --link: #2997ff;
  --ok: #30d158; --ok-bg: #0f2a17; --warn: #ffb340; --warn-bg: #2e2110; --bad: #ff6961; --bad-bg: #331417;
  --bar: #f5f5f7; --nav: rgba(22,22,23,.8); color-scheme: dark } }
:root[data-theme="dark"] {
  --bg: #000000; --band: #161617; --fg: #f5f5f7; --muted: #a1a1a6; --hair: #424245; --link: #2997ff;
  --ok: #30d158; --ok-bg: #0f2a17; --warn: #ffb340; --warn-bg: #2e2110; --bad: #ff6961; --bad-bg: #331417;
  --bar: #f5f5f7; --nav: rgba(22,22,23,.8); color-scheme: dark }
* { box-sizing: border-box }
html { scroll-behavior: smooth; scroll-padding-top: 56px }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto } }
body { margin: 0; background: var(--bg); color: var(--fg); font: 17px/1.55 var(--text); letter-spacing: 0; -webkit-font-smoothing: antialiased }
/* Varela Round has a single weight: anything bold, numeric or label-like is set in Montserrat */
strong, b, th, summary, .p-title, .p-impact, .stat-label, .tag, .group-title, .fig, .num, .fn-val, .eyebrow, .disclaimer, .k, .tile-eyebrow, .acct, .nav-links a, .meta, .stat-note, .tile-note, .sub, .p-ref, .count, .summary-note { font-family: var(--display) }
.p-ref, .sub, .stat-note, .tile-note, .meta { font-weight: 500 }
.fig, .num, .stat-big, .tile-big, .fn-val { font-variant-numeric: tabular-nums }
a { color: var(--link); text-decoration: none } a:hover { text-decoration: underline }
a:focus-visible, summary:focus-visible { outline: 2px solid var(--link); outline-offset: 2px; border-radius: 4px }
code { font: 0.82em var(--mono); letter-spacing: 0 }
.wrap { max-width: 980px; margin: 0 auto; padding-left: max(22px, env(safe-area-inset-left, 0px)); padding-right: max(22px, env(safe-area-inset-right, 0px)) }
.narrow { max-width: 760px }
body::before { content: ""; position: fixed; inset: 0 0 auto; height: env(safe-area-inset-top, 0px); z-index: 10; background: var(--nav) }
.nav { position: sticky; top: env(safe-area-inset-top, 0px); z-index: 9; background: var(--nav); backdrop-filter: saturate(180%) blur(20px); -webkit-backdrop-filter: saturate(180%) blur(20px); border-bottom: 1px solid var(--hair) }
.nav-in { display: flex; align-items: center; justify-content: space-between; height: 48px; gap: 16px }
.brand { font: 600 19px var(--display); color: var(--fg); letter-spacing: -0.02em }
.brand { display: inline-flex; align-items: center; gap: 8px } .brand:hover { text-decoration: none }
.mark { width: 22px; height: 22px; display: block } .mark-bg { fill: var(--fg) } .mark-fg { fill: var(--bg) } .mark-fg-stroke { stroke: var(--bg) }
.nav-links { display: flex; gap: 22px; overflow-x: auto; scrollbar-width: none }
.nav-links a { color: var(--fg); opacity: .8; font-size: 12px; letter-spacing: -0.01em; white-space: nowrap }
.nav-links a:hover { opacity: 1; text-decoration: none }
section { padding-block: 88px }
.band { background: var(--band) }
.hero { padding-block: 104px 72px; text-align: center }
.eyebrow { margin: 0 0 14px; font-size: 17px; font-weight: 600; color: var(--muted); letter-spacing: -0.01em }
h1 { margin: 0 auto; max-width: 15ch; font: 700 clamp(38px, 6.6vw, 76px)/1.06 var(--display); letter-spacing: -0.03em; text-wrap: balance }
.lede { margin: 26px auto 0; max-width: 34em; font-size: clamp(19px, 2.2vw, 24px); line-height: 1.38; color: var(--muted); letter-spacing: -0.015em; text-wrap: balance }
.lede .fig { color: var(--fg); font-weight: 600 }
.meta { margin: 28px 0 0; font-size: 14px; color: var(--muted) }
h2 { margin: 0 0 14px; font: 700 clamp(30px, 4.4vw, 46px)/1.1 var(--display); letter-spacing: -0.025em; text-wrap: balance; max-width: 18ch }
.section-lede { margin: 0 0 44px; max-width: 38em; font-size: 19px; color: var(--muted); line-height: 1.42 }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 32px }
.stat { display: flex; flex-direction: column; gap: 6px }
.stat-big { font: 700 clamp(34px, 4.6vw, 52px)/1 var(--display); letter-spacing: -0.03em }
.stat-big .of { color: var(--muted); font-weight: 500 }
.stat-label { font-size: 17px; font-weight: 600 }
.stat-note { font-size: 14px; color: var(--muted) }
.fig { white-space: nowrap }
.fn { font-size: 0.6em; vertical-align: super; line-height: 0; margin-left: 1px; color: var(--muted); font-weight: 400 }
.fn:hover { color: var(--link); text-decoration: none }
.group { margin-top: 36px } .group:first-of-type { margin-top: 0 }
.group-title { display: flex; align-items: baseline; gap: 10px; margin: 0 0 4px; font: 600 21px var(--display); letter-spacing: -0.02em }
.count { font-size: 15px; color: var(--muted); font-weight: 500 }
.problems { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--hair) }
.problem { display: grid; grid-template-columns: minmax(0, 1fr) 150px 120px; gap: 20px; align-items: center; padding-block: 18px; border-bottom: 1px solid var(--hair) }
.p-title { font-weight: 600 }
.p-ref { margin-top: 2px; font-size: 14px; color: var(--muted) }
.p-impact { text-align: right; font-weight: 600 }
.p-state { text-align: right }
.tag { display: inline-block; padding: 3px 10px; border-radius: 980px; font-size: 12px; font-weight: 600; letter-spacing: -0.005em; white-space: nowrap }
.tag-ok { color: var(--ok); background: var(--ok-bg) } .tag-warn { color: var(--warn); background: var(--warn-bg) } .tag-bad { color: var(--bad); background: var(--bad-bg) }
.tag-muted { color: var(--muted); background: transparent; border: 1px solid var(--hair); font-weight: 500 }
.scroll { overflow-x: auto; -webkit-overflow-scrolling: touch }
table.spec { width: 100%; border-collapse: collapse; font-size: 15px }
.spec th { text-align: left; font-size: 12px; font-weight: 600; color: var(--muted); padding: 0 12px 10px 0; border-bottom: 1px solid var(--hair); white-space: nowrap }
.spec td { padding: 14px 12px 14px 0; border-bottom: 1px solid var(--hair); vertical-align: top }
.spec .num { text-align: right; white-space: nowrap }
.spec .sub { font-size: 13px; color: var(--muted); margin-top: 2px }
.journal tr.first td { border-top: 1px solid var(--hair) } .journal td { border-bottom: 0; padding-block: 6px } .journal tr.first td { padding-top: 14px }
.acct { font: 13px var(--mono); color: var(--muted); margin-right: 4px }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 20px; margin-bottom: 40px }
.tile { background: var(--band); border-radius: 18px; padding: 28px 28px 24px; display: flex; flex-direction: column; gap: 6px }
.tile-eyebrow { font-size: 14px; font-weight: 600; color: var(--muted) }
.tile-big { font: 600 40px/1.1 var(--display); letter-spacing: -0.03em; color: var(--ok) }
.tile-bad .tile-big { color: var(--bad) }
.tile-note { font-size: 14px; color: var(--muted) }
details { border-top: 1px solid var(--hair) } details:last-of-type { border-bottom: 1px solid var(--hair) }
summary { cursor: pointer; list-style: none; padding-block: 18px; font: 600 19px var(--display); letter-spacing: -0.02em; display: flex; justify-content: space-between; align-items: baseline; gap: 16px }
summary::-webkit-details-marker { display: none }
summary::after { content: "+"; font-weight: 400; color: var(--link); font-size: 24px; line-height: 1 }
details[open] summary::after { content: "−" }
.summary-note { margin-left: auto; font: 400 14px var(--text); color: var(--muted) }
details > .scroll { padding-bottom: 24px }
.mails { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr)); gap: 20px }
.mail { background: var(--bg); border-radius: 18px; padding: 24px 26px; min-width: 0; scroll-margin-top: 64px }
.mail header { display: grid; gap: 4px; padding-bottom: 14px; border-bottom: 1px solid var(--hair); font-size: 14px }
.mail-row { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 8px } .mail-row span:last-child { overflow-wrap: anywhere }
.k { color: var(--muted) }
.mail-body { font-size: 15px } .mail-body p { margin: 12px 0 0 }
.timeline { width: 100%; min-width: 640px; height: auto; display: block; margin-bottom: 48px }
.timeline .grid { stroke: var(--hair); stroke-width: 1 }
.timeline .axis { fill: var(--muted); font: 12px var(--text) }
.timeline .lane { fill: var(--fg); font: 13px var(--text) }
.timeline .bar { fill: var(--bar) }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 48px }
.small-h { margin: 0 0 12px; font: 600 21px var(--display); letter-spacing: -0.02em }
.memo { font-size: 17px; line-height: 1.55 }
.memo h3 { margin: 36px 0 8px; font: 600 24px var(--display); letter-spacing: -0.025em } .memo h3:first-child { margin-top: 0 }
.memo p { margin: 0 0 14px } .memo ol, .memo ul { margin: 0 0 14px; padding-left: 1.3em } .memo li { margin-bottom: 10px }
.muted { color: var(--muted) }
.redacted { color: var(--bad) }
.more { margin-top: 20px; border-bottom: 0 } .more > .mails { padding-bottom: 8px }
.sources { border-color: var(--hair) } .sources summary { font: 600 14px var(--text); letter-spacing: -0.01em; color: var(--fg) } .sources[open] .notes { padding-bottom: 12px }
.memo-head { display: flex; align-items: center; gap: 14px; margin-bottom: 10px } .memo-headline { margin: 0 !important; font: 700 28px/1.2 var(--display) !important; letter-spacing: -0.02em }
.memo-summary { font-size: 19px; color: var(--muted); margin: 0 0 28px !important }
.actions { list-style: none; padding: 0 !important; margin: 0 0 28px !important; border-top: 1px solid var(--hair) }
.action { padding: 16px 0; border-bottom: 1px solid var(--hair); margin: 0 !important }
.action p { margin: 6px 0 0 !important; font-size: 16px }
.a-top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px }
.a-id { font: 600 13px var(--mono); color: var(--muted) } .a-title { font: 600 17px var(--display) }
.memo-verified { font-size: 16px; color: var(--muted) } .memo-note { font: 500 13px var(--display); color: var(--muted) }
.proof { background: #000; color: #f5f5f7 } .proof .section-lede { color: #a1a1a6 } .proof h2 { color: #f5f5f7 }
.eyebrow-l { margin: 0 0 10px; font: 600 15px var(--display); color: #30d158; letter-spacing: 0.02em }
.root { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; padding: 18px 22px; border: 1px solid #424245; border-radius: 14px; margin-bottom: 28px; min-width: 0 }
.root-label { font: 600 13px var(--display); color: #a1a1a6 } .root code { font-size: 15px; color: #f5f5f7; overflow-wrap: anywhere; min-width: 0 }
.checks { list-style: none; padding: 0; margin: 0 0 28px; border-top: 1px solid #2c2c2e }
.checks li { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto; gap: 12px; padding: 14px 0; border-bottom: 1px solid #2c2c2e; align-items: baseline }
.mark-ok { color: #30d158; font-weight: 700 } .checks li.bad .mark-ok { color: #ff6961 }
.c-name { font: 600 16px var(--display) } .c-detail { font: 500 14px var(--display); color: #a1a1a6; text-align: right }
.cmd { display: flex; gap: 14px; align-items: center; margin: 0 } .cmd code { background: #1d1d1f; padding: 8px 14px; border-radius: 10px; color: #f5f5f7 } .cmd span { color: #30d158; font: 600 15px var(--display) }
@media (max-width: 760px) { .checks li { grid-template-columns: 24px minmax(0, 1fr) } .c-detail { grid-column: 2; text-align: left } }
.hero-cta { display: flex; gap: 14px; justify-content: center; flex-wrap: wrap; margin: 30px 0 0 }
.cta { font: 600 17px var(--display); background: var(--link); color: #fff; padding: 12px 24px; border-radius: 980px } .cta:hover { text-decoration: none; opacity: .9 }
.cta-2 { font: 600 17px var(--display); padding: 12px 8px } .cta-2::after { content: " ›" }
.fine { padding-block: 40px 64px; background: var(--band); border-top: 1px solid var(--hair); color: var(--muted); font-size: 12px; line-height: 1.5; letter-spacing: -0.01em }
.disclaimer { margin: 0 0 20px; font-weight: 600 }
.notes { margin: 0; padding-left: 2.2em; display: grid; gap: 6px }
.notes li { scroll-margin-top: 64px } .notes li:target { color: var(--fg) }
.fn-val { color: var(--fg); font-weight: 600 }
.fn-id { font-family: var(--mono); opacity: .7 }
.notes code { font-size: 11px }
.foot-meta { margin: 24px 0 0 }
@media (max-width: 760px) {
  section { padding-block: 64px } .hero { padding-block: 72px 56px }
  .stats { grid-template-columns: 1fr 1fr; gap: 28px 20px }
  .problem { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 16px }
  .p-state { grid-column: 1 / -1; text-align: left }
  .two { grid-template-columns: 1fr; gap: 36px }
  .nav-links { gap: 16px }
}`

	const head = `<title>Northwind Black Friday Close</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%231d1d1f'/%3E%3Ccircle cx='32' cy='32' r='17' fill='none' stroke='%23f5f5f7' stroke-width='4'/%3E%3Crect x='23' y='25.5' width='18' height='4' rx='2' fill='%23f5f5f7'/%3E%3Crect x='23' y='34.5' width='18' height='4' rx='2' fill='%23f5f5f7'/%3E%3C/svg%3E">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Varela+Round&display=swap">
<style>${style}</style>`
	return opts.standalone
		? `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n${head}\n</head>\n<body>${body}\n</body>\n</html>\n`
		: `${head}\n${body}\n`
}

/** Results against the generator's answer key (ground_truth.json), which no agent reads. */
function scoreSection(ev: Record<string, any>, mode: string) {
	const pct = (r: string) => {
		const [a, b] = String(r).split("/").map(Number)
		return b ? Math.round((100 * a) / b) : 0
	}
	const row = (label: string, value: string, good: boolean, note = "") => `<tr><td>${label}${note ? `<div class="sub">${note}</div>` : ""}</td><td class="num">${esc(value)}</td><td>${good ? '<span class="tag tag-ok">pass</span>' : '<span class="tag tag-warn">review</span>'}</td></tr>`
	const rows = [
		row("Planted problems found by agents", ev.exceptions_found_by_agents, pct(ev.exceptions_found_by_agents) >= 90, "before the code safety net"),
		row("Planted problems found in total", ev.exceptions_found_total, pct(ev.exceptions_found_total) >= 95),
		row("False alarms", String(ev.false_exceptions.length), ev.false_exceptions.length === 0),
		row("Payout lines tied to the right order", ev.line_links_correct, pct(ev.line_links_correct) >= 98),
		row("Payouts tied to the right deposits", ev.deposit_links_correct, pct(ev.deposit_links_correct) >= 90),
		row("Emails judged correctly", ev.claims_correct, pct(ev.claims_correct) === 100),
		row("Journal entries posted by the agent", ev.journal_entries_by_agent, pct(ev.journal_entries_by_agent) >= 90, "the rest by the safety net"),
		row("Books balanced, every cent explained", ev.books_balanced && ev.every_cent_explained ? "yes" : "no", ev.books_balanced && ev.every_cent_explained),
		row("Figures without a source", String(ev.unsourced_numbers_in_output.length), ev.unsourced_numbers_in_output.length === 0),
	].join("")
	return `<section id="score"><div class="wrap">
<h2>Scored against the answer key.</h2>
<p class="section-lede">The dataset is generated with planted problems and a sealed answer key that no agent reads. This run, by ${esc(mode === "live" ? "a live model" : "the offline stand-in")}, compared with it.</p>
<div class="scroll"><table class="spec"><tbody>${rows}</tbody></table></div>
</div></section>`
}
