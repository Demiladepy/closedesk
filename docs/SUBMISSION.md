# Submission form answers

**Project name:** CloseDesk

**Track:** Agents in Finance

**Repository URL:** https://github.com/Demiladepy/closedesk

**Live deployment URL:** (your Vercel URL)

**Demo or video URL:** upload `docs/demo/closedesk-demo.mp4` (89 s, 1080p, piano bed, no voiceover) to YouTube as *Unlisted* and paste the link.

**Screenshots (4):** `docs/screenshots/1-verdict.png`, `2-agents-in-parallel.png`, `3-problems-by-who-acts.png`, `4-books-proof.png`

---

## What does it do?

After Black Friday a small online store selling in USD, EUR and GBP gets payouts from its payment processors that don't add up to its sales: fees, refunds, chargebacks, split deposits, bank fees and FX conversions are mixed together, and some money is simply missing. CloseDesk is a team of Mozaik agents that closes those books. It matches every payout line to an order and every payout to the bank, finds the problems (14 kinds, from a refund debited twice to a payout that never arrived and a fake "processor support" email quoting the wrong figure), posts a double-entry ledger that proves every cent between sales and the bank is explained, and drafts the follow-up to the processor, bank, customer or store team. Agents can't type numbers: every figure comes from a fact with its source rows and is footnoted on the report. It runs on synthetic data, is scored against a sealed answer key, and runs with no API key in offline mode.

## How do the agents run concurrently?

Ten participants join one Mozaik runtime and react to events; nobody calls anybody.

- **Running at the same time.** One `closedesk.kickoff` event starts five agents in parallel: three Matchers (one per processor stream: Paystream USD, Paystream EUR, WalletPay GBP), Disputes & Refunds, and the Inbox Checker. While they work, the **Chaser** reacts to every `closedesk.verdict` that confirms a problem and starts its own loop for it, with a fresh context, so several Chaser loops overlap with each other and with the matchers. The report shows a timeline of every loop.
- **Shared state.** One typed `CloseState` (a `RuntimeState` subclass): the ledger, a fact registry (every number with its source rows), accepted links, exceptions, inbox verdicts, journal entries and drafts. Only the Verifier marks anything accepted, so two matchers can't claim the same bank deposit, which actually happens with ambiguous deposit memos.
- **How they coordinate and check each other.**
  - **Verifier** (a participant with no model) reacts to every `closedesk.proposal` and re-checks it against the source rows to the cent; the verdict goes back to the proposing agent and out on the bus.
  - **Close Coordinator** only reacts to `model.answer`: it asks the Verifier what is still open for that agent and publishes `closedesk.rework` to it, or marks it done; when a phase is done it publishes the next event (`ready_to_post` → Bookkeeper, `books_ready` → Controller, `memo_draft` → Reviewer).
  - **Number Gate** and **Approval Gate** are Mozaik `InterceptionHandler`s (the Loop Breakpoint pattern): an answer containing a figure that isn't a sourced fact is sent back to inference before it is published; an adjustment above the limit waits for a human.
  - **Reviewer** agent challenges the Controller's memo and can send it back.
  - A code **safety net** raises anything the Verifier noticed that no agent raised, and the eval reports agent findings and safety-net findings separately.
