/**
 * The interactive demo (out/demo.html, docs/demo.html, /demo on the live site).
 *
 * A four-step flow: sign in → this weekend's data → run the close → result. Step 3 replays
 * the real event log recorded during the run (s.replay): agents light up as they work in
 * parallel, counters climb, and a feed shows verdicts, rejections, problems, journal entries
 * and drafted emails in the order they happened. Nothing is simulated beyond the playback speed.
 * Layout follows a ride-hailing product site: left-aligned headings, one black primary button
 * per step, card grids.
 */
import { type CloseState } from "./state.js"
import { closeProof } from "./books.js"

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const TITLES: Record<string, string> = {
	missing_from_payout: "Paid order missing from every payout",
	amount_mismatch: "Captured less than the order total",
	duplicate_refund: "Refund debited twice",
	refund_not_processed: "Refund never reached the customer",
	fee_overcharge: "Fee above the contract rate",
	unknown_line: "Payout line for an unknown order",
	deposit_missing: "Payout never reached the bank",
	bank_fee_short: "Deposit short of the payout",
	fx_spread: "Conversion below the reference rate",
	lost_dispute_unbooked: "Lost chargeback still booked as a sale",
	dispute_open: "Chargeback open, funds held",
	false_claim: "Email claim contradicted by the ledger",
}

