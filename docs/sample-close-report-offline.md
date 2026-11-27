> **Sample output from an offline run** (`npm start -- --offline`, default seed). The memo and outreach drafts were written by the rule-based stand-in, not an LLM; every figure and check is real.

# Northwind Goods — Black Friday close
> **Synthetic data for a fictional store. Not financial, tax or legal advice.** Every figure below links to the fact it comes from; the facts table lists the source rows.
Period: 27–30 Nov 2026 · Model: `offline-stand-in` (offline stand-in) · Run time: 8.1s · offline: 0 tokens
## Controller's memo

## Summary
Every cent between sales and the bank is explained by a posted entry: 11<sup>[F-143](#f-143)</sup> of 12<sup>[F-142](#f-142)</sup> payouts reached the bank and 14<sup>[F-146](#f-146)</sup> verified exceptions remain. Processors owe the store €257.55<sup>[F-132](#f-132)</sup>, £3.69<sup>[F-130](#f-130)</sup>, $79.77<sup>[F-128](#f-128)</sup>; customers are owed -€19.22<sup>[F-129](#f-129)</sup>; $1,803.94<sup>[F-117](#f-117)</sup> is in transit. Paystream USD paid out $8,417.52<sup>[F-136](#f-136)</sup> net over the period.

## Needs action
1. **EX-01 lost dispute unbooked** on NW-10029 — $65.06<sup>[F-003](#f-003)</sup>. Chargeback DP-0001 lost; sale still booked as paid. Draft ready for review.
2. **EX-02 dispute open** on NW-10039 — $260.23<sup>[F-004](#f-004)</sup>. Chargeback DP-0002 open; funds withheld.
3. **EX-03 duplicate refund** on NW-10015 — $19.28<sup>[F-005](#f-005)</sup>. More refund debits than refunds issued. Draft ready for review.
4. **EX-04 refund not processed** on NW-10079 — €19.22<sup>[F-006](#f-006)</sup>. Store issued a refund no processor ever debited. Draft ready for review.
5. **EX-05 fee overcharge** on NW-10084 — £1.94<sup>[F-007](#f-007)</sup>. Verifier warning: line L-0101 fee differs from contract. Draft ready for review.
6. **EX-06 fee overcharge** on NW-10088 — £1.75<sup>[F-008](#f-008)</sup>. Verifier warning: line L-0102 fee differs from contract. Draft ready for review.
7. **EX-07 bank fee short** on PO-WALLETPAY-GBP-1128 — £11.00<sup>[F-014](#f-014)</sup>. Verifier warning: deposit is short of the payout by a small amount (bank fee?). Draft ready for review.
8. **EX-08 missing from payout** on NW-10042 — $43.44<sup>[F-050](#f-050)</sup>. Paid order does not appear in any payout. Draft ready for review.
9. **EX-09 amount mismatch** on NW-10002 — $17.05<sup>[F-009](#f-009)</sup>. Verifier warning: line L-0016 captured a different amount than the order total. Draft ready for review.
10. **EX-10 unknown line** on L-0046 — $27.09<sup>[F-010](#f-010)</sup>. Line references no store order. Draft ready for review.
11. **EX-11 false claim** on MSG-01 — $2,602.26<sup>[F-001](#f-001)</sup>. Email states a payout figure the ledger does not support. Draft ready for review.
12. **EX-12 missing from payout** on NW-10076 — €257.55<sup>[F-051](#f-051)</sup>. Paid order does not appear in any payout. Draft ready for review.
13. **EX-13 fx spread** on PO-PAYSTREAM-EUR-1128 — 1.95%<sup>[F-022](#f-022)</sup>. Verifier warning: conversion below reference beyond tolerance. Draft ready for review.
14. **EX-14 deposit missing** on PO-PAYSTREAM-USD-1129 — $1,803.94<sup>[F-026](#f-026)</sup>. No deposit found for this payout. Draft ready for review.

## What was verified
Every link between payout lines, orders and deposits was re-checked by the Verifier against the source rows (124<sup>[F-144](#f-144)</sup> of 124<sup>[F-145](#f-145)</sup> payout lines linked). The close is posted to a double-entry ledger that balances in every currency, and processor clearing nets to zero.

This is not financial advice.
## Payouts

| Payout | Net (processor) | Received (bank) | Deposits | Lines linked | Status |
|---|---|---|---|---|---|
| PO-PAYSTREAM-USD-1128 | $2,625.95<sup>[F-015](#f-015)</sup> | $2,625.95<sup>[F-016](#f-016)</sup> | DEP-0001, DEP-0002 | 15/15 | received in parts |
| PO-PAYSTREAM-USD-1129 | $1,803.94<sup>[F-026](#f-026)</sup> | — | — | 16/16 | no deposit received |
| PO-PAYSTREAM-USD-1130 | $2,602.26<sup>[F-001](#f-001)</sup> | $2,602.26<sup>[F-034](#f-034)</sup> | DEP-0003 | 15/15 | received |
| PO-PAYSTREAM-USD-1201 | $1,385.37<sup>[F-044](#f-044)</sup> | $1,385.37<sup>[F-045](#f-045)</sup> | DEP-0004 | 20/20 | received |
| PO-PAYSTREAM-EUR-1128 | €1,296.42<sup>[F-017](#f-017)</sup> | $1,376.47<sup>[F-018](#f-018)</sup> | DEP-0005 | 7/7 | received, FX below reference |
| PO-PAYSTREAM-EUR-1129 | €1,021.66<sup>[F-028](#f-028)</sup> | $1,095.27<sup>[F-029](#f-029)</sup> | DEP-0006 | 7/7 | received (converted) |
| PO-PAYSTREAM-EUR-1130 | €445.15<sup>[F-038](#f-038)</sup> | $481.55<sup>[F-039](#f-039)</sup> | DEP-0007 | 6/6 | received (converted) |
| PO-PAYSTREAM-EUR-1201 | €756.64<sup>[F-048](#f-048)</sup> | $817.49<sup>[F-052](#f-052)</sup> | DEP-0008 | 6/6 | received (converted) |
| PO-WALLETPAY-GBP-1128 | £964.33<sup>[F-012](#f-012)</sup> | £953.33<sup>[F-013](#f-013)</sup> | DEP-0009 | 8/8 | received short (bank fee) |
| PO-WALLETPAY-GBP-1129 | £1,039.23<sup>[F-024](#f-024)</sup> | £1,039.23<sup>[F-025](#f-025)</sup> | DEP-0010 | 9/9 | received |
| PO-WALLETPAY-GBP-1130 | £1,357.55<sup>[F-035](#f-035)</sup> | £1,357.55<sup>[F-036](#f-036)</sup> | DEP-0011 | 8/8 | received |
| PO-WALLETPAY-GBP-1201 | £1,304.07<sup>[F-046](#f-046)</sup> | £1,304.07<sup>[F-047](#f-047)</sup> | DEP-0012 | 7/7 | received |

## Exceptions

| # | Problem | Ref | Impact | Raised by | Verifier |
|---|---|---|---|---|---|
| EX-01 | Lost chargeback not booked | NW-10029 | $65.06<sup>[F-003](#f-003)</sup> | Disputes & Refunds | confirmed from DP-0001 |
| EX-02 | Chargeback open (funds held) | NW-10039 | $260.23<sup>[F-004](#f-004)</sup> | Disputes & Refunds | confirmed from DP-0002 |
| EX-03 | Refund debited twice | NW-10015 | $19.28<sup>[F-005](#f-005)</sup> | Disputes & Refunds | confirmed: more refund debits than refunds issued |
| EX-04 | Refund never sent to customer | NW-10079 | €19.22<sup>[F-006](#f-006)</sup> | Disputes & Refunds | confirmed: store refund never debited by the processor, so the customer was not paid |
| EX-05 | Fee above contract | NW-10084 | £1.94<sup>[F-007](#f-007)</sup> | Matcher · WalletPay GBP | confirmed: fee above contract rate |
| EX-06 | Fee above contract | NW-10088 | £1.75<sup>[F-008](#f-008)</sup> | Matcher · WalletPay GBP | confirmed: fee above contract rate |
| EX-07 | Deposit short of payout (bank fee) | PO-WALLETPAY-GBP-1128 | £11.00<sup>[F-014](#f-014)</sup> | Matcher · WalletPay GBP | confirmed: deposit short of payout net |
| EX-08 | Paid order missing from payouts | NW-10042 | $43.44<sup>[F-050](#f-050)</sup> | Matcher · Paystream USD | confirmed: no payout line references this order |
| EX-09 | Captured less than order total | NW-10002 | $17.05<sup>[F-009](#f-009)</sup> | Matcher · Paystream USD | confirmed: captured amount differs from order total |
| EX-10 | Payout line with no order | L-0046 | $27.09<sup>[F-010](#f-010)</sup> | Matcher · Paystream USD | confirmed: no store order for this line |
| EX-11 | Email claim contradicted by ledger | MSG-01 | $2,602.26<sup>[F-001](#f-001)</sup> · $5,696.47<sup>[F-002](#f-002)</sup> | Inbox Checker | confirmed by claim check |
| EX-12 | Paid order missing from payouts | NW-10076 | €257.55<sup>[F-051](#f-051)</sup> | Matcher · Paystream EUR | confirmed: no payout line references this order |
| EX-13 | FX conversion below reference | PO-PAYSTREAM-EUR-1128 | 1.95%<sup>[F-022](#f-022)</sup> · $27.42<sup>[F-021](#f-021)</sup> | Matcher · Paystream EUR | confirmed: conversion below reference beyond tolerance |
| EX-14 | Payout never reached the bank | PO-PAYSTREAM-USD-1129 | $1,803.94<sup>[F-026](#f-026)</sup> | Matcher · Paystream USD | confirmed: no deposit linked for this payout |

## Books

**Clearing proof** — processor clearing must net to zero once every sale is matched to a payout or an explained exception:

- USD: $0.00<sup>[F-133](#f-133)</sup> left unexplained ✅
- EUR: €0.00<sup>[F-134](#f-134)</sup> left unexplained ✅
- GBP: £0.00<sup>[F-135](#f-135)</sup> left unexplained ✅
- Trial balance balanced in every currency: ✅

**Trial balance**

| Account | Currency | Balance (debit +) |
|---|---|---|
| 1180 Receivable from processor | EUR | €257.55<sup>[F-132](#f-132)</sup> |
| 2100 Customer refunds payable | EUR | -€19.22<sup>[F-129](#f-129)</sup> |
| 3900 Currency conversion (EUR payouts sold for USD) | EUR | €3,519.87<sup>[F-121](#f-121)</sup> |
| 4000 Sales | EUR | -€4,399.49<sup>[F-111](#f-111)</sup> |
| 4100 Refunds and returns | EUR | €573.16<sup>[F-122](#f-122)</sup> |
| 6100 Payment processing fees | EUR | €68.13<sup>[F-120](#f-120)</sup> |
| 1020 Bank – GBP operating (ACC-GBP-01) | GBP | £4,654.18<sup>[F-124](#f-124)</sup> |
| 1180 Receivable from processor | GBP | £3.69<sup>[F-130](#f-130)</sup> |
| 4000 Sales | GBP | -£4,857.64<sup>[F-112](#f-112)</sup> |
| 4100 Refunds and returns | GBP | £17.39<sup>[F-126](#f-126)</sup> |
| 6100 Payment processing fees | GBP | £171.38<sup>[F-123](#f-123)</sup> |
| 6150 Bank charges | GBP | £11.00<sup>[F-125](#f-125)</sup> |
| 1010 Bank – USD operating (ACC-USD-01) | USD | $10,384.36<sup>[F-114](#f-114)</sup> |
| 1160 Cash in transit | USD | $1,803.94<sup>[F-117](#f-117)</sup> |
| 1170 Disputed funds held by processor | USD | $260.23<sup>[F-127](#f-127)</sup> |
| 1180 Receivable from processor | USD | $79.77<sup>[F-128](#f-128)</sup> |
| 2200 Unidentified receipts (suspense) | USD | -$28.21<sup>[F-131](#f-131)</sup> |
| 3900 Currency conversion (EUR payouts sold for USD) | USD | -$3,802.46<sup>[F-119](#f-119)</sup> |
| 4000 Sales | USD | -$9,526.70<sup>[F-110](#f-110)</sup> |
| 4100 Refunds and returns | USD | $424.89<sup>[F-115](#f-115)</sup> |
| 6100 Payment processing fees | USD | $292.44<sup>[F-113](#f-113)</sup> |
| 6200 Chargeback losses and fees | USD | $80.06<sup>[F-116](#f-116)</sup> |
| 7100 FX differences vs reference rate | USD | $31.68<sup>[F-118](#f-118)</sup> |

<details><summary>Journal (28 entries)</summary>

| Entry | Ref | Memo | Account | Debit | Credit | Posted by |
|---|---|---|---|---|---|---|
| JE-001 | sales:paystream-usd | Black Friday weekend sales, paystream-usd | 1150 Processor clearing | $9,526.70<sup>[F-057](#f-057)</sup> |  | Bookkeeper |
|  |  |  | 4000 Sales |  | $9,526.70<sup>[F-057](#f-057)</sup> |  |
| JE-002 | sales:paystream-eur | Black Friday weekend sales, paystream-eur | 1150 Processor clearing | €4,399.49<sup>[F-058](#f-058)</sup> |  | Bookkeeper |
|  |  |  | 4000 Sales |  | €4,399.49<sup>[F-058](#f-058)</sup> |  |
| JE-003 | sales:walletpay-gbp | Black Friday weekend sales, walletpay-gbp | 1150 Processor clearing | £4,857.64<sup>[F-059](#f-059)</sup> |  | Bookkeeper |
|  |  |  | 4000 Sales |  | £4,857.64<sup>[F-059](#f-059)</sup> |  |
| JE-004 | settle:PO-PAYSTREAM-USD-1128 | Settlement of PO-PAYSTREAM-USD-1128 | 1150 Processor clearing |  | $2,709.00<sup>[F-060](#f-060)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | $83.05<sup>[F-061](#f-061)</sup> |  |  |
|  |  |  | 1010 Bank – USD operating (ACC-USD-01) | $2,625.95<sup>[F-062](#f-062)</sup> |  |  |
| JE-005 | settle:PO-PAYSTREAM-USD-1129 | Settlement of PO-PAYSTREAM-USD-1129 | 1150 Processor clearing |  | $2,032.40<sup>[F-063](#f-063)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | $62.83<sup>[F-064](#f-064)</sup> |  |  |
|  |  |  | 4100 Refunds and returns | $100.57<sup>[F-065](#f-065)</sup> |  |  |
|  |  |  | 6200 Chargeback losses and fees | $50.06<sup>[F-066](#f-066)</sup> |  |  |
|  |  |  | 6200 Chargeback losses and fees | $15.00<sup>[F-067](#f-067)</sup> |  |  |
|  |  |  | 1160 Cash in transit | $1,803.94<sup>[F-068](#f-068)</sup> |  |  |
| JE-006 | settle:PO-PAYSTREAM-USD-1130 | Settlement of PO-PAYSTREAM-USD-1130 | 1150 Processor clearing |  | $2,684.62<sup>[F-069](#f-069)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | $82.36<sup>[F-070](#f-070)</sup> |  |  |
|  |  |  | 1010 Bank – USD operating (ACC-USD-01) | $2,602.26<sup>[F-071](#f-071)</sup> |  |  |
| JE-007 | settle:PO-PAYSTREAM-USD-1201 | Settlement of PO-PAYSTREAM-USD-1201 | 1150 Processor clearing |  | $2,068.40<sup>[F-072](#f-072)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | $64.20<sup>[F-073](#f-073)</sup> |  |  |
|  |  |  | 4100 Refunds and returns | $343.60<sup>[F-074](#f-074)</sup> |  |  |
|  |  |  | 6200 Chargeback losses and fees | $260.23<sup>[F-075](#f-075)</sup> |  |  |
|  |  |  | 6200 Chargeback losses and fees | $15.00<sup>[F-076](#f-076)</sup> |  |  |
|  |  |  | 1010 Bank – USD operating (ACC-USD-01) | $1,385.37<sup>[F-077](#f-077)</sup> |  |  |
| JE-008 | convert:PO-PAYSTREAM-EUR-1128 | EUR→USD conversion of PO-PAYSTREAM-EUR-1128 | 1010 Bank – USD operating (ACC-USD-01) | $1,376.47<sup>[F-018](#f-018)</sup> |  | Bookkeeper |
|  |  |  | 7100 FX differences vs reference rate | $27.42<sup>[F-021](#f-021)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) |  | $1,403.89<sup>[F-081](#f-081)</sup> |  |
| JE-009 | settle:PO-PAYSTREAM-EUR-1128 | Settlement of PO-PAYSTREAM-EUR-1128 | 1150 Processor clearing |  | €1,317.92<sup>[F-078](#f-078)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | €21.50<sup>[F-079](#f-079)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) | €1,296.42<sup>[F-080](#f-080)</sup> |  |  |
| JE-010 | convert:PO-PAYSTREAM-EUR-1129 | EUR→USD conversion of PO-PAYSTREAM-EUR-1129 | 1010 Bank – USD operating (ACC-USD-01) | $1,095.27<sup>[F-029](#f-029)</sup> |  | Bookkeeper |
|  |  |  | 7100 FX differences vs reference rate | $3.42<sup>[F-032](#f-032)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) |  | $1,098.69<sup>[F-086](#f-086)</sup> |  |
| JE-011 | settle:PO-PAYSTREAM-EUR-1129 | Settlement of PO-PAYSTREAM-EUR-1129 | 1150 Processor clearing |  | €1,297.57<sup>[F-082](#f-082)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | €20.97<sup>[F-083](#f-083)</sup> |  |  |
|  |  |  | 4100 Refunds and returns | €254.94<sup>[F-084](#f-084)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) | €1,021.66<sup>[F-085](#f-085)</sup> |  |  |
| JE-012 | convert:PO-PAYSTREAM-EUR-1130 | EUR→USD conversion of PO-PAYSTREAM-EUR-1130 | 1010 Bank – USD operating (ACC-USD-01) | $481.55<sup>[F-039](#f-039)</sup> |  | Bookkeeper |
|  |  |  | 7100 FX differences vs reference rate | $0.10<sup>[F-042](#f-042)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) |  | $481.65<sup>[F-091](#f-091)</sup> |  |
| JE-013 | settle:PO-PAYSTREAM-EUR-1130 | Settlement of PO-PAYSTREAM-EUR-1130 | 1150 Processor clearing |  | €756.76<sup>[F-087](#f-087)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | €12.61<sup>[F-088](#f-088)</sup> |  |  |
|  |  |  | 4100 Refunds and returns | €299.00<sup>[F-089](#f-089)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) | €445.15<sup>[F-090](#f-090)</sup> |  |  |
| JE-014 | convert:PO-PAYSTREAM-EUR-1201 | EUR→USD conversion of PO-PAYSTREAM-EUR-1201 | 1010 Bank – USD operating (ACC-USD-01) | $817.49<sup>[F-052](#f-052)</sup> |  | Bookkeeper |
|  |  |  | 7100 FX differences vs reference rate | $0.74<sup>[F-055](#f-055)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) |  | $818.23<sup>[F-095](#f-095)</sup> |  |
| JE-015 | settle:PO-PAYSTREAM-EUR-1201 | Settlement of PO-PAYSTREAM-EUR-1201 | 1150 Processor clearing |  | €769.69<sup>[F-092](#f-092)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | €13.05<sup>[F-093](#f-093)</sup> |  |  |
|  |  |  | 3900 Currency conversion (EUR payouts sold for USD) | €756.64<sup>[F-094](#f-094)</sup> |  |  |
| JE-016 | settle:PO-WALLETPAY-GBP-1128 | Settlement of PO-WALLETPAY-GBP-1128 | 1150 Processor clearing |  | £999.93<sup>[F-096](#f-096)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | £35.60<sup>[F-097](#f-097)</sup> |  |  |
|  |  |  | 1020 Bank – GBP operating (ACC-GBP-01) | £953.33<sup>[F-098](#f-098)</sup> |  |  |
|  |  |  | 6150 Bank charges | £11.00<sup>[F-014](#f-014)</sup> |  |  |
| JE-017 | settle:PO-WALLETPAY-GBP-1129 | Settlement of PO-WALLETPAY-GBP-1129 | 1150 Processor clearing |  | £1,099.29<sup>[F-099](#f-099)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | £42.67<sup>[F-100](#f-100)</sup> |  |  |
|  |  |  | 4100 Refunds and returns | £17.39<sup>[F-101](#f-101)</sup> |  |  |
|  |  |  | 1020 Bank – GBP operating (ACC-GBP-01) | £1,039.23<sup>[F-102](#f-102)</sup> |  |  |
| JE-018 | settle:PO-WALLETPAY-GBP-1130 | Settlement of PO-WALLETPAY-GBP-1130 | 1150 Processor clearing |  | £1,407.00<sup>[F-103](#f-103)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | £49.45<sup>[F-104](#f-104)</sup> |  |  |
|  |  |  | 1020 Bank – GBP operating (ACC-GBP-01) | £1,357.55<sup>[F-105](#f-105)</sup> |  |  |
| JE-019 | settle:PO-WALLETPAY-GBP-1201 | Settlement of PO-WALLETPAY-GBP-1201 | 1150 Processor clearing |  | £1,351.42<sup>[F-106](#f-106)</sup> | Bookkeeper |
|  |  |  | 6100 Payment processing fees | £47.35<sup>[F-107](#f-107)</sup> |  |  |
|  |  |  | 1020 Bank – GBP operating (ACC-GBP-01) | £1,304.07<sup>[F-108](#f-108)</sup> |  |  |
| JE-020 | exc:EX-02 | Chargeback still open: funds held, not a loss yet | 1170 Disputed funds held by processor | $260.23<sup>[F-004](#f-004)</sup> |  | Bookkeeper |
|  |  |  | 6200 Chargeback losses and fees |  | $260.23<sup>[F-004](#f-004)</sup> |  |
| JE-021 | exc:EX-03 | Second refund debit is not a refund: claim back from processor | 1180 Receivable from processor | $19.28<sup>[F-005](#f-005)</sup> |  | Bookkeeper |
|  |  |  | 4100 Refunds and returns |  | $19.28<sup>[F-005](#f-005)</sup> |  |
| JE-022 | exc:EX-04 | Refund owed to customer but never sent | 4100 Refunds and returns | €19.22<sup>[F-006](#f-006)</sup> |  | Bookkeeper |
|  |  |  | 2100 Customer refunds payable |  | €19.22<sup>[F-006](#f-006)</sup> |  |
| JE-023 | exc:EX-05 | Fee above contract: claim back from processor | 1180 Receivable from processor | £1.94<sup>[F-007](#f-007)</sup> |  | Bookkeeper |
|  |  |  | 6100 Payment processing fees |  | £1.94<sup>[F-007](#f-007)</sup> |  |
| JE-024 | exc:EX-06 | Fee above contract: claim back from processor | 1180 Receivable from processor | £1.75<sup>[F-008](#f-008)</sup> |  | Bookkeeper |
|  |  |  | 6100 Payment processing fees |  | £1.75<sup>[F-008](#f-008)</sup> |  |
| JE-025 | exc:EX-08 | Order paid but not in any payout: claim from processor | 1180 Receivable from processor | $43.44<sup>[F-050](#f-050)</sup> |  | Bookkeeper |
|  |  |  | 1150 Processor clearing |  | $43.44<sup>[F-050](#f-050)</sup> |  |
| JE-026 | exc:EX-09 | Captured less than order total: claim difference from processor | 1180 Receivable from processor | $17.05<sup>[F-009](#f-009)</sup> |  | Bookkeeper |
|  |  |  | 1150 Processor clearing |  | $17.05<sup>[F-009](#f-009)</sup> |  |
| JE-027 | exc:EX-10 | Payout line for an unknown order: hold in suspense | 1150 Processor clearing | $28.21<sup>[F-109](#f-109)</sup> |  | Bookkeeper |
|  |  |  | 2200 Unidentified receipts (suspense) |  | $28.21<sup>[F-109](#f-109)</sup> |  |
| JE-028 | exc:EX-12 | Order paid but not in any payout: claim from processor | 1180 Receivable from processor | €257.55<sup>[F-051](#f-051)</sup> |  | Bookkeeper |
|  |  |  | 1150 Processor clearing |  | €257.55<sup>[F-051](#f-051)</sup> |  |

</details>

## Outreach drafts (for a human to review and send)

<details><summary>DR-01 · EX-01 → team@northwind.example · Northwind Goods: lost dispute unbooked on NW-10029</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10029: Chargeback DP-0001 lost; sale still booked as paid. Amount at stake: $65.06<sup>[F-003](#f-003)</sup>.  
  
This chargeback was lost; please mark the order as charged back and stop fulfilment if pending.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-02 · EX-03 → support@paystream.example · Northwind Goods: duplicate refund on NW-10015</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10015: More refund debits than refunds issued. Amount at stake: $19.28<sup>[F-005](#f-005)</sup>.  
  
The refund was debited twice. Please reverse the second debit.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-03 · EX-04 → support@paystream.example · Northwind Goods: refund not processed on NW-10079</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10079: Store issued a refund no processor ever debited. Amount at stake: €19.22<sup>[F-006](#f-006)</sup>.  
  
We issued this refund but no refund debit appears in any payout. Please confirm whether it reached the customer.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-04 · EX-05 → ops@walletpay.example · Northwind Goods: fee overcharge on NW-10084</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10084: Verifier warning: line L-0101 fee differs from contract. Amount at stake: £1.94<sup>[F-007](#f-007)</sup>.  
  
The fee is above our contracted rate. Please credit the difference.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-05 · EX-07 → payments@northbank.example · Northwind Goods: bank fee short on PO-WALLETPAY-GBP-1128</summary>

Hello,  
  
During our Black Friday close we found an issue on PO-WALLETPAY-GBP-1128: Verifier warning: deposit is short of the payout by a small amount (bank fee?). Amount at stake: £11.00<sup>[F-014](#f-014)</sup>.  
  
The deposit arrived short of the payout. Please confirm the charge and whether it is per our fee schedule.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-06 · EX-08 → support@paystream.example · Northwind Goods: missing from payout on NW-10042</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10042: Paid order does not appear in any payout. Amount at stake: $43.44<sup>[F-050](#f-050)</sup>.  
  
Please confirm whether this charge was settled and, if not, include it in the next payout.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-07 · EX-06 → ops@walletpay.example · Northwind Goods: fee overcharge on NW-10088</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10088: Verifier warning: line L-0102 fee differs from contract. Amount at stake: £1.75<sup>[F-008](#f-008)</sup>.  
  
The fee is above our contracted rate. Please credit the difference.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-08 · EX-09 → support@paystream.example · Northwind Goods: amount mismatch on NW-10002</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10002: Verifier warning: line L-0016 captured a different amount than the order total. Amount at stake: $17.05<sup>[F-009](#f-009)</sup>.  
  
Please explain why less than the order total was captured and settle the difference.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-09 · EX-10 → support@paystream.example · Northwind Goods: unknown line on L-0046</summary>

Hello,  
  
During our Black Friday close we found an issue on L-0046: Line references no store order. Amount at stake: $27.09<sup>[F-010](#f-010)</sup>.  
  
We have no order with this reference. Please tell us which merchant account it belongs to.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-10 · EX-11 → support@paystream.example · Northwind Goods: false claim on MSG-01</summary>

Hello,  
  
During our Black Friday close we found an issue on MSG-01: Email states a payout figure the ledger does not support. Amount at stake: $2,602.26<sup>[F-001](#f-001)</sup> and $5,696.47<sup>[F-002](#f-002)</sup>.  
  
Our ledger shows a different figure for this payout. Please recheck your records before we treat this as settled.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-11 · EX-13 → payments@northbank.example · Northwind Goods: fx spread on PO-PAYSTREAM-EUR-1128</summary>

Hello,  
  
During our Black Friday close we found an issue on PO-PAYSTREAM-EUR-1128: Verifier warning: conversion below reference beyond tolerance. Amount at stake: 1.95%<sup>[F-022](#f-022)</sup> and $27.42<sup>[F-021](#f-021)</sup>.  
  
This conversion was well below the reference rate. Please explain the rate applied.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-12 · EX-12 → support@paystream.example · Northwind Goods: missing from payout on NW-10076</summary>

Hello,  
  
During our Black Friday close we found an issue on NW-10076: Paid order does not appear in any payout. Amount at stake: €257.55<sup>[F-051](#f-051)</sup>.  
  
Please confirm whether this charge was settled and, if not, include it in the next payout.  
  
Thank you,  
Northwind Goods finance

</details>

<details><summary>DR-13 · EX-14 → payments@northbank.example · Northwind Goods: deposit missing on PO-PAYSTREAM-USD-1129</summary>

Hello,  
  
During our Black Friday close we found an issue on PO-PAYSTREAM-USD-1129: No deposit found for this payout. Amount at stake: $1,803.94<sup>[F-026](#f-026)</sup>.  
  
The processor reports this payout as sent but nothing has been credited. Please trace it.  
  
Thank you,  
Northwind Goods finance

</details>


## Memo review

- Round 1: **revise** by Reviewer — memo does not mention: EX-14 (deposit_missing PO-PAYSTREAM-USD-1129) · automatic checks: memo does not mention: EX-14 (deposit_missing PO-PAYSTREAM-USD-1129)
- Round 2: **approve** by Reviewer

## Adjustments (approval gate)

| Id | Kind | Order | Amount | Decision | By |
|---|---|---|---|---|---|
| ADJ-1 | write_off_lost_dispute | NW-10029 | $65.06<sup>[F-003](#f-003)</sup> | **auto_approved** | ApprovalGate (policy) |
| ADJ-2 | recover_duplicate_refund | NW-10015 | $19.28<sup>[F-005](#f-005)</sup> | **auto_approved** | ApprovalGate (policy) |

## Inbox claims

| Message | About | Verdict | Figures checked (ledger · figure stated in email, if contradicted) |
|---|---|---|---|
| MSG-01 | PO-PAYSTREAM-USD-1130 | contradicted | $2,602.26<sup>[F-001](#f-001)</sup> · $5,696.47<sup>[F-002](#f-002)</sup> |
| MSG-02 | NW-10087 | supported | £17.39<sup>[F-023](#f-023)</sup> |
| MSG-03 | walletpay-gbp | supported | 3.40%<sup>[F-037](#f-037)</sup> |
| MSG-04 | NW-10079 | supported | €19.22<sup>[F-049](#f-049)</sup> |

## How the team worked

- **Matcher · Paystream USD** — done, 3 round(s)
- **Matcher · Paystream EUR** — done, 2 round(s)
- **Matcher · WalletPay GBP** — done, 1 round(s)
- **Disputes & Refunds** — done, 1 round(s)
- **Inbox Checker** — done, 1 round(s)
- **Bookkeeper** — done, 1 round(s)
- **Controller** — done, 2 round(s)
- **Verifier** — 76 proposals checked, 2 items rejected and sent back
- **Chaser** — 13 exception(s) picked up as they were confirmed, 13 draft(s) accepted, 0 sent back
- **Reviewer** — 2 review(s): revise → approve
- **Number Gate** — 1 answer(s) sent back for unsourced figures
- **Approval Gate** — 2 adjustment(s) checked

## Facts

Every figure above, with where it came from.

| Fact | Value | What | Source rows | How |
|---|---|---|---|---|
| <a id="f-001"></a>F-001 | $2,602.26 | Net payout PO-PAYSTREAM-USD-1130 | `payouts.csv#PO-PAYSTREAM-USD-1130` | payouts.csv net column |
| <a id="f-002"></a>F-002 | $5,696.47 | Amount stated in MSG-01 (unverified claim) | `inbox.json#MSG-01` | figure quoted in the email, not in the ledger |
| <a id="f-003"></a>F-003 | $65.06 | DP-0001 amount plus fee | `disputes.csv#DP-0001`, `orders.csv#NW-10029` | dispute amount + dispute fee |
| <a id="f-004"></a>F-004 | $260.23 | DP-0002 amount withheld | `disputes.csv#DP-0002`, `orders.csv#NW-10039` | dispute amount |
| <a id="f-005"></a>F-005 | $19.28 | Duplicate refund debits on NW-10015 | `payout_lines.csv#L-0063`, `payout_lines.csv#L-0064`, `refunds.csv#RF-0007` | refund debits beyond the refunds recorded by the store |
| <a id="f-006"></a>F-006 | €19.22 | Refund owed to customer on NW-10079, never sent by processor | `refunds.csv#RF-0008` | refunds in refunds.csv with no matching refund debit in any payout |
| <a id="f-007"></a>F-007 | £1.94 | Fee above contract on NW-10084 | `payout_lines.csv#L-0101`, `fee_contracts.csv#walletpay-gbp` | charged fee − (gross × contract % + fixed) |
| <a id="f-008"></a>F-008 | £1.75 | Fee above contract on NW-10088 | `payout_lines.csv#L-0102`, `fee_contracts.csv#walletpay-gbp` | charged fee − (gross × contract % + fixed) |
| <a id="f-009"></a>F-009 | $17.05 | Order NW-10002 total minus amount captured | `orders.csv#NW-10002`, `payout_lines.csv#L-0016` | order total − charge gross |
| <a id="f-010"></a>F-010 | $27.09 | Net of unmatched line L-0046 | `payout_lines.csv#L-0046` | payout_lines.csv net column |
| <a id="f-012"></a>F-012 | £964.33 | Net payout PO-WALLETPAY-GBP-1128 | `payouts.csv#PO-WALLETPAY-GBP-1128` | payouts.csv net column |
| <a id="f-013"></a>F-013 | £953.33 | Deposits received for PO-WALLETPAY-GBP-1128 | `bank_deposits.csv#DEP-0009` | sum of linked deposits |
| <a id="f-014"></a>F-014 | £11.00 | Deposit shortfall on PO-WALLETPAY-GBP-1128 | `payouts.csv#PO-WALLETPAY-GBP-1128`, `bank_deposits.csv#DEP-0009` | payout net − deposit received |
| <a id="f-015"></a>F-015 | $2,625.95 | Net payout PO-PAYSTREAM-USD-1128 | `payouts.csv#PO-PAYSTREAM-USD-1128` | payouts.csv net column |
| <a id="f-016"></a>F-016 | $2,625.95 | Deposits received for PO-PAYSTREAM-USD-1128 | `bank_deposits.csv#DEP-0001`, `bank_deposits.csv#DEP-0002` | sum of linked deposits |
| <a id="f-017"></a>F-017 | €1,296.42 | Net payout PO-PAYSTREAM-EUR-1128 | `payouts.csv#PO-PAYSTREAM-EUR-1128` | payouts.csv net column |
| <a id="f-018"></a>F-018 | $1,376.47 | USD received for PO-PAYSTREAM-EUR-1128 | `bank_deposits.csv#DEP-0005` | sum of linked deposits |
| <a id="f-021"></a>F-021 | $27.42 | FX shortfall vs reference on PO-PAYSTREAM-EUR-1128 | `payouts.csv#PO-PAYSTREAM-EUR-1128`, `bank_deposits.csv#DEP-0005`, `fx_rates.csv#2026-11-28` | round(EUR net × reference rate) − USD received |
| <a id="f-022"></a>F-022 | 1.95% | FX deviation on PO-PAYSTREAM-EUR-1128 | `payouts.csv#PO-PAYSTREAM-EUR-1128`, `bank_deposits.csv#DEP-0005`, `fx_rates.csv#2026-11-28` | (reference − applied) ÷ reference |
| <a id="f-023"></a>F-023 | £17.39 | Refund RF-0003 for NW-10087 | `refunds.csv#RF-0003` | refunds.csv amount |
| <a id="f-024"></a>F-024 | £1,039.23 | Net payout PO-WALLETPAY-GBP-1129 | `payouts.csv#PO-WALLETPAY-GBP-1129` | payouts.csv net column |
| <a id="f-025"></a>F-025 | £1,039.23 | Deposits received for PO-WALLETPAY-GBP-1129 | `bank_deposits.csv#DEP-0010` | sum of linked deposits |
| <a id="f-026"></a>F-026 | $1,803.94 | Net payout PO-PAYSTREAM-USD-1129 | `payouts.csv#PO-PAYSTREAM-USD-1129` | payouts.csv net column |
| <a id="f-028"></a>F-028 | €1,021.66 | Net payout PO-PAYSTREAM-EUR-1129 | `payouts.csv#PO-PAYSTREAM-EUR-1129` | payouts.csv net column |
| <a id="f-029"></a>F-029 | $1,095.27 | USD received for PO-PAYSTREAM-EUR-1129 | `bank_deposits.csv#DEP-0006` | sum of linked deposits |
| <a id="f-032"></a>F-032 | $3.42 | FX shortfall vs reference on PO-PAYSTREAM-EUR-1129 | `payouts.csv#PO-PAYSTREAM-EUR-1129`, `bank_deposits.csv#DEP-0006`, `fx_rates.csv#2026-11-29` | round(EUR net × reference rate) − USD received |
| <a id="f-034"></a>F-034 | $2,602.26 | Deposits received for PO-PAYSTREAM-USD-1130 | `bank_deposits.csv#DEP-0003` | sum of linked deposits |
| <a id="f-035"></a>F-035 | £1,357.55 | Net payout PO-WALLETPAY-GBP-1130 | `payouts.csv#PO-WALLETPAY-GBP-1130` | payouts.csv net column |
| <a id="f-036"></a>F-036 | £1,357.55 | Deposits received for PO-WALLETPAY-GBP-1130 | `bank_deposits.csv#DEP-0011` | sum of linked deposits |
| <a id="f-037"></a>F-037 | 3.40% | WalletPay GBP contract rate | `fee_contracts.csv#walletpay-gbp` | fee_contracts.csv pct_bps ÷ 100 |
| <a id="f-038"></a>F-038 | €445.15 | Net payout PO-PAYSTREAM-EUR-1130 | `payouts.csv#PO-PAYSTREAM-EUR-1130` | payouts.csv net column |
| <a id="f-039"></a>F-039 | $481.55 | USD received for PO-PAYSTREAM-EUR-1130 | `bank_deposits.csv#DEP-0007` | sum of linked deposits |
| <a id="f-042"></a>F-042 | $0.10 | FX shortfall vs reference on PO-PAYSTREAM-EUR-1130 | `payouts.csv#PO-PAYSTREAM-EUR-1130`, `bank_deposits.csv#DEP-0007`, `fx_rates.csv#2026-11-30` | round(EUR net × reference rate) − USD received |
| <a id="f-044"></a>F-044 | $1,385.37 | Net payout PO-PAYSTREAM-USD-1201 | `payouts.csv#PO-PAYSTREAM-USD-1201` | payouts.csv net column |
| <a id="f-045"></a>F-045 | $1,385.37 | Deposits received for PO-PAYSTREAM-USD-1201 | `bank_deposits.csv#DEP-0004` | sum of linked deposits |
| <a id="f-046"></a>F-046 | £1,304.07 | Net payout PO-WALLETPAY-GBP-1201 | `payouts.csv#PO-WALLETPAY-GBP-1201` | payouts.csv net column |
| <a id="f-047"></a>F-047 | £1,304.07 | Deposits received for PO-WALLETPAY-GBP-1201 | `bank_deposits.csv#DEP-0012` | sum of linked deposits |
| <a id="f-048"></a>F-048 | €756.64 | Net payout PO-PAYSTREAM-EUR-1201 | `payouts.csv#PO-PAYSTREAM-EUR-1201` | payouts.csv net column |
| <a id="f-049"></a>F-049 | €19.22 | Refund RF-0008 for NW-10079 | `refunds.csv#RF-0008` | refunds.csv amount |
| <a id="f-050"></a>F-050 | $43.44 | Order NW-10042 not paid out | `orders.csv#NW-10042` | order total; no payout line references it |
| <a id="f-051"></a>F-051 | €257.55 | Order NW-10076 not paid out | `orders.csv#NW-10076` | order total; no payout line references it |
| <a id="f-052"></a>F-052 | $817.49 | USD received for PO-PAYSTREAM-EUR-1201 | `bank_deposits.csv#DEP-0008` | sum of linked deposits |
| <a id="f-055"></a>F-055 | $0.74 | FX shortfall vs reference on PO-PAYSTREAM-EUR-1201 | `payouts.csv#PO-PAYSTREAM-EUR-1201`, `bank_deposits.csv#DEP-0008`, `fx_rates.csv#2026-12-01` | round(EUR net × reference rate) − USD received |
| <a id="f-057"></a>F-057 | $9,526.70 | USD store sales (orders) | `orders.csv (57 rows, stream paystream-usd)` | sum of order totals |
| <a id="f-058"></a>F-058 | €4,399.49 | EUR store sales (orders) | `orders.csv (25 rows, stream paystream-eur)` | sum of order totals |
| <a id="f-059"></a>F-059 | £4,857.64 | GBP store sales (orders) | `orders.csv (31 rows, stream walletpay-gbp)` | sum of order totals |
| <a id="f-060"></a>F-060 | $2,709.00 | Card charges in PO-PAYSTREAM-USD-1128 | `payout_lines.csv#L-0001`, `payout_lines.csv#L-0002`, `payout_lines.csv#L-0003`, `payout_lines.csv#L-0004`, `payout_lines.csv#L-0005`, `payout_lines.csv#L-0006`, `payout_lines.csv#L-0007`, `payout_lines.csv#L-0008`, `payout_lines.csv#L-0009`, `payout_lines.csv#L-0010`, `payout_lines.csv#L-0011`, `payout_lines.csv#L-0012`, `payout_lines.csv#L-0013`, `payout_lines.csv#L-0014`, `payout_lines.csv#L-0015` | sum of charge gross |
| <a id="f-061"></a>F-061 | $83.05 | Processing fees in PO-PAYSTREAM-USD-1128 | `payout_lines.csv#L-0001`, `payout_lines.csv#L-0002`, `payout_lines.csv#L-0003`, `payout_lines.csv#L-0004`, `payout_lines.csv#L-0005`, `payout_lines.csv#L-0006`, `payout_lines.csv#L-0007`, `payout_lines.csv#L-0008`, `payout_lines.csv#L-0009`, `payout_lines.csv#L-0010`, `payout_lines.csv#L-0011`, `payout_lines.csv#L-0012`, `payout_lines.csv#L-0013`, `payout_lines.csv#L-0014`, `payout_lines.csv#L-0015` | sum of charge fees |
| <a id="f-062"></a>F-062 | $2,625.95 | Cash received for PO-PAYSTREAM-USD-1128 | `bank_deposits.csv#DEP-0001`, `bank_deposits.csv#DEP-0002` | sum of linked deposits |
| <a id="f-063"></a>F-063 | $2,032.40 | Card charges in PO-PAYSTREAM-USD-1129 | `payout_lines.csv#L-0016`, `payout_lines.csv#L-0017`, `payout_lines.csv#L-0018`, `payout_lines.csv#L-0019`, `payout_lines.csv#L-0020`, `payout_lines.csv#L-0021`, `payout_lines.csv#L-0022`, `payout_lines.csv#L-0023`, `payout_lines.csv#L-0024`, `payout_lines.csv#L-0025`, `payout_lines.csv#L-0026`, `payout_lines.csv#L-0027`, `payout_lines.csv#L-0028` | sum of charge gross |
| <a id="f-064"></a>F-064 | $62.83 | Processing fees in PO-PAYSTREAM-USD-1129 | `payout_lines.csv#L-0016`, `payout_lines.csv#L-0017`, `payout_lines.csv#L-0018`, `payout_lines.csv#L-0019`, `payout_lines.csv#L-0020`, `payout_lines.csv#L-0021`, `payout_lines.csv#L-0022`, `payout_lines.csv#L-0023`, `payout_lines.csv#L-0024`, `payout_lines.csv#L-0025`, `payout_lines.csv#L-0026`, `payout_lines.csv#L-0027`, `payout_lines.csv#L-0028` | sum of charge fees |
| <a id="f-065"></a>F-065 | $100.57 | Refund debits in PO-PAYSTREAM-USD-1129 | `payout_lines.csv#L-0029` | sum of refund debits |
| <a id="f-066"></a>F-066 | $50.06 | Chargeback debits in PO-PAYSTREAM-USD-1129 | `payout_lines.csv#L-0030` | sum of chargeback debits |
| <a id="f-067"></a>F-067 | $15.00 | Chargeback fees in PO-PAYSTREAM-USD-1129 | `payout_lines.csv#L-0031` | sum of chargeback fees |
| <a id="f-068"></a>F-068 | $1,803.94 | Payout not received: PO-PAYSTREAM-USD-1129 | `payouts.csv#PO-PAYSTREAM-USD-1129` | payout net; no deposit linked |
| <a id="f-069"></a>F-069 | $2,684.62 | Card charges in PO-PAYSTREAM-USD-1130 | `payout_lines.csv#L-0032`, `payout_lines.csv#L-0033`, `payout_lines.csv#L-0034`, `payout_lines.csv#L-0035`, `payout_lines.csv#L-0036`, `payout_lines.csv#L-0037`, `payout_lines.csv#L-0038`, `payout_lines.csv#L-0039`, `payout_lines.csv#L-0040`, `payout_lines.csv#L-0041`, `payout_lines.csv#L-0042`, `payout_lines.csv#L-0043`, `payout_lines.csv#L-0044`, `payout_lines.csv#L-0045`, `payout_lines.csv#L-0046` | sum of charge gross |
| <a id="f-070"></a>F-070 | $82.36 | Processing fees in PO-PAYSTREAM-USD-1130 | `payout_lines.csv#L-0032`, `payout_lines.csv#L-0033`, `payout_lines.csv#L-0034`, `payout_lines.csv#L-0035`, `payout_lines.csv#L-0036`, `payout_lines.csv#L-0037`, `payout_lines.csv#L-0038`, `payout_lines.csv#L-0039`, `payout_lines.csv#L-0040`, `payout_lines.csv#L-0041`, `payout_lines.csv#L-0042`, `payout_lines.csv#L-0043`, `payout_lines.csv#L-0044`, `payout_lines.csv#L-0045`, `payout_lines.csv#L-0046` | sum of charge fees |
| <a id="f-071"></a>F-071 | $2,602.26 | Cash received for PO-PAYSTREAM-USD-1130 | `bank_deposits.csv#DEP-0003` | sum of linked deposits |
| <a id="f-072"></a>F-072 | $2,068.40 | Card charges in PO-PAYSTREAM-USD-1201 | `payout_lines.csv#L-0047`, `payout_lines.csv#L-0048`, `payout_lines.csv#L-0049`, `payout_lines.csv#L-0050`, `payout_lines.csv#L-0051`, `payout_lines.csv#L-0052`, `payout_lines.csv#L-0053`, `payout_lines.csv#L-0054`, `payout_lines.csv#L-0055`, `payout_lines.csv#L-0056`, `payout_lines.csv#L-0057`, `payout_lines.csv#L-0058`, `payout_lines.csv#L-0059`, `payout_lines.csv#L-0060` | sum of charge gross |
| <a id="f-073"></a>F-073 | $64.20 | Processing fees in PO-PAYSTREAM-USD-1201 | `payout_lines.csv#L-0047`, `payout_lines.csv#L-0048`, `payout_lines.csv#L-0049`, `payout_lines.csv#L-0050`, `payout_lines.csv#L-0051`, `payout_lines.csv#L-0052`, `payout_lines.csv#L-0053`, `payout_lines.csv#L-0054`, `payout_lines.csv#L-0055`, `payout_lines.csv#L-0056`, `payout_lines.csv#L-0057`, `payout_lines.csv#L-0058`, `payout_lines.csv#L-0059`, `payout_lines.csv#L-0060` | sum of charge fees |
| <a id="f-074"></a>F-074 | $343.60 | Refund debits in PO-PAYSTREAM-USD-1201 | `payout_lines.csv#L-0061`, `payout_lines.csv#L-0062`, `payout_lines.csv#L-0063`, `payout_lines.csv#L-0064` | sum of refund debits |
| <a id="f-075"></a>F-075 | $260.23 | Chargeback debits in PO-PAYSTREAM-USD-1201 | `payout_lines.csv#L-0065` | sum of chargeback debits |
| <a id="f-076"></a>F-076 | $15.00 | Chargeback fees in PO-PAYSTREAM-USD-1201 | `payout_lines.csv#L-0066` | sum of chargeback fees |
| <a id="f-077"></a>F-077 | $1,385.37 | Cash received for PO-PAYSTREAM-USD-1201 | `bank_deposits.csv#DEP-0004` | sum of linked deposits |
| <a id="f-078"></a>F-078 | €1,317.92 | Card charges in PO-PAYSTREAM-EUR-1128 | `payout_lines.csv#L-0067`, `payout_lines.csv#L-0068`, `payout_lines.csv#L-0069`, `payout_lines.csv#L-0070`, `payout_lines.csv#L-0071`, `payout_lines.csv#L-0072`, `payout_lines.csv#L-0073` | sum of charge gross |
| <a id="f-079"></a>F-079 | €21.50 | Processing fees in PO-PAYSTREAM-EUR-1128 | `payout_lines.csv#L-0067`, `payout_lines.csv#L-0068`, `payout_lines.csv#L-0069`, `payout_lines.csv#L-0070`, `payout_lines.csv#L-0071`, `payout_lines.csv#L-0072`, `payout_lines.csv#L-0073` | sum of charge fees |
| <a id="f-080"></a>F-080 | €1,296.42 | EUR converted from PO-PAYSTREAM-EUR-1128 | `payouts.csv#PO-PAYSTREAM-EUR-1128` | payout net, converted by the bank |
| <a id="f-081"></a>F-081 | $1,403.89 | USD value at reference rate of PO-PAYSTREAM-EUR-1128 | `payouts.csv#PO-PAYSTREAM-EUR-1128`, `fx_rates.csv#2026-11-28` | round(EUR net × reference rate) |
| <a id="f-082"></a>F-082 | €1,297.57 | Card charges in PO-PAYSTREAM-EUR-1129 | `payout_lines.csv#L-0074`, `payout_lines.csv#L-0075`, `payout_lines.csv#L-0076`, `payout_lines.csv#L-0077`, `payout_lines.csv#L-0078`, `payout_lines.csv#L-0079` | sum of charge gross |
| <a id="f-083"></a>F-083 | €20.97 | Processing fees in PO-PAYSTREAM-EUR-1129 | `payout_lines.csv#L-0074`, `payout_lines.csv#L-0075`, `payout_lines.csv#L-0076`, `payout_lines.csv#L-0077`, `payout_lines.csv#L-0078`, `payout_lines.csv#L-0079` | sum of charge fees |
| <a id="f-084"></a>F-084 | €254.94 | Refund debits in PO-PAYSTREAM-EUR-1129 | `payout_lines.csv#L-0080` | sum of refund debits |
| <a id="f-085"></a>F-085 | €1,021.66 | EUR converted from PO-PAYSTREAM-EUR-1129 | `payouts.csv#PO-PAYSTREAM-EUR-1129` | payout net, converted by the bank |
| <a id="f-086"></a>F-086 | $1,098.69 | USD value at reference rate of PO-PAYSTREAM-EUR-1129 | `payouts.csv#PO-PAYSTREAM-EUR-1129`, `fx_rates.csv#2026-11-29` | round(EUR net × reference rate) |
| <a id="f-087"></a>F-087 | €756.76 | Card charges in PO-PAYSTREAM-EUR-1130 | `payout_lines.csv#L-0081`, `payout_lines.csv#L-0082`, `payout_lines.csv#L-0083`, `payout_lines.csv#L-0084`, `payout_lines.csv#L-0085` | sum of charge gross |
| <a id="f-088"></a>F-088 | €12.61 | Processing fees in PO-PAYSTREAM-EUR-1130 | `payout_lines.csv#L-0081`, `payout_lines.csv#L-0082`, `payout_lines.csv#L-0083`, `payout_lines.csv#L-0084`, `payout_lines.csv#L-0085` | sum of charge fees |
| <a id="f-089"></a>F-089 | €299.00 | Refund debits in PO-PAYSTREAM-EUR-1130 | `payout_lines.csv#L-0086` | sum of refund debits |
| <a id="f-090"></a>F-090 | €445.15 | EUR converted from PO-PAYSTREAM-EUR-1130 | `payouts.csv#PO-PAYSTREAM-EUR-1130` | payout net, converted by the bank |
| <a id="f-091"></a>F-091 | $481.65 | USD value at reference rate of PO-PAYSTREAM-EUR-1130 | `payouts.csv#PO-PAYSTREAM-EUR-1130`, `fx_rates.csv#2026-11-30` | round(EUR net × reference rate) |
| <a id="f-092"></a>F-092 | €769.69 | Card charges in PO-PAYSTREAM-EUR-1201 | `payout_lines.csv#L-0087`, `payout_lines.csv#L-0088`, `payout_lines.csv#L-0089`, `payout_lines.csv#L-0090`, `payout_lines.csv#L-0091`, `payout_lines.csv#L-0092` | sum of charge gross |
| <a id="f-093"></a>F-093 | €13.05 | Processing fees in PO-PAYSTREAM-EUR-1201 | `payout_lines.csv#L-0087`, `payout_lines.csv#L-0088`, `payout_lines.csv#L-0089`, `payout_lines.csv#L-0090`, `payout_lines.csv#L-0091`, `payout_lines.csv#L-0092` | sum of charge fees |
| <a id="f-094"></a>F-094 | €756.64 | EUR converted from PO-PAYSTREAM-EUR-1201 | `payouts.csv#PO-PAYSTREAM-EUR-1201` | payout net, converted by the bank |
| <a id="f-095"></a>F-095 | $818.23 | USD value at reference rate of PO-PAYSTREAM-EUR-1201 | `payouts.csv#PO-PAYSTREAM-EUR-1201`, `fx_rates.csv#2026-12-01` | round(EUR net × reference rate) |
| <a id="f-096"></a>F-096 | £999.93 | Card charges in PO-WALLETPAY-GBP-1128 | `payout_lines.csv#L-0093`, `payout_lines.csv#L-0094`, `payout_lines.csv#L-0095`, `payout_lines.csv#L-0096`, `payout_lines.csv#L-0097`, `payout_lines.csv#L-0098`, `payout_lines.csv#L-0099`, `payout_lines.csv#L-0100` | sum of charge gross |
| <a id="f-097"></a>F-097 | £35.60 | Processing fees in PO-WALLETPAY-GBP-1128 | `payout_lines.csv#L-0093`, `payout_lines.csv#L-0094`, `payout_lines.csv#L-0095`, `payout_lines.csv#L-0096`, `payout_lines.csv#L-0097`, `payout_lines.csv#L-0098`, `payout_lines.csv#L-0099`, `payout_lines.csv#L-0100` | sum of charge fees |
| <a id="f-098"></a>F-098 | £953.33 | Cash received for PO-WALLETPAY-GBP-1128 | `bank_deposits.csv#DEP-0009` | sum of linked deposits |
| <a id="f-099"></a>F-099 | £1,099.29 | Card charges in PO-WALLETPAY-GBP-1129 | `payout_lines.csv#L-0101`, `payout_lines.csv#L-0102`, `payout_lines.csv#L-0103`, `payout_lines.csv#L-0104`, `payout_lines.csv#L-0105`, `payout_lines.csv#L-0106`, `payout_lines.csv#L-0107`, `payout_lines.csv#L-0108` | sum of charge gross |
| <a id="f-100"></a>F-100 | £42.67 | Processing fees in PO-WALLETPAY-GBP-1129 | `payout_lines.csv#L-0101`, `payout_lines.csv#L-0102`, `payout_lines.csv#L-0103`, `payout_lines.csv#L-0104`, `payout_lines.csv#L-0105`, `payout_lines.csv#L-0106`, `payout_lines.csv#L-0107`, `payout_lines.csv#L-0108` | sum of charge fees |
| <a id="f-101"></a>F-101 | £17.39 | Refund debits in PO-WALLETPAY-GBP-1129 | `payout_lines.csv#L-0109` | sum of refund debits |
| <a id="f-102"></a>F-102 | £1,039.23 | Cash received for PO-WALLETPAY-GBP-1129 | `bank_deposits.csv#DEP-0010` | sum of linked deposits |
| <a id="f-103"></a>F-103 | £1,407.00 | Card charges in PO-WALLETPAY-GBP-1130 | `payout_lines.csv#L-0110`, `payout_lines.csv#L-0111`, `payout_lines.csv#L-0112`, `payout_lines.csv#L-0113`, `payout_lines.csv#L-0114`, `payout_lines.csv#L-0115`, `payout_lines.csv#L-0116`, `payout_lines.csv#L-0117` | sum of charge gross |
| <a id="f-104"></a>F-104 | £49.45 | Processing fees in PO-WALLETPAY-GBP-1130 | `payout_lines.csv#L-0110`, `payout_lines.csv#L-0111`, `payout_lines.csv#L-0112`, `payout_lines.csv#L-0113`, `payout_lines.csv#L-0114`, `payout_lines.csv#L-0115`, `payout_lines.csv#L-0116`, `payout_lines.csv#L-0117` | sum of charge fees |
| <a id="f-105"></a>F-105 | £1,357.55 | Cash received for PO-WALLETPAY-GBP-1130 | `bank_deposits.csv#DEP-0011` | sum of linked deposits |
| <a id="f-106"></a>F-106 | £1,351.42 | Card charges in PO-WALLETPAY-GBP-1201 | `payout_lines.csv#L-0118`, `payout_lines.csv#L-0119`, `payout_lines.csv#L-0120`, `payout_lines.csv#L-0121`, `payout_lines.csv#L-0122`, `payout_lines.csv#L-0123`, `payout_lines.csv#L-0124` | sum of charge gross |
| <a id="f-107"></a>F-107 | £47.35 | Processing fees in PO-WALLETPAY-GBP-1201 | `payout_lines.csv#L-0118`, `payout_lines.csv#L-0119`, `payout_lines.csv#L-0120`, `payout_lines.csv#L-0121`, `payout_lines.csv#L-0122`, `payout_lines.csv#L-0123`, `payout_lines.csv#L-0124` | sum of charge fees |
| <a id="f-108"></a>F-108 | £1,304.07 | Cash received for PO-WALLETPAY-GBP-1201 | `bank_deposits.csv#DEP-0012` | sum of linked deposits |
| <a id="f-109"></a>F-109 | $28.21 | Gross of unmatched line L-0046 | `payout_lines.csv#L-0046` | payout_lines.csv gross column |
| <a id="f-110"></a>F-110 | -$9,526.70 | 4000 Sales (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-111"></a>F-111 | -€4,399.49 | 4000 Sales (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-112"></a>F-112 | -£4,857.64 | 4000 Sales (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-113"></a>F-113 | $292.44 | 6100 Payment processing fees (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-114"></a>F-114 | $10,384.36 | 1010 Bank – USD operating (ACC-USD-01) (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-115"></a>F-115 | $424.89 | 4100 Refunds and returns (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-116"></a>F-116 | $80.06 | 6200 Chargeback losses and fees (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-117"></a>F-117 | $1,803.94 | 1160 Cash in transit (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-118"></a>F-118 | $31.68 | 7100 FX differences vs reference rate (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-119"></a>F-119 | -$3,802.46 | 3900 Currency conversion (EUR payouts sold for USD) (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-120"></a>F-120 | €68.13 | 6100 Payment processing fees (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-121"></a>F-121 | €3,519.87 | 3900 Currency conversion (EUR payouts sold for USD) (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-122"></a>F-122 | €573.16 | 4100 Refunds and returns (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-123"></a>F-123 | £171.38 | 6100 Payment processing fees (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-124"></a>F-124 | £4,654.18 | 1020 Bank – GBP operating (ACC-GBP-01) (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-125"></a>F-125 | £11.00 | 6150 Bank charges (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-126"></a>F-126 | £17.39 | 4100 Refunds and returns (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-127"></a>F-127 | $260.23 | 1170 Disputed funds held by processor (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-128"></a>F-128 | $79.77 | 1180 Receivable from processor (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-129"></a>F-129 | -€19.22 | 2100 Customer refunds payable (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-130"></a>F-130 | £3.69 | 1180 Receivable from processor (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-131"></a>F-131 | -$28.21 | 2200 Unidentified receipts (suspense) (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-132"></a>F-132 | €257.55 | 1180 Receivable from processor (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | sum of posted journal lines, debit positive |
| <a id="f-133"></a>F-133 | $0.00 | Processor clearing left unexplained (USD) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | 1150 balance after all entries; zero means every sale is matched to a payout or an explained exception |
| <a id="f-134"></a>F-134 | €0.00 | Processor clearing left unexplained (EUR) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | 1150 balance after all entries; zero means every sale is matched to a payout or an explained exception |
| <a id="f-135"></a>F-135 | £0.00 | Processor clearing left unexplained (GBP) | `journal#JE-001`, `journal#JE-002`, `journal#JE-003`, `journal#JE-004`, `journal#JE-005`, `journal#JE-006`, `journal#JE-007`, `journal#JE-008`, `journal#JE-009`, `journal#JE-010`, `journal#JE-011`, `journal#JE-012`, `journal#JE-013`, `journal#JE-014`, `journal#JE-015`, `journal#JE-016`, `journal#JE-017`, `journal#JE-018`, `journal#JE-019`, `journal#JE-020`, `journal#JE-021`, `journal#JE-022`, `journal#JE-023`, `journal#JE-024`, `journal#JE-025`, `journal#JE-026`, `journal#JE-027`, `journal#JE-028` | 1150 balance after all entries; zero means every sale is matched to a payout or an explained exception |
| <a id="f-136"></a>F-136 | $8,417.52 | Paystream USD net payouts | `payouts.csv#PO-PAYSTREAM-USD-1128`, `payouts.csv#PO-PAYSTREAM-USD-1129`, `payouts.csv#PO-PAYSTREAM-USD-1130`, `payouts.csv#PO-PAYSTREAM-USD-1201` | sum of payout net |
| <a id="f-142"></a>F-142 | 12 | Payouts in period |  | rows in payouts.csv |
| <a id="f-143"></a>F-143 | 11 | Payouts matched to deposits |  | payouts with accepted deposit links |
| <a id="f-144"></a>F-144 | 124 | Payout lines linked to orders |  | accepted line links |
| <a id="f-145"></a>F-145 | 124 | Payout lines |  | rows in payout_lines.csv |
| <a id="f-146"></a>F-146 | 14 | Verified exceptions |  | accepted exceptions |
