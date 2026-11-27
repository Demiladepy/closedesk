# Patterns behind CloseDesk

Written in the format of Miodrag Vilotijevic's [Loop Breakpoint](https://www.miodragvilotijevic.com/patterns/loop-breakpoint) pattern, which CloseDesk builds on.

## 1. Verified Proposal

**Intent.** Let agents decide what belongs together while code decides whether it is true, so no agent output reaches shared state unchecked.

**Problem.** In finance an agent that writes a figure can be confidently wrong, and a wrong figure that enters the books spreads to every report built on them. Asking the model to "be careful" is not a control.

**Solution.** Agents never write state. They publish a `closedesk.proposal` event that names ids only ("line L-0042 is order NW-10023", "post entry settle:PO-… with these fact ids"). A Verifier participant with no model reacts to every proposal, recomputes it from the source rows with integer arithmetic, records the verdict in shared state and publishes `closedesk.verdict` with the reason. The proposing agent reads the verdict in the same tool result and can correct itself; any other participant can react to the verdict event (the Chaser does).

**Consequences.**
- Every accepted fact is reproducible from source rows; rejected work is visible with its reason.
- Agents still carry the judgement: messy references, ambiguous deposits, which exception applies, how to book it, whom to chase.
- A new kind of discrepancy needs a new Verifier rule before it can be accepted. This is deliberate.

**Related.** Loop Breakpoint (evaluation before execution), Command (a proposal is a request object), Chain of Responsibility (one proposal, several checks).

## 2. Fact Token

**Intent.** Make "every number has a source" a property of the system, not a promise of the prompt.

**Problem.** Even a correct agent paraphrases: it rounds, converts, or types a figure it saw two steps ago. A reader cannot tell a sourced number from a remembered one.

**Solution.** Code registers every figure in a fact registry with its value, unit, source rows and derivation, and hands agents ids like `{{F-012}}`. An `InterceptionHandler` on `model_message` (the Number Gate) scans each answer before it is committed: any amount, rate or percentage that is not a fact token sends the loop back to inference with the offending figures listed. Tool-level checks apply the same rule to exception notes and outreach drafts. The renderer swaps tokens for values with a footnote to the source rows.

**Consequences.** Zero unsourced numbers across every benchmark run; one extra inference when an agent slips. Counts, ids and dates stay free text.

**Related.** Loop Breakpoint, Interceptor.

## 3. Reactive Coordinator

**Intent.** Move a multi-phase process forward without a controller that hands out turns.

**Problem.** A close has phases (reconcile, post, report), but agents inside a phase run concurrently and finish in any order.

**Solution.** The Coordinator is a participant that only reacts to `model.answer` events. When an agent finishes it asks the Verifier what is still open for that agent and either publishes `closedesk.rework` addressed to it or marks it done. When every agent of a phase is done it publishes the next phase's event (`ready_to_post`, `books_ready`, `memo_draft`); the agents subscribed to that event start themselves. It never calls an agent and never decides what an agent does inside its phase.

**Consequences.** Adding an agent means joining one more participant with its own situation handlers. Phase boundaries are explicit events in the audit log.

**Related.** Rule Engine (Mozaik's direction: rules that react to events), Observer.
