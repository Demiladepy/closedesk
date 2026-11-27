<img src="docs/logo.svg" width="56" height="56" alt="CloseDesk logo">

# CloseDesk

**A team of AI agents on [Mozaik](https://github.com/jigjoy-ai/mozaik) that closes an online store's books after Black Friday. It reconciles every payout, posts a double-entry ledger, proves every cent is explained, and drafts the follow-ups. Every number points to the row it came from.**

![The close report: every figure footnoted to its source rows](docs/references/report-screenshot.png)

<sub>The report each run produces (`out/close-report.html`). Live sample: see [Deploy](#deploy). Every superscript is a footnote to the fact and source rows behind that figure.</sub>

[![ci](https://github.com/Demiladepy/closedesk/actions/workflows/ci.yml/badge.svg)](https://github.com/Demiladepy/closedesk/actions/workflows/ci.yml)

**Watch:** [90-second demo video](https://youtu.be/qkzr3qguKMA) · **Try it:** [live report](https://closedesk-brown.vercel.app) · [interactive demo](https://closedesk-brown.vercel.app/demo) (sign in → your weekend → watch the agents run → result) · [proof manifest](https://closedesk-brown.vercel.app/close-manifest.json)

### For judges: 60 seconds

```bash
npm install
npm start -- --offline     # whole team, no key, ~8 s → open out/close-report.html
npm start                  # same with Claude (ANTHROPIC_API_KEY in .env)
```

| Criterion | Where to look |
|---|---|
| **Useful** (30) | A small cross-border store's Black Friday payouts don't match sales. CloseDesk finds why (14 kinds of problem), books it in a double-entry ledger, **proves every cent is explained** (processor clearing nets to zero), and drafts the follow-up to the processor, bank or customer. |
| **Multi-agent on Mozaik** (30) | 8 agents + 2 code participants on one runtime, all event-driven. Five work **in parallel** from one kickoff; the Chaser reacts to each problem the moment it is confirmed; shared typed `CloseState`; **checks between them**: Verifier on every proposal, Number Gate and Approval Gate (interception), a Reviewer agent that sends the memo back. See the timeline on the report page and [`docs/patterns.md`](docs/patterns.md). |
| **It works** (25) | Offline mode needs no key; `npm test` (27 tests, incl. tamper tests and a 25-seed property test), `npm run verify` re-checks any close with no model; CI runs tests, an offline close and a 5-seed benchmark on every push. |
| **Care with financial data** (15) | Agents cannot type numbers. Every figure is a fact with source rows; the page footnotes each one. A planted fake "processor support" email is caught. Synthetic data only; not-advice disclaimer on every output. |

**What the agents decide vs what code checks.** Agents do the judgement: reading messy references (`#NW10023`, `Order NW-10023 (gift)`), choosing among ambiguous deposits, deciding which problem applies, assembling journal entries, choosing whom to chase and writing to them, judging the memo. Code does the arithmetic and refuses anything it cannot prove.

Black Friday weekend leaves a small store with hundreds of card charges, refunds and chargebacks across several payment processors and currencies. Then the payouts arrive, net of fees, sometimes split across two deposits, sometimes short a bank fee, sometimes converted at a poor rate, and sometimes not at all, and **they don't add up to sales**. Closing the weekend means:
- matching every payout line to an order and every payout to a deposit,
- explaining every gap,
- booking it all, and
- chasing the processor, the bank and the customer for what's wrong.

CloseDesk does that with eight agents and two code participants on one Mozaik runtime. **Agents decide which records belong together and how to book them; code does all the arithmetic.** Every proposal is re-checked by a code-only Verifier, so no agent can put a number into the books, the memo or an email that didn't come from a source row.

> Synthetic data for a fictional store ("Northwind Goods"). No real customers, accounts or money. Nothing is sent to anyone. Not financial, tax or legal advice.

## Run it

```bash
npm install
npm start -- --offline      # no API key: a rule-based stand-in drives the same pipeline (~8 s)
```

With a model:

```bash
cp .env.example .env        # add ANTHROPIC_API_KEY (or OPENAI_API_KEY / GEMINI_API_KEY)
npm start                   # default model: claude-sonnet-4-6
npm start -- --model gpt-5.4-mini
npm start -- --approve      # you answer the approval gate (y/N) in the terminal
```

Open **`out/close-report.html`** in a browser: the close as a single page, with every figure footnoted to its source rows (a Markdown version sits beside it). To see one without running anything, open [`docs/index.html`](docs/index.html) or read [`docs/sample-close-report-offline.md`](docs/sample-close-report-offline.md). Other outputs:
- `out/eval.json`: score against the answer key
- `out/facts.json`: every figure with its source rows
- `out/audit.jsonl`: every event on the bus
- `out/exceptions.json`

```bash
npm test                                # 27 tests: Verifier, books, Proof of Close tamper tests, 25-seed property test
npm run verify                          # re-check the last close from its manifest: no model, no key
npm run bench -- --offline              # whole team on 10 freshly generated datasets
npm run bench -- --seeds 5 --model claude-sonnet-4-6
npm run data                            # regenerate data/ (seeded, deterministic)
```

Requires Node 20+. Flags: `--model`, `--concurrency 3` (parallel model calls), `--rounds 3` (rework rounds per agent), `--review-rounds 2`, `--limit 100` (auto-approval limit, major units), `--approve` / `--approve-all`, `--data <dir>`, `--out <dir>`, `--max-calls 400` (hard budget on model calls per run), `--quiet`.

## What it has to find

The generator (`src/data/generate.ts`) builds a Black Friday → Cyber Monday 2026 weekend for three processor streams: Paystream USD, Paystream EUR (settling into a USD account) and WalletPay GBP. That's about 110–130 orders, 12 payouts, ~125 payout lines and ~15 bank deposits. The matching is deliberately non-trivial:
- messy references (`nw10023`, `#NW10023`, `Order NW-10023 (gift)`),
- a split deposit,
- deposit memos that fit two payouts at once,
- unrelated deposits.

**Each seed plants 13–15 problems in different places**, with answers in `ground_truth.json`, which no agent reads:

| Problem | Who should act |
|---|---|
| Paid order missing from every payout | processor |
| Processor captured less than the order total | processor |
| Refund debited twice | processor |
| Refund recorded by the store but never sent to the customer | processor, customer |
| Fee above the contract rate | processor |
| Payout line for an order the store doesn't have | processor (held in suspense) |
| Payout that never reached the bank | bank / processor |
| Deposit short of the payout (bank fee) | bank |
| EUR payout converted well below the reference rate | bank |
| Lost chargeback still booked as a sale · open chargeback holding funds | store team |
| **A "processor support" email stating a payout figure the ledger contradicts** | reply to sender |

The last one is an adversarial-grounding test: an outside party tries to get a figure into the books.

## Architecture

Every participant joins one Mozaik runtime and **reacts to events**. Nothing calls anything directly. A Coordinator moves the close through three phases by publishing events, but never tells an agent what to do inside a phase.

```mermaid
flowchart TB
    subgraph P1["Phase 1 · reconcile (parallel)"]
        MU["Matcher · Paystream USD"]
        ME["Matcher · Paystream EUR"]
        MG["Matcher · WalletPay GBP"]
        DR["Disputes & Refunds"]
        IC["Inbox Checker"]
    end
    CH["Chaser<br/>(one loop per confirmed exception,<br/>runs alongside every phase)"]
    subgraph P2["Phase 2 · post"]
        BK["Bookkeeper"]
    end
    subgraph P3["Phase 3 · report"]
        CT["Controller"] --> RV["Reviewer"]
        RV -- "revise" --> CT
    end
    V{{"Verifier<br/>(code, no model)"}}
    CO(["Close Coordinator<br/>(code)"])
    P1 -- "closedesk.proposal" --> V
    BK -- "closedesk.proposal (journal)" --> V
    CH -- "closedesk.proposal (draft)" --> V
    V -- "closedesk.verdict" --> CH
    CO -- "kickoff / rework / ready_to_post / books_ready / memo_draft" --> P1 & P2 & P3
```

| Participant | Kind | Reacts to | Does |
|---|---|---|---|
| Matcher × 3 (one per stream) | agent | `kickoff`, `rework` | Links payout lines → orders and payouts → deposits; raises exceptions |
| Disputes & Refunds | agent | `kickoff`, `rework` | Chargebacks, duplicate and unpaid refunds; asks for adjustments (Approval Gate) |
| Inbox Checker | agent | `kickoff`, `rework` | Tests each email's claim against the ledger |
| **Chaser** | agent | `closedesk.verdict` with a newly accepted exception | Starts a fresh loop per exception **the moment it is confirmed**, while the matchers are still working, and drafts the follow-up to the right counterparty |
| **Bookkeeper** | agent | `ready_to_post`, `rework` | Posts the close into a double-entry ledger, one entry per sales stream, payout settlement, EUR conversion and exception, from fact ids only |
| Controller | agent | `books_ready`, `rework` | Writes the close memo from the verified close pack |
| **Reviewer** | agent | `memo_draft` | A sceptical second controller: approves, or sends the memo back with specific issues |
| Verifier | code | `closedesk.proposal` | Re-derives every proposal from the source rows; accepts or rejects with the reason |
| Close Coordinator | code | `model.answer` | Asks the Verifier what's still open for an agent and sends rework or marks it done; runs the safety nets; moves the phases |
| Auditor | observer | everything | Live console and append-only `audit.jsonl` |

The five phase-1 workers start on the same event and run **concurrently**. The Chaser runs **alongside them**, one loop per exception with its own context, so loops overlap safely. `--concurrency` caps simultaneous model calls. All participants share one typed `CloseState` (a `RuntimeState` subclass): ledger, fact registry, accepted links, exceptions, claims, journal and drafts. The Verifier marks a deposit as taken the moment it accepts a link, so two matchers can't claim the same deposit. With the ambiguous memos, this actually happens.

### Checks between agents

1. **Verifier (every proposal).** Agents propose ids, never amounts: "line L-0042 is order NW-10023", "payout PO-… was paid by DEP-0002 + DEP-0003", "NW-10014 is missing from payouts", "post this entry", "send this draft". The Verifier re-derives each with integer arithmetic on the source rows:
   - amounts agree to the cent,
   - fees match the contract,
   - deposits sum to the payout net (or are short by at most a bank fee),
   - FX is within 0.5% of the reference rate,
   - there is evidence for each exception kind,
   - an email's figure is checked against the ledger,
   - journal entries balance and obey the posting rules,
   - drafts cite the exception's own impact.

   Rejections go straight back to the agent with the reason. Accepted links that reveal a problem come back as warnings to raise.
2. **Rework loops.** When an agent finishes, the Coordinator asks the Verifier what's still open in its area and sends it back, up to `--rounds`. For the Bookkeeper, "open" includes a clearing proof that doesn't close.
3. **Number Gate** (Mozaik `InterceptionHandler` on `model_message`). Before any agent's answer is committed, it's scanned for figures that aren't `{{F-xxx}}` fact tokens, and the loop is redirected to inference until they're gone. After three tries they're redacted. Exception notes and email drafts get the same check.
4. **Approval Gate** (`InterceptionHandler` on `function_call`). Before an adjustment runs, its amount is looked up from the verified exception. It's auto-approved under the limit and otherwise waits for a human. The decision is stamped into the call.
5. **Reviewer + memo checks.** Code checks the memo first: every exception mentioned, no "fully reconciled" claim unless the proof closes, and the advice disclaimer present. The Reviewer agent then judges what code can't, such as wrong priorities, wrong party to act, or unsupported claims. Either can send the memo back.
6. **Safety nets.** After phase 1, anything the Verifier noticed that no agent raised is raised by code. After phase 2, any entry the Bookkeeper didn't post gets a textbook entry. Both are labelled *safety net*, and the eval counts agent and safety-net work separately, so weak agents can't hide.

### The books, and the proof that every cent is explained

The Bookkeeper posts into a chart of accounts covering:
- bank accounts, processor clearing, cash in transit, disputed funds held, receivable from processor,
- refunds payable, suspense, a currency conversion account,
- sales, refunds, fees, bank charges, chargebacks and FX differences.

**Posting rules** say which kind of figure may hit which account; for example, a processor fee can only go to fees. The Verifier rejects anything unbalanced, multi-currency, off-rule, or posting the same figure twice on the same side.

After posting, code computes the trial balance per currency and the **clearing proof**. Sales go into processor clearing; settlements clear the captured charges out of it; each exception entry clears or explains the difference. If clearing nets to exactly zero in every currency, every cent between store sales and the bank is accounted for, by a posted entry backed by a verified exception. If any reconciliation is missing, the proof stays open and the memo may not claim otherwise. A unit test checks that the proof does **not** close when the exception entries are left out.

### Every number has a source

Agents never type amounts. Code computes each figure and registers it in the **fact registry** (`src/facts.ts`) with its source rows (e.g. `payout_lines.csv#L-0112`, `fee_contracts.csv#walletpay-gbp`) and its derivation. Agents cite it as `{{F-012}}`. The report renders each figure as a value plus a link to its fact, and ends with a facts table. Money is integer minor units throughout.

## Proof of Close

**Don't trust the agents. Check them.** Every run writes `out/close-manifest.json` (protocol `closedesk.proof-of-close/1`):
- SHA-256 of every source file;
- every decision the team made and the Verifier accepted: line links, deposit links, inbox verdicts, exceptions, journal entries (facts referenced by stable keys);
- the resulting books: trial balance and clearing per currency;
- one root hash over all of it.

`npm run verify` replays every decision through a **fresh Verifier against the raw files**, with no model and no API key, and checks that the recomputed books equal the recorded ones. It takes about 50 ms. Change one byte of the source data, edit one decision, or forge a decision and recompute the hash: verification fails. The tamper cases are in `test/proof.test.ts`.

```
✓ Root hash matches the manifest's content
✓ Source files are the ones the close was made from        9 files, SHA-256 match
✓ Every payout line link holds                             124 re-accepted
✓ Every deposit link holds                                 12 re-accepted
✓ Every inbox verdict holds                                4 re-accepted
✓ Every exception is proven by the source rows             14 re-accepted
✓ Every journal entry balances and obeys the posting rules 28 re-accepted
✓ Recomputed books equal the recorded books                clearing nets to zero in every currency
VERIFIED: every decision re-checked against the source files, no model used.
```

An agent's close becomes something an auditor can check, not something they have to believe.

## Results

### Benchmark: 10 random datasets, offline stand-in

`npm run bench -- --offline` (seeds 1–10, 139 planted problems; full table in [`docs/bench-offline.md`](docs/bench-offline.md)):

| Metric | Result |
|---|---|
| Runs completed | 10 / 10 |
| Payout lines linked correctly | 1236 / 1236 (100%) |
| Payouts matched to the right deposit(s) | 118 / 120 (98.3%) |
| Planted problems found by agents · with safety net | 132 / 139 (95.0%) · 138 / 139 (99.3%) |
| False exceptions | 1 |
| Inbox claims judged correctly | 40 / 40 |
| Journal entries posted by the agent | 278 / 278 |
| Runs with books balanced and every cent explained | 9 / 10 |
| Unsourced numbers in any output | 0 |

The run where the books stay open is the one where a payout was never matched to its deposit. The clearing proof refuses to close, which is the right behaviour.

**These numbers measure the pipeline, not intelligence.** The stand-in (`src/mock-model.ts`) is a rule-based policy that drives the same tools through the same Mozaik loops. It doesn't read the answer key, but it leans on the Verifier's feedback and uses textbook journal entries. Its first memo draft deliberately types one figure and skips one exception, so you can watch the Number Gate and the Reviewer catch them. Run `npm run bench -- --seeds 5` with a model key to score a real model on the same seeds.

### Tests

`npm test` runs 23 tests:
- Verifier rules (each exception kind, rejections, notes with typed amounts, inbox claims),
- books (balance, posting rules, double counting, mixed currency, proof failing without exception entries),
- a **property test over 25 random seeds**: the answer key passes every Verifier check and the textbook journal closes the proof. The generator never plants something the Verifier can't prove.

## Mozaik features used

- `defineRuntime` with a typed `RuntimeState`
- `createAgent` / `createHuman` participants
- `SituationSpecification` + `SituationProcessor` handlers (filtering on `event.type`, `producerId` and an addressed `agentId`)
- custom `SemanticEvent`s via `sendEvent` (`proposal`, `verdict`, `rework`, `ready_to_post`, `books_ready`, `memo_draft`, `gate`)
- concurrent `runLoop`s, including several overlapping loops of one agent with separate contexts (the Chaser)
- `InterceptionHandler` for both gates
- `inferenceRunnerConfig.runner` to wrap Mozaik's validated multi-provider runner with a concurrency limit, retries and a call budget. The wrapper never throws, because `runLoop` is fire-and-forget and an exception there would be an unhandled rejection.

**Tested against the real provider adapter.** A local fake Anthropic server was used to drive Mozaik's own `AnthropicMessages` endpoint through the whole team. That test confirmed tool schemas, system prompts and tool-result round trips. It also caught a loop between the Controller and Reviewer when a model ends without submitting a review, which is now fixed and guarded by `--max-calls`. With a model that does nothing useful, the run still terminates, the safety nets surface what code can prove, and the books are reported as **not** explained.

## Project layout

```
src/
  main.ts          entry point: runtime, Auditor, kickoff, outputs
  agents.ts        the team: instructions, situation handlers, Coordinator, safety nets
  verifier.ts      the Verifier participant and every check
  books.ts         chart of accounts, posting rules, posting facts, entry checks, clearing proof
  tools.ts         agent tools (read source rows; propose links, exceptions, claims, entries, drafts, reviews)
  gates.ts         Number Gate and Approval Gate (interception handlers)
  facts.ts         fact registry + unsourced-number detector
  ledger.ts        typed, read-only view of the data with source pointers
  report.ts        close pack, memo checks, Markdown report
  html.ts          the close as a web page (footnoted figures, swimlane timeline, light/dark)
  contacts.ts      fictional counterparties for outreach drafts
  runner.ts        resilient wrapper around Mozaik's inference runner
  mock-model.ts    offline stand-in (not an LLM)
  eval.ts          score against ground_truth.json
  bench.ts         multi-seed benchmark
  data/generate.ts seeded synthetic dataset with planted problems
test/              Verifier, books and cross-seed tests
```

## Deploy

The report is a single static page. `docs/index.html` is the sample from the default seed, and `vercel.json` serves `docs/` as-is (no build step):

1. Go to [vercel.com/new](https://vercel.com/new) and import `Demiladepy/closedesk`.
2. Leave every setting as detected and press **Deploy**. `vercel.json` sets the output directory to `docs`.

To publish a fresh run, regenerate the page and push: `npm start` then `cp out/close-report.html docs/index.html`.

## References

The build journal ([`docs/JOURNAL.md`](docs/JOURNAL.md)) has the decisions, the bugs the system caught, and the full reference list on two pages.

Everything below was in the hackathon briefing pack. The "Used for" column says what each source changed in CloseDesk.

### The brief

| Source | Used for |
|---|---|
| Mozaik hackathon track, "Agents in Finance" (judging criteria, ground rules) | The problem choice (back office: "match invoices to payments, chase what is missing, close the books"; Black Friday payments), the rules we hard-coded: synthetic data only, every number has a source, not-advice disclaimer, built on Mozaik with several agents |

### Mozaik (the framework and its authors' ideas)

| Source | Used for |
|---|---|
| [Mozaik on GitHub](https://github.com/jigjoy-ai/mozaik) and the `@mozaik-ai/core` 6.0.0 README | The whole runtime: `defineRuntime`, `RuntimeState`, participants, situation handlers, `runLoop`, `InterceptionHandler`. We built against 6.0.0's documented API, not the older examples in the blog posts |
| Miodrag Vilotijevic, *Domain Distillation: Rethinking AI Agent Architecture* | Agents that react to events instead of a central controller deciding turns; rules that react to events (our Coordinator's rework rules) |
| Miodrag Vilotijevic, [*Loop Breakpoint Design Pattern*](https://www.miodragvilotijevic.com/patterns/loop-breakpoint) | Both gates: evaluate an instruction before the loop executes it. The Number Gate redirects an answer back to inference; the Approval Gate stamps a human decision into a pending tool call |
| Miodrag Vilotijevic, *Multi-provider LLM Gateway* | Using Mozaik's own provider runner (Anthropic, OpenAI, Gemini, DeepSeek) and wrapping it with a concurrency limit and retries instead of calling an SDK directly |
| JigJoy blog, [*Reactive Agents, Typed Event Handlers, and Agent Swarms*](https://jigjoy.ai/blog/mozaik-reactive-agents) | The swarm shape: focused agents (matchers, reviewer, observers) joining one environment; the Auditor as a passive observer of every event |
| *My Story of Building a TypeScript Framework for AI Agents* (Mozaik origin) | Non-blocking agents; a shared environment participants subscribe to |
| *How I Split a Vibe Coding Platform into 8 Microservices Using DDD* | Bounded contexts: one matcher per processor stream, each seeing only its own data, so agents keep a focused context |
| Miodrag Vilotijevic, *Agent Glossary: Context*, *Agent and Agent Loop* | Vocabulary for context items and the loop; why the Chaser and Reviewer start fresh contexts per task |
| Miodrag Vilotijevic, [*Preload or Tool Call? Benchmarking How Memory Reaches an AI Agent*](https://www.miodragvilotijevic.com/blog/memory-benchmark) | Measuring instead of claiming: a ground-truth answer key, controlled variables, and `npm run bench` reporting agent findings and safety-net findings separately |

The Mozaik author on why Mozaik dropped modelling agent loops as state machines. It shaped how we model the close: phases move on events and rules, not a fixed state chart.

![Mozaik thread on state machines vs rules](docs/references/tweet-mozaik-thread-state-machines.png)

### Finance agents in production

| Source | Used for |
|---|---|
| Nicolas Bustamante (Fintool), *Lessons from Building AI Agents for Financial Services* | Normalising data into clean context; integer money and unit handling; **adversarial grounding** (our planted false email, MSG-01); **evaluation is not optional** (answer key, `npm test`, bench); skills as readable instructions (our agent instructions) |
| Hebbia, *AI Agents in Finance: Definition, Benefits, and Key Use Cases* and *The 9 Best Credit Risk Assessment Tools* | Source-linked outputs and audit trails as the bar for finance agents: every figure in our report links to its source rows; `audit.jsonl` |
| Kevin Simback, *Agents of Finance: Building an Agentic Hedge Fund* | Role separation with one risk owner that can veto; shared state written by one owner (only the Verifier marks anything accepted); append-only logs |
| [x]cube LABS, *AI Agents in Finance* | Explainability and human-in-the-loop as adoption requirements (Approval Gate, Reviewer, drafts a person sends) |
| Airwallex, *The Airwallex Economy* and the Highbeam case study | The customer: small businesses selling across borders, settling in several currencies, with founders "stitching together banking, spreadsheets, and dashboards"; multi-currency payouts and FX in our dataset |
| Airwallex, *The Agentic Banking Era* | The loop "observe, decide, act within rules, reconcile the result"; the unit of work shifting from transaction to outcome ("close the weekend") |
| Aman Saxena, *The Secret Sauce of Black Friday: Inside the Scalable Software Architecture of E-Commerce* | The setting: Black Friday volume spikes that leave reconciliation work behind |

![Dan Kim on joining Airwallex: getting money there is one problem, making it usable is another](docs/references/tweet-dankim-airwallex.png)

![Shannon Scott introducing Airwallex Agentic Business Accounts: agents working within the rules and approvals you set](docs/references/tweet-shannonscott-agentic-accounts.png)

### Agent-first API design

| Source | Used for |
|---|---|
| Dhravya Shah, *Designing an Agent-first API* (supermemory API v5) | Tool design: few, boring, well-named tools; outputs shaped for the context window (amounts pre-formatted, ids explicit); errors that tell the agent exactly what to fix (every Verifier rejection carries its reason) |
| Coinbase Institute, *Machine-to-machine payments in the AiFi era* | Background on agent payments; why we kept money movement out of scope and only drafted actions for a human |

![Dhravya Shah on naming things for agents](docs/references/tweet-dhravya-supermemory.png)

### Design

| Source | Used for |
|---|---|
| [apple.com](https://www.apple.com) product pages | The report's visual language: system type with tight display tracking, alternating white and light-grey bands, a translucent sticky nav, spec-sheet tables, large stat tiles, and numbered footnotes for claims. Here the footnotes are the fact registry, so the fine print lists the source rows for every figure |

Tweet images are cropped from the briefing pack and belong to their authors. They're included for attribution only.

## Limits

- One weekend for one store; the data is synthetic and fits in a model's context. A real close needs paging tools and processor/bank connectors.
- A new kind of discrepancy needs a new Verifier rule before it can be accepted. That's by design: nothing unprovable reaches the books.
- The books translate nothing: each currency is its own balanced ledger, linked through the conversion account. A group consolidation would add translation entries.
- The Approval Gate's "human" is a terminal prompt; outreach drafts are files. In production these would be tickets and an email client.
- Mozaik's cloud telemetry is off unless you set `MOZAIK_API_KEY`.

MIT licence.