export function renderDemo(s: CloseState, meta: { model: string; mode: string; proof?: { root: string; ok: boolean; checks?: { name: string; ok: boolean; detail: string }[] } }) {
	const L = s.ledger
	const proof = closeProof(s)
	const agents = [...new Set(s.spans.map((x) => x.agent))]
	const sources = [
		["Orders", L.orders.length, "orders.csv", "Every sale over the weekend"],
		["Processor payouts", L.payouts.length, "payouts.csv", "Paystream USD and EUR, WalletPay GBP"],
		["Payout lines", L.lines.length, "payout_lines.csv", "Charges, refunds, chargebacks, fees"],
		["Bank deposits", L.deposits.length, "bank_deposits.csv", "Two operating accounts"],
		["Refunds", L.refunds.length, "refunds.csv", "Issued by the store"],
		["Chargebacks", L.disputes.length, "disputes.csv", "Lost and open"],
		["Emails", L.inbox.length, "inbox.json", "Claims to check, not facts"],
		["Fee contracts", L.contracts.length, "fee_contracts.csv", "What each processor may charge"],
	] as const
	const data = {
		replay: s.replay,
		agents,
		titles: TITLES,
		totals: { lines: L.lines.length, payouts: L.payouts.length },
		result: {
			closed: proof.fullyExplained,
			problems: s.acceptedExceptions().length,
			entries: s.journal.filter((j) => j.status === "accepted").length,
			drafts: s.drafts.filter((d) => d.status === "accepted").length,
			linked: s.lineLinks.size,
			root: meta.proof?.root ?? "",
			verified: meta.proof?.ok ?? false,
			model: meta.mode === "live" ? meta.model : "offline stand-in model",
		},
		replayChecks: (meta.proof?.checks ?? []).filter((c) => c.name.startsWith("Every") || c.name.startsWith("Recomputed")),
	}
	const json = JSON.stringify(data).replace(/</g, "\\u003c")

	return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>CloseDesk Demo</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23000'/%3E%3Ccircle cx='32' cy='32' r='17' fill='none' stroke='%23fff' stroke-width='4'/%3E%3Crect x='23' y='25.5' width='18' height='4' rx='2' fill='%23fff'/%3E%3Crect x='23' y='34.5' width='18' height='4' rx='2' fill='%23fff'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;600;700&family=Varela+Round&display=swap">
<style>
/* Layout: product-site flow. Left-aligned headings, one black primary action per step, card grids, a live console for the run. */
:root { --bg: #ffffff; --soft: #f3f3f3; --fg: #000000; --muted: #5e5e5e; --hair: #e2e2e2; --btn: #000000; --btn-fg: #ffffff; --ok: #05944f; --ok-bg: #e6f4ec; --bad: #d4351c; --bad-bg: #fbe9e6; --warn: #b25f00; --warn-bg: #fdf1e2; --live: #276ef1;
  --display: "Montserrat", "Helvetica Neue", Arial, sans-serif; --text: "Varela Round", "Montserrat", Arial, sans-serif; --mono: ui-monospace, "SF Mono", Menlo, monospace }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #000; --soft: #141414; --fg: #fff; --muted: #a6a6a6; --hair: #2a2a2a; --btn: #fff; --btn-fg: #000; --ok: #3ccf7f; --ok-bg: #0d2a1b; --bad: #ff7a66; --bad-bg: #2e1410; --warn: #ffb44d; --warn-bg: #2b1d0a; --live: #5c94ff; color-scheme: dark } }
:root[data-theme="dark"] { --bg: #000; --soft: #141414; --fg: #fff; --muted: #a6a6a6; --hair: #2a2a2a; --btn: #fff; --btn-fg: #000; --ok: #3ccf7f; --ok-bg: #0d2a1b; --bad: #ff7a66; --bad-bg: #2e1410; --warn: #ffb44d; --warn-bg: #2b1d0a; --live: #5c94ff; color-scheme: dark }
* { box-sizing: border-box }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.55 var(--text) }
a { color: inherit }
.top { position: sticky; top: 0; z-index: 5; background: var(--fg); color: var(--bg) }
.top-in { max-width: 1180px; margin: 0 auto; height: 64px; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-left: max(24px, env(safe-area-inset-left, 0px)); padding-right: max(24px, env(safe-area-inset-right, 0px)) }
.brand { display: flex; align-items: center; gap: 10px; font: 700 20px var(--display); text-decoration: none; color: var(--bg) }
.brand svg { width: 26px; height: 26px }
.top a.link { font: 600 14px var(--display); color: var(--bg); text-decoration: none; opacity: .85 }
.wrap { max-width: 1180px; margin: 0 auto; padding-left: max(24px, env(safe-area-inset-left, 0px)); padding-right: max(24px, env(safe-area-inset-right, 0px)) }
.steps { display: flex; gap: 8px; padding-block: 28px 8px; flex-wrap: wrap }
.step { font: 600 13px var(--display); padding: 8px 14px; border-radius: 999px; background: var(--soft); color: var(--muted) }
.step.on { background: var(--fg); color: var(--bg) } .step.done { color: var(--fg) }
section.view { padding-block: 32px 80px }
h1 { font: 700 clamp(34px, 5vw, 56px)/1.08 var(--display); letter-spacing: -0.02em; margin: 0 0 16px; max-width: 18ch; text-wrap: balance }
.lede { font-size: 19px; color: var(--muted); max-width: 40em; margin: 0 0 32px }
.btn { display: inline-flex; align-items: center; gap: 10px; font: 600 16px var(--display); background: var(--btn); color: var(--btn-fg); border: 0; border-radius: 10px; padding: 14px 22px; cursor: pointer; text-decoration: none }
.btn:hover { opacity: .88 } .btn:focus-visible, .ghost:focus-visible, .chip:focus-visible { outline: 3px solid var(--live); outline-offset: 2px }
.ghost { font: 600 15px var(--display); background: var(--soft); color: var(--fg); border: 0; border-radius: 10px; padding: 12px 18px; cursor: pointer; text-decoration: none; display: inline-flex }
.split { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, .9fr); gap: 56px; align-items: start }
.card { background: var(--soft); border-radius: 16px; padding: 28px }
.field { display: grid; gap: 6px; margin-bottom: 16px } .field label { font: 600 13px var(--display); color: var(--muted) }
.field input { font: 16px var(--text); padding: 14px 16px; border-radius: 10px; border: 1px solid var(--hair); background: var(--bg); color: var(--fg); width: 100% }
.note { font-size: 13px; color: var(--muted); margin-top: 14px }
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-bottom: 32px }
.src { background: var(--soft); border-radius: 14px; padding: 20px; display: grid; gap: 4px; min-width: 0 }
.src b { font: 700 32px var(--display); font-variant-numeric: tabular-nums } .src span { font: 600 15px var(--display) } .src small { color: var(--muted); font-size: 13px } .src code { font: 12px var(--mono); color: var(--muted); overflow-wrap: anywhere }
.run { display: grid; grid-template-columns: minmax(0, 340px) minmax(0, 1fr); gap: 24px; align-items: start }
.counters { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 20px }
.counter { background: var(--soft); border-radius: 14px; padding: 16px 18px } .counter b { display: block; font: 700 30px var(--display); font-variant-numeric: tabular-nums } .counter span { font: 600 13px var(--display); color: var(--muted) }
.bar { height: 6px; background: var(--soft); border-radius: 99px; overflow: hidden; margin-bottom: 20px } .bar i { display: block; height: 100%; width: 0; background: var(--live); transition: width .2s linear }
.lanes { background: var(--soft); border-radius: 16px; padding: 14px }
.lane { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 10px; border-radius: 10px; font: 600 14px var(--display) }
.lane .st { font: 600 12px var(--display); color: var(--muted) } .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--hair); flex: none }
.lane.working { background: var(--bg) } .lane.working .dot { background: var(--live); box-shadow: 0 0 0 4px color-mix(in srgb, var(--live) 25%, transparent) } .lane.working .st { color: var(--live) }
.lane.done .dot { background: var(--ok) } .lane.done .st { color: var(--ok) }
.lane-l { display: flex; align-items: center; gap: 10px; min-width: 0 } .lane-l span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.feed { list-style: none; margin: 0; padding: 0; background: var(--bg); border: 1px solid var(--hair); border-radius: 16px; height: 520px; overflow-y: auto }
.feed li { display: grid; grid-template-columns: 54px minmax(0, 1fr); gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--hair); font-size: 14px; animation: in .25s ease-out }
@keyframes in { from { opacity: 0; transform: translateY(-4px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .feed li { animation: none } .bar i { transition: none } }
.feed time { font: 12px var(--mono); color: var(--muted); padding-top: 2px } .who { font: 600 13px var(--display); color: var(--muted); display: block }
.feed .problem { background: var(--warn-bg) } .feed .reject { background: var(--bad-bg) } .feed .phase { background: var(--soft); font: 600 14px var(--display) }
.pill { display: inline-block; font: 600 11px var(--display); padding: 2px 8px; border-radius: 99px; margin-right: 6px; vertical-align: 1px }
.p-ok { background: var(--ok-bg); color: var(--ok) } .p-bad { background: var(--bad-bg); color: var(--bad) } .p-warn { background: var(--warn-bg); color: var(--warn) } .p-live { background: var(--soft); color: var(--live) }
.controls { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 20px }
.chip { font: 600 13px var(--display); background: var(--soft); color: var(--fg); border: 0; border-radius: 99px; padding: 8px 14px; cursor: pointer } .chip[aria-pressed="true"] { background: var(--fg); color: var(--bg) }
.verdict { font: 700 clamp(34px, 5vw, 56px)/1.08 var(--display) } .verdict.ok { color: var(--ok) } .verdict.bad { color: var(--warn) }
.actions-row { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 28px }
.root { font: 13px var(--mono); color: var(--muted); overflow-wrap: anywhere; margin-top: 18px }
.v-score { display: flex; align-items: baseline; gap: 16px; margin: 8px 0 20px } .v-score b { font: 700 64px/1 var(--display); font-variant-numeric: tabular-nums } .v-score span { font: 600 18px var(--display); color: var(--muted) }
.v-score.ok b, .v-score.ok span { color: var(--ok) } .v-score.bad b, .v-score.bad span { color: var(--bad) }
.vlist { list-style: none; margin: 0 0 16px; padding: 0; border-top: 1px solid var(--hair) }
.vlist li { display: grid; grid-template-columns: 34px minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 14px 4px; border-bottom: 1px solid var(--hair); font: 600 15px var(--display) }
.vlist .ic { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; background: var(--soft); color: var(--muted); font-size: 14px }
.vlist li.run .ic { background: var(--live); color: #fff } .vlist li.ok .ic { background: var(--ok); color: #fff } .vlist li.bad { background: var(--bad-bg) } .vlist li.bad .ic { background: var(--bad); color: #fff }
.vlist .d { font: 500 13px var(--display); color: var(--muted); text-align: right; overflow-wrap: anywhere }
@media (max-width: 900px) { .split, .run { grid-template-columns: 1fr } .grid, .counters { grid-template-columns: repeat(2, minmax(0, 1fr)) } .feed { height: 420px } }
</style>
</head>
<body>
<header class="top"><div class="top-in"><a class="brand" href="#signin"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="currentColor" opacity=".0"/><circle cx="32" cy="32" r="17" fill="none" stroke="currentColor" stroke-width="5"/><rect x="23" y="25.5" width="18" height="4" rx="2" fill="currentColor"/><rect x="23" y="34.5" width="18" height="4" rx="2" fill="currentColor"/></svg>CloseDesk</a><a class="link" href="./">Full report →</a></div></header>
<div class="wrap"><nav class="steps" aria-label="Demo steps"><span class="step" data-s="signin">1 · Sign in</span><span class="step" data-s="sources">2 · Your weekend</span><span class="step" data-s="run">3 · Run the close</span><span class="step" data-s="result">4 · Result</span><span class="step" data-s="verify">5 · Verify it yourself</span></nav></div>
<main class="wrap">
<section class="view" id="v-signin">
<div class="split"><div>
<h1>Close Black Friday before Monday's coffee.</h1>
<p class="lede">CloseDesk is a team of AI agents on Mozaik. It matches every processor payout to orders and the bank, finds what went wrong, books it, proves every cent is explained and drafts the follow-ups. This demo replays a real run.</p>
</div>
<form class="card" id="signin-form">
<div class="field"><label for="ws">Workspace</label><input id="ws" value="Northwind Goods (fictional)" readonly></div>
<div class="field"><label for="em">Email</label><input id="em" value="finance@northwind.example" readonly></div>
<button class="btn" type="submit">Continue</button>
<p class="note">Demo workspace with synthetic data. No account, no real money.</p>
</form></div>
</section>

<section class="view" id="v-sources" hidden>
<h1>Your Black Friday weekend.</h1>
<p class="lede">27–30 November 2026. Three payment streams in three currencies, two bank accounts, and an inbox. These are the only sources the agents may use; every figure they report points back to a row here.</p>
<div class="grid">${sources.map(([n, c, f, d]) => `<div class="src"><b>${c}</b><span>${esc(n)}</span><small>${esc(d)}</small><code>${esc(f)}</code></div>`).join("")}</div>
<button class="btn" id="go-run">Run the close →</button>
</section>

<section class="view" id="v-run" hidden>
<h1 id="run-title">The team is working.</h1>
<p class="lede">Ten participants on one Mozaik runtime. Five agents start together; the Chaser picks up each problem the moment the Verifier confirms it. Replay of the recorded run with ${esc(data.result.model)}.</p>
<div class="controls"><span class="note" style="margin:0">Speed</span><button class="chip" data-speed="1" aria-pressed="false">Real time</button><button class="chip" data-speed="4" aria-pressed="true">4×</button><button class="chip" data-speed="16" aria-pressed="false">16×</button><button class="ghost" id="skip">Skip to result</button></div>
<div class="bar" aria-hidden="true"><i id="progress"></i></div>
<div class="counters"><div class="counter"><b id="c-lines">0</b><span>payout lines confirmed</span></div><div class="counter"><b id="c-problems">0</b><span>problems found</span></div><div class="counter"><b id="c-entries">0</b><span>journal entries</span></div><div class="counter"><b id="c-drafts">0</b><span>emails drafted</span></div></div>
<div class="run"><div class="lanes" id="lanes"></div><ol class="feed" id="feed" aria-live="polite"></ol></div>
</section>

<section class="view" id="v-result" hidden>
<p class="note" style="margin:0 0 10px">Result</p>
<div class="verdict ${data.result.closed ? "ok" : "bad"}">${data.result.closed ? "Every cent is explained." : "The weekend is not closed yet."}</div>
<p class="lede" style="margin-top:16px">${data.result.problems} problems found and confirmed against the source rows, ${data.result.linked} payout lines tied to orders, ${data.result.entries} journal entries posted, ${data.result.drafts} follow-up emails drafted for a person to send.</p>
<div class="grid">
<div class="src"><b>${data.result.problems}</b><span>Problems</span><small>each with its amount and who must act</small></div>
<div class="src"><b>${data.result.entries}</b><span>Journal entries</span><small>balanced in every currency</small></div>
<div class="src"><b>${data.result.drafts}</b><span>Emails drafted</span><small>to processors, the bank, customers</small></div>
<div class="src"><b>${data.result.verified ? "✓" : "✗"}</b><span>Proof of Close</span><small>re-checked with no model</small></div>
</div>
<div class="actions-row"><a class="btn" href="./">Open the full report →</a><a class="btn" href="#verify" style="background:var(--ok);color:#fff">Verify it yourself →</a><button class="ghost" id="again">Replay again</button></div>
${data.result.root ? `<p class="root">Proof root ${esc(data.result.root)}</p>` : ""}
</section>
<section class="view" id="v-verify" hidden>
<h1>Don't trust the agents. Check them.</h1>
<p class="lede">Every close ships with a sealed manifest: fingerprints of the source files and every decision the team made, under one root hash. Your browser re-checks it now. Then change a single cent and watch it get caught.</p>
<div class="actions-row" style="margin:0 0 24px"><button class="btn" id="vf-go">Verify the close</button><button class="ghost" id="vf-tamper">Change one cent, then verify</button></div>
<div class="bar" aria-hidden="true" style="height:10px"><i id="v-progress"></i></div>
<div class="v-score"><b id="v-pct">0%</b><span id="v-status">Press Verify the close.</span></div>
<ol class="vlist" id="v-list"></ol>
<p class="note">Fingerprints and the root hash are recomputed in your browser with SHA-256. The replay of every decision through a fresh Verifier runs with <code>npm run verify</code>; its result from this run is shown in the last rows.</p>
</section>
</main>
<script>
const D = ${json};
const order = ["signin", "sources", "run", "result", "verify"];
function show(name) {
  if (!order.includes(name)) name = "signin";
  for (const v of order) document.getElementById("v-" + v).hidden = v !== name;
  document.querySelectorAll(".step").forEach((el) => { const i = order.indexOf(el.dataset.s), j = order.indexOf(name); el.classList.toggle("on", i === j); el.classList.toggle("done", i < j) });
  if (name === "run") start();
  window.scrollTo(0, 0);
}
function go(name) { if (location.hash !== "#" + name) location.hash = name; else show(name) }
window.addEventListener("hashchange", () => show(location.hash.slice(1)));
document.getElementById("signin-form").addEventListener("submit", (e) => { e.preventDefault(); go("sources") });
document.getElementById("go-run").addEventListener("click", () => go("run"));
document.getElementById("skip").addEventListener("click", () => { finish(); go("result") });
document.getElementById("again").addEventListener("click", () => { reset(); go("run") });

const lanes = document.getElementById("lanes"), feed = document.getElementById("feed");
const laneEl = {};
let speed = 4, timer = null, i = 0, clock = 0, last = 0, counts = { lines: 0, problems: 0, entries: 0, drafts: 0 };
const end = Math.max(1, ...D.replay.map((r) => r.t));
document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { speed = +b.dataset.speed; document.querySelectorAll(".chip").forEach((x) => x.setAttribute("aria-pressed", String(x === b))) }));
function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]) }
function reset() {
  clearInterval(timer); timer = null; i = 0; clock = 0; counts = { lines: 0, problems: 0, entries: 0, drafts: 0 };
  feed.innerHTML = ""; lanes.innerHTML = "";
  for (const a of D.agents) { const el = document.createElement("div"); el.className = "lane"; el.innerHTML = '<span class="lane-l"><i class="dot"></i><span>' + esc(a) + '</span></span><span class="st">waiting</span>'; lanes.appendChild(el); laneEl[a] = el }
  paint(); document.getElementById("run-title").textContent = "The team is working.";
}
function setLane(a, cls, txt) { const el = laneEl[a]; if (!el) return; el.className = "lane " + cls; el.querySelector(".st").textContent = txt }
function line(r, cls, html) {
  const li = document.createElement("li"); if (cls) li.className = cls;
  li.innerHTML = "<time>" + (r.t / 1000).toFixed(1) + "s</time><div><span class=\\"who\\">" + esc(r.agent) + "</span>" + html + "</div>";
  feed.prepend(li); while (feed.children.length > 120) feed.lastChild.remove();
}
function apply(r) {
  switch (r.type) {
    case "start": setLane(r.agent, "working", "working"); break;
    case "done": setLane(r.agent, "done", "done"); break;
    case "tool": setLane(r.agent, "working", r.text.replace(/_/g, " ")); break;
    case "verdict": { const n = +r.text.split(" ")[0]; counts.lines += n; line(r, "", '<span class="pill p-ok">Verifier</span>' + esc(r.text)); break }
    case "reject": line(r, "reject", '<span class="pill p-bad">Rejected</span>' + esc(r.text.slice(0, 220))); break;
    case "problem": { const [id, kind, ref, amt, by] = r.text.split("|"); counts.problems++; line(r, "problem", '<span class="pill p-warn">' + esc(id) + "</span><b>" + esc(D.titles[kind] || kind) + "</b> on " + esc(ref) + (amt ? " · " + esc(amt) : "") + '<span class="who">' + (by.includes("safety net") ? "raised by the safety net" : "found by " + esc(by)) + "</span>"); break }
    case "entry": counts.entries++; if (counts.entries % 4 === 1) line(r, "", '<span class="pill p-ok">Posted</span>journal entry ' + esc(r.text)); break;
    case "draft": counts.drafts++; line(r, "", '<span class="pill p-live">Draft</span>email ' + esc(r.text.replace("→", " to "))); break;
    case "claim": line(r, "", '<span class="pill p-ok">Checked</span>' + esc(r.text.replace(":", " is "))); break;
    case "deposit": line(r, "", '<span class="pill p-ok">Bank</span>' + esc(r.text.replace("→", " paid by "))); break;
    case "gate": line(r, "reject", '<span class="pill p-bad">Gate</span>' + esc(r.text.slice(0, 200))); break;
    case "rework": line(r, "", '<span class="pill p-warn">Sent back</span>' + esc(r.text) + " has open items"); break;
    case "phase": line(r, "phase", esc(r.text)); document.getElementById("run-title").textContent = r.text; break;
  }
}
function paint() {
  document.getElementById("c-lines").textContent = Math.min(counts.lines, D.totals.lines);
  document.getElementById("c-problems").textContent = counts.problems;
  document.getElementById("c-entries").textContent = counts.entries;
  document.getElementById("c-drafts").textContent = counts.drafts;
  document.getElementById("progress").style.width = Math.min(100, (100 * clock) / end) + "%";
}
function tick() {
  const now = performance.now(); clock += (now - last) * speed; last = now;
  while (i < D.replay.length && D.replay[i].t <= clock) apply(D.replay[i++]);
  paint();
  if (i >= D.replay.length) { clearInterval(timer); timer = null; setTimeout(() => go("result"), 1400) }
}
function start() { if (timer || i >= D.replay.length) return; if (i === 0) reset(); last = performance.now(); timer = setInterval(tick, 50) }
function finish() { clearInterval(timer); timer = null; while (i < D.replay.length) apply(D.replay[i++]); clock = end; paint() }
reset();

