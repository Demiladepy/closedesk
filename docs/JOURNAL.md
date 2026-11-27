# CloseDesk build journal

Mozaik Black Friday AI Hackathon · Agents in Finance track · 26–27 November 2026 · built online in about 36 hours.
Repo: https://github.com/Demiladepy/closedesk · Live: https://closedesk-brown.vercel.app · Demo: https://closedesk-brown.vercel.app/demo · Video: https://youtu.be/qkzr3qguKMA

## 1. How we chose the idea

We read the whole 214-page briefing pack before choosing, then scored five candidate ideas against the judging rubric (Useful 30, Multi-agent on Mozaik 30, Works from README 25, Care with financial data 15) and asked "what would make this break?" for each.

| Idea | Est. score | Why it lost |
|---|---|---|
| Live Black Friday fraud watch | ~75 | Obvious first pick, crowded; fraud scores on fake data look like a toy |
| Research analyst team (filings) | ~75 | Crowded (the hedge-fund article invites it); parsing filings is 80% of the work |
| Onboarding/compliance review | ~80 | Slow to make realistic documents |
| Personal budgeting | ~72 | Not naturally multi-agent; drifts into advice |
| **Back-office reconciliation of Black Friday payouts** | **~88** | Chosen: a real pain ("why don't payouts match sales?"), naturally parallel, and the only one where "no invented numbers" can be guaranteed by design |

The rule we built everything around: **agents decide which records belong together; code does the arithmetic.**

## 2. What we built, in the order we built it

1. **Seeded synthetic dataset** with planted problems and a sealed answer key (`ground_truth.json`) that no agent reads.
2. **Verifier** (code participant, no model) that re-checks every agent proposal against source rows to the cent. **Fact registry**: every number has an id, source rows and a derivation; agents cite `{{F-012}}`.
3. **Number Gate** and **Approval Gate** as Mozaik `InterceptionHandler`s (Miodrag's Loop Breakpoint pattern).
4. Team on one Mozaik 6 runtime: 3 Matchers + Disputes & Refunds + Inbox Checker in parallel; Chaser reacting to each confirmed problem; Bookkeeper; Controller; Reviewer; Coordinator; Auditor.
5. **Double-entry books** with posting rules and a **clearing proof** (processor clearing nets to zero ⇒ every cent explained).
6. Randomised generator (13–15 problems per seed, 14 kinds) and `npm run bench` over many datasets.
7. Apple-style report page with every figure footnoted to its source rows; Montserrat + Varela Round.
8. Vercel deploy that runs the team **live with Claude** on each production push (key stored as an encrypted Vercel env var), falling back to the offline sample.
9. **Proof of Close**: a sealed manifest (source hashes, every decision, the books, one root hash) and `npm run verify`, which replays every decision through a fresh Verifier with no model. In-browser "Verify it yourself" with a "change one cent" tamper demo.
10. Interactive demo (`/demo`): sign in → your weekend → watch the agents run (replay of the real run) → result → verify.
11. 89-second demo video: cut from a 4-minute recording, motion graphics, synthesized piano.

## 3. Bugs the system caught (our best story)

- **Endless Controller ↔ Reviewer loop**: found by driving the real Anthropic adapter against a local fake server (15,000+ calls before we stopped it). Fixed, plus a 400-call budget per run.
- **Live run left −$56.42 in clearing**: Claude posted a balanced but wrong entry. The clearing proof refused to close. Fix: a clearing control rejects any entry that moves clearing by the wrong amount.
- **Stale figures from a rejected match**: figures computed while checking a *rejected* deposit pairing were reused by the later correct pairing. Books still balanced; 27 tests passed. **Proof of Close caught it** by recomputing from scratch. Fixed with a regression test.
- **Memo looked like a script** (Markdown, emoji, restarting numbers): the Controller now submits structured fields via `submit_memo`, checked for typed figures and coverage.
- **Number Gate over-blocking** "payout 1129": bare digits that belong to real ids are now references.

## 4. Results

- 29 tests incl. tamper tests and a 25-seed property test; CI on every push.
- Offline benchmark, 10 seeds: 95% of planted problems found by agents alone, 99% with the safety net, 1 false alarm, 0 unsourced numbers.
- `npm run verify`: whole close re-checked in ~35 ms, no model.
- Live Claude run on Vercel produced the memo, drafts and books; the controls caught its mistakes.

## 5. References (what each changed)

**Brief:** Mozaik "Agents in Finance" track and rules: problem choice, ground rules hard-coded, submission format.

**Mozaik / JigJoy (Miodrag Vilotijević):** *Domain Distillation* (event-reactive agents, rules over state machines) · *Loop Breakpoint Design Pattern* (both gates) · *Multi-provider LLM Gateway* (wrapped Mozaik's runner) · *Reactive Agents & Agent Swarms* (swarm shape, observer) · *Agent Glossary* · *Preload or Tool Call?* memory benchmark (sealed answer key, measure don't claim) · Mozaik 6.0.0 README (built against the current API, not old blog code).

**Tweets in the pack:** @Mijuraaa / @DavidKPiano thread on dropping state machines · @dankimxyz on joining Airwallex ("getting the money there is one problem; making it usable is another") · @shannonscott on Airwallex Agentic Business Accounts (agents within rules and approvals) · @DhravyaShah on agent-first API naming (supermemory v5).

**Finance agents:** Nicolas Bustamante / Fintool, *Lessons from Building AI Agents for Financial Services* (adversarial grounding → our fake email; evals not optional) · Hebbia (source-linked outputs, audit trails) · Kevin Simback, *Agentic Hedge Fund* (role separation, single writer of shared state) · [x]cube LABS (explainability, human in the loop) · Airwallex Economy + Highbeam case study (the customer: small cross-border businesses) · *The Agentic Banking Era* (observe → decide → act within rules → reconcile) · Aman Saxena, Black Friday architecture (the setting) · Coinbase Institute, M2M payments (kept money movement out of scope).

**Demo and design:** apple.com product pages (visual language, footnoted claims) · Uber's site (demo flow layout) · Maaz (@Maaztwts), *How to make product demos people can actually follow* (one task, hook, show the result, specific CTA) · previous JigJoy winners (BringUp, Intersection, Quorum, Archilles, The Ground Truth): one-line promises, two of five about checking claims.

## 6. If we keep building

Real processor and bank connectors (Stripe/Airwallex sandbox) · Mozaik Network so a human controller and agents on different machines share the close · Proof of Close as an open format other agent teams can emit · a hosted "verify any close" page · more Verifier rules (partial captures, multi-currency refunds) · a scheduled nightly close instead of a weekend one.
