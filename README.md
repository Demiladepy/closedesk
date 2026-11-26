# CloseDesk

**A team of AI agents on [Mozaik](https://github.com/jigjoy-ai/mozaik) that closes an online store's books after Black Friday, where every number in the output points to the row it came from.**

Black Friday weekend leaves a small store with hundreds of card charges, refunds and chargebacks across several payment processors and currencies. Then the payouts arrive, net of fees, sometimes split across two bank deposits, sometimes converted at a poor rate, and sometimes not at all, and **they don't add up to sales**. Finding out why is the job nobody wants on Monday morning: matching every payout line to an order, every payout to a deposit, and every gap to a cause.

CloseDesk does that job with six agents working in parallel. A code-only Verifier re-checks every proposal they make against the source rows, so **agents decide which records belong together and code does the arithmetic.** An agent cannot put a number in the books or the report that didn't come from a source row.

> Synthetic data for a fictional store ("Northwind Goods"). No real customers, accounts or money. Not financial, tax or legal advice.

## Run it

```bash
npm install
npm start -- --offline      # no API key: a rule-based stand-in drives the same pipeline (~3 s)
```

With a model:

```bash
cp .env.example .env        # add ANTHROPIC_API_KEY (or OPENAI_API_KEY / GEMINI_API_KEY)
npm start                   # default model: claude-sonnet-4-6
npm start -- --model gpt-5.4-mini
npm start -- --approve      # you answer the approval gate (y/N) in the terminal
```

Then open **`out/close-report.md`**. Other outputs: `out/eval.json` (score against the answer key), `out/facts.json` (every figure with its sources), `out/audit.jsonl` (every event on the bus), `out/exceptions.json`.

```bash
npm test                    # Verifier and Number Gate unit tests
npm run data                # regenerate the dataset (seeded, deterministic)
```

Requires Node 20+. Flags: `--model`, `--concurrency 3` (parallel model calls), `--rounds 3` (rework rounds per agent), `--limit 100` (auto-approval limit in major currency units), `--approve` / `--approve-all`, `--quiet`.

## What it finds

The dataset (`data/`) covers 116 orders over Black Friday → Cyber Monday 2026, sold through three processor streams (Paystream USD, Paystream EUR settling into a USD account, WalletPay GBP): 12 payouts, 127 payout lines and 15 bank deposits. Messy references (`nw10023`, `#NW10023`, `Order NW-10023 (gift)`), a split deposit, ambiguous deposit memos and unrelated deposits make the matching non-trivial. **Twelve problems are planted**, with the answers in `data/ground_truth.json`, which no agent reads:

| Problem | Example |
|---|---|
| Paid order missing from every payout | ×2 (USD, GBP) |
| Refund debited twice by the processor | NW-10018 |
| Fee above the contract rate | ×3 WalletPay charges |
| Payout line for an order the store doesn't have | L-0111 |
| Payout that never reached the bank | PO-PAYSTREAM-USD-1201 |
| EUR payout converted ~2.2% below the reference rate | PO-PAYSTREAM-EUR-1130 |
| Lost chargeback still booked as a sale; open chargeback holding funds | NW-10009, NW-10041 |
| **A "processor support" email stating a payout figure the ledger contradicts** | MSG-01 |

The last one is an adversarial-grounding test: an outside party tries to get a figure into the books. The Inbox Checker has to catch it, and the Verifier independently confirms the email's figure doesn't match the source.

## Architecture

Every participant joins one Mozaik runtime and **reacts to events**. Nothing calls anything directly, and no central controller decides whose turn it is.

```mermaid
flowchart LR
    Coord["Close Coordinator<br/>(code)"] -- "closedesk.kickoff" --> Bus(("Mozaik runtime<br/>CloseState"))
    Bus --> MU["Matcher · Paystream USD"]
    Bus --> ME["Matcher · Paystream EUR"]
    Bus --> MG["Matcher · WalletPay GBP"]
    Bus --> DR["Disputes & Refunds"]
    Bus --> IC["Inbox Checker"]
    MU & ME & MG & DR & IC -- "closedesk.proposal" --> Bus
    Bus -- proposal --> V["Verifier<br/>(code, no model)"]
    V -- "closedesk.verdict" --> Bus
    Bus -- "model.answer" --> Coord
    Coord -- "closedesk.rework (open items)" --> Bus
    Coord -- "closedesk.books_ready" --> Bus
    Bus --> Ctl["Controller"]
    Ctl -- "model.answer → report" --> Coord
    Bus -- every event --> Aud["Auditor<br/>(console + audit.jsonl)"]
```

| Participant | Kind | Reacts to | Does |
|---|---|---|---|
| Matcher × 3 (one per processor stream) | agent | `kickoff`, `rework` for itself | Links payout lines → orders and payouts → deposits; raises exceptions |
| Disputes & Refunds | agent | `kickoff`, `rework` | Chargebacks and duplicate refunds; asks for journal adjustments |
| Inbox Checker | agent | `kickoff`, `rework` | Tests each email's claim against the ledger |
| Controller | agent | `books_ready` | Writes the close memo from the verified close pack |
| Verifier | code participant | `closedesk.proposal` | Recomputes every proposal from source rows; accepts or rejects with the reason |
| Close Coordinator | code participant | `model.answer` from workers | Asks the Verifier what's still open; sends rework (max rounds) or marks done; runs the safety-net sweep; starts the Controller |
| Auditor | observer | everything | Live console and append-only audit trail |

The five workers start on the same event and run **concurrently** (`runLoop` is fire-and-forget; `--concurrency` caps simultaneous model calls). They share one typed `CloseState` (a `RuntimeState` subclass): the ledger, the fact registry, accepted links, exceptions and claims. Because the Verifier marks a deposit as taken the moment it accepts a link, one matcher can't double-claim a deposit another has used. This actually happens with the ambiguous memos.

### Checks between agents

1. **Verifier (every proposal).** Agents only propose ids: "line L-0042 is order NW-10023", "payout PO-… was paid by DEP-0002 + DEP-0003", "NW-10014 is missing from payouts". The Verifier re-derives the answer with integer arithmetic on the source rows: amounts equal to the cent, fees against the contract, deposits summing to the payout net, FX within 0.5% of the reference rate, evidence for each exception kind, and the email's figure against the ledger. Rejections go straight back to the agent with the reason, citing facts. Accepted links that reveal a problem (fee off-contract, second refund debit, poor FX) come back as warnings the agent is expected to raise.
2. **Rework loop.** When an agent finishes, the Coordinator asks the Verifier what's still open in its area (unlinked lines, payouts without a deposit decision, warnings not raised) and sends it back, up to `--rounds`.
3. **Number Gate** (Mozaik `InterceptionHandler` on `model_message`). Before any agent's answer is committed, it's scanned for figures that aren't `{{F-xxx}}` fact tokens. If one is found, the loop is redirected to inference with the offending figures listed. After three tries the figures are redacted, never published.
4. **Approval Gate** (`InterceptionHandler` on `function_call`). Before `propose_adjustment` runs, the amount is looked up from the verified exception, not taken from the agent. Small amounts are auto-approved, larger ones wait for a human (`--approve` asks in the terminal), and the decision is stamped into the call.
5. **Safety net.** After the agents finish, a deterministic sweep raises anything the Verifier noticed that no agent raised, labelled *Verifier (safety net)*. It keeps the report complete, and the eval reports agent findings and safety-net findings separately, so it can't hide weak agents.

### Every number has a source

Agents never type amounts. Code computes each figure, registers it in the **fact registry** (`src/facts.ts`) with its source rows (e.g. `payout_lines.csv#L-0112`, `fee_contracts.csv#walletpay-gbp`) and its derivation, and agents cite it as `{{F-012}}`. The report renders every figure as a value plus a link to its fact, and ends with a facts table listing the sources. Money is stored as integer minor units throughout.

## Results

`npm start` prints a score against the answer key and writes it to `out/eval.json`:

| Metric | Offline stand-in |
|---|---|
| Payout lines linked correctly | 127 / 127 |
| Payouts matched to the right deposit(s) | 12 / 12 |
| Planted problems found (by agents / total) | 12 / 12 · 12 / 12 |
| False exceptions | 0 |
| Inbox claims judged correctly | 3 / 3 |
| Unsourced numbers in output | 0 |
| Proposals rejected by the Verifier, then fixed | 3 |
| Number Gate send-backs | 1 |

**The offline column measures the pipeline, not intelligence.** The stand-in (`src/mock-model.ts`) is a rule-based policy that drives the same tools through the same Mozaik loop. It doesn't read the answer key, but it does lean on the Verifier's feedback, and its first memo draft deliberately types one figure by hand so you can watch the Number Gate catch it. Run with a model key to score a real model on the same data.

## Mozaik features used

`defineRuntime` with a typed `RuntimeState` · `createAgent` / `createHuman` participants · `SituationSpecification` + `SituationProcessor` handlers (filtering on `event.type` and `producerId`) · custom `SemanticEvent`s via `sendEvent` · concurrent `runLoop`s · `InterceptionHandler` for both gates · `inferenceRunnerConfig.runner` to wrap Mozaik's multi-provider runner with concurrency limits and retries. That wrapper never throws, because `runLoop` is fire-and-forget and an exception there would be an unhandled rejection.

## Project layout

```
src/
  main.ts          entry point: runtime, Auditor, kickoff, outputs
  agents.ts        the team: instructions, situation handlers, Coordinator, safety net
  verifier.ts      the Verifier participant and every check
  tools.ts         agent tools (read source rows, propose links/exceptions/claims)
  gates.ts         Number Gate and Approval Gate (interception handlers)
  facts.ts         fact registry + unsourced-number detector
  ledger.ts        typed, read-only view of data/ with source pointers
  report.ts        close pack for the Controller; Markdown report
  runner.ts        resilient wrapper around Mozaik's inference runner
  mock-model.ts    offline stand-in (not an LLM)
  eval.ts          score against data/ground_truth.json
  data/generate.ts seeded synthetic dataset with planted problems
test/              unit tests (Verifier, Number Gate)
```

## Limits

- One weekend and one store; the data is synthetic and small enough to fit in a model's context. A real close needs paging tools and processor/bank connectors.
- The checks cover the problem types modelled here. A new kind of discrepancy needs a new Verifier rule before it can be accepted.
- The Approval Gate's "human" is a terminal prompt; in production it would be a ticket or a chat approval.
- Mozaik's cloud telemetry is off unless you set `MOZAIK_API_KEY`.

MIT licence.