// ---------- Proof of Close, re-checked in the browser ----------
const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]" : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}" : JSON.stringify(v);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (data) => hex(await crypto.subtle.digest("SHA-256", typeof data === "string" ? new TextEncoder().encode(data) : data));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let busy = false;
async function verifyClose(tamper) {
  if (busy) return; busy = true;
  const list = document.getElementById("v-list"), pct = document.getElementById("v-pct"), st = document.getElementById("v-status"), box = pct.parentElement, bar = document.getElementById("v-progress");
  list.innerHTML = ""; box.className = "v-score"; let caught = null;
  const rows = [];
  const row = (name) => { const li = document.createElement("li"); li.innerHTML = '<span class="ic">•</span><span>' + esc(name) + '</span><span class="d"></span>'; list.appendChild(li); rows.push(li); return li };
  const set = (li, cls, icon, detail) => { li.className = cls; li.querySelector(".ic").textContent = icon; li.querySelector(".d").textContent = detail || "" };
  try {
    const m = await (await fetch("./close-manifest.json", { cache: "no-store" })).json();
    const total = 1 + m.sources.length + D.replayChecks.length; let done = 0;
    const step = () => { done++; const p = Math.round((100 * done) / total); pct.textContent = p + "%"; bar.style.width = p + "%" };
    st.textContent = tamper ? "One cent has been changed in a bank deposit. Checking…" : "Checking…";
    for (const f of m.sources) {
      const li = row("Fingerprint of " + f.file); set(li, "run", "…"); await sleep(220);
      let buf = await (await fetch("./data/" + f.file, { cache: "no-store" })).arrayBuffer();
      if (tamper && f.file === "bank_deposits.csv") {
        const t = new TextDecoder().decode(buf).split("\\n"); const cells = t[1].split(","); cells[3] = String(Number(cells[3]) + 1); t[1] = cells.join(",");
        buf = new TextEncoder().encode(t.join("\\n")).buffer;
      }
      const h = await sha(buf);
      if (h === f.sha256) set(li, "ok", "✓", "matches"); else { set(li, "bad", "✗", "changed since the close"); caught = caught || f.file }
      step();
    }
    const { root, ...body } = m; const li = row("Root hash over sources, decisions and books"); set(li, "run", "…"); await sleep(300);
    const r = await sha(canon(body)); if (r === root) set(li, "ok", "✓", root.slice(0, 12) + "…"); else { set(li, "bad", "✗", "does not match"); caught = caught || "the manifest" }
    step();
    for (const c of D.replayChecks) { const li = row(c.name); set(li, "run", "…"); await sleep(260); set(li, c.ok ? "ok" : "bad", c.ok ? "✓" : "✗", c.detail); if (!c.ok) caught = caught || c.name; step() }
    if (caught) { box.className = "v-score bad"; st.textContent = "Caught. " + (tamper ? "One cent changed in bank_deposits.csv no longer matches the close." : "Something changed since the close: " + caught) }
    else { box.className = "v-score ok"; st.textContent = "Verified. Every source and every decision checks out." }
  } catch (e) {
    st.textContent = "Open this page from the live site to verify (the browser needs to fetch the manifest and data files).";
  }
  busy = false;
}
document.getElementById("vf-go").addEventListener("click", () => verifyClose(false));
document.getElementById("vf-tamper").addEventListener("click", () => verifyClose(true));

show(location.hash.slice(1) || "signin");
</script>
</body>
</html>
`
}
