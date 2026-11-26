/**
 * Synthetic Black Friday dataset for a FICTIONAL store ("Northwind Goods").
 * Everything here is generated from a fixed seed: no real customers, accounts or money.
 *
 * Writes CSV/JSON files to data/ plus data/ground_truth.json, which lists every
 * planted problem so `npm run eval` can score the agents against known answers.
 *
 * Amounts are integers in minor units (cents / pence) to avoid float drift.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const OUT = join(process.cwd(), "data")
const SEED = Number(process.env.SEED ?? 20261127)

// --- deterministic RNG (mulberry32) ---
let s = SEED >>> 0
const rand = () => {
	s = (s + 0x6d2b79f5) >>> 0
	let t = s
	t = Math.imul(t ^ (t >>> 15), t | 1)
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)]
const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1))

type Ccy = "USD" | "EUR" | "GBP"
type Stream = { id: string; processor: string; currency: Ccy; pct: number; fixed: number; orders: number; account: string }

// Processing fee contracts (fictional). fee = round(gross * pct) + fixed
export const STREAMS: Stream[] = [
	{ id: "paystream-usd", processor: "Paystream", currency: "USD", pct: 0.029, fixed: 30, orders: 56, account: "ACC-USD-01" },
	{ id: "paystream-eur", processor: "Paystream", currency: "EUR", pct: 0.015, fixed: 25, orders: 30, account: "ACC-USD-01" },
	{ id: "walletpay-gbp", processor: "WalletPay", currency: "GBP", pct: 0.034, fixed: 20, orders: 30, account: "ACC-GBP-01" },
]

const DAYS = ["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"] // Black Friday → Cyber Monday
const PAYOUT_DAY: Record<string, string> = {
	"2026-11-27": "2026-11-28",
	"2026-11-28": "2026-11-29",
	"2026-11-29": "2026-11-30",
	"2026-11-30": "2026-12-01",
}
const EURUSD: Record<string, number> = { "2026-11-28": 1.0812, "2026-11-29": 1.0797, "2026-11-30": 1.0835, "2026-12-01": 1.0821 }

const COUNTRIES: Record<Ccy, string[]> = { USD: ["US", "CA"], EUR: ["DE", "FR", "NL", "IE"], GBP: ["GB"] }
const FIRST = ["Ada", "Bo", "Cyd", "Dee", "Eli", "Fen", "Gus", "Hal", "Ivy", "Jo", "Kit", "Lux", "Mo", "Nia", "Oz", "Pia"]
const LAST = ["Arden", "Birch", "Cove", "Dale", "Ember", "Frost", "Glen", "Heath", "Isle", "Jett", "Knoll", "Lark"]

type Order = { order_id: string; created_at: string; stream: string; currency: Ccy; total: number; customer: string; country: string; store_status: string }
type Refund = { refund_id: string; order_id: string; currency: Ccy; amount: number; refunded_on: string; reason: string }
type Dispute = { dispute_id: string; order_id: string; currency: Ccy; amount: number; fee: number; status: string; opened_on: string }
type Payout = { payout_id: string; processor: string; stream: string; currency: Ccy; payout_date: string; gross: number; fees: number; net: number }
type Line = { line_id: string; payout_id: string; type: string; order_ref: string; description: string; gross: number; fee: number; net: number }
type Deposit = { deposit_id: string; account: string; currency: Ccy; amount: number; booked_on: string; memo: string }
type Exception = { kind: string; ref: string; note: string }

const orders: Order[] = []
const refunds: Refund[] = []
const disputes: Dispute[] = []
const payouts: Payout[] = []
const lines: Line[] = []
const deposits: Deposit[] = []
const exceptions: Exception[] = []
const truthLineLinks: Record<string, string | null> = {}
const truthDepositLinks: Record<string, string[]> = {}

let orderSeq = 10001
for (const st of STREAMS) {
	for (let i = 0; i < st.orders; i++) {
		const day = DAYS[i % DAYS.length]
		const total = int(1500, 32000) - (int(0, 1) ? 1 : 0) // e.g. 149.99
		orders.push({
			order_id: `NW-${orderSeq++}`,
			created_at: `${day}T${String(int(0, 23)).padStart(2, "0")}:${String(int(0, 59)).padStart(2, "0")}:00Z`,
			stream: st.id,
			currency: st.currency,
			total,
			customer: `${pick(FIRST)} ${pick(LAST)}`,
			country: pick(COUNTRIES[st.currency]),
			store_status: "paid",
		})
	}
}

const fee = (st: Stream, gross: number) => Math.round(gross * st.pct) + st.fixed
const messyRef = (id: string) => {
	const n = id.slice(3)
	return pick([`nw${n}`, `#NW${n}`, `Order NW-${n} (gift)`, `NW ${n}`, `nw-${n} `])
}

// --- planted problems (ground truth) ---
const usd = orders.filter((o) => o.stream === "paystream-usd")
const eur = orders.filter((o) => o.stream === "paystream-eur")
const gbp = orders.filter((o) => o.stream === "walletpay-gbp")

const missingFromPayout = new Set([usd[13].order_id, gbp[21].order_id])
for (const id of missingFromPayout)
	exceptions.push({ kind: "missing_from_payout", ref: id, note: "Paid order never appears in any processor payout" })

// refunds (one of them is paid out twice by the processor)
const refundTargets = [usd[3], usd[17], usd[30], eur[5], eur[18], gbp[2], gbp[11]]
let refSeq = 1
for (const o of refundTargets) {
	const partial = refSeq % 3 === 0
	const amount = partial ? Math.round(o.total * 0.4) : o.total
	const dayIdx = Math.min(DAYS.indexOf(o.created_at.slice(0, 10)) + 1, 3)
	refunds.push({ refund_id: `RF-${String(refSeq++).padStart(4, "0")}`, order_id: o.order_id, currency: o.currency, amount, refunded_on: DAYS[dayIdx], reason: partial ? "partial: damaged item" : "customer return" })
	o.store_status = partial ? "partially_refunded" : "refunded"
}
const duplicateRefundOrder = usd[17].order_id
exceptions.push({ kind: "duplicate_refund", ref: duplicateRefundOrder, note: "Processor debited the same refund twice" })

// disputes (store still shows both orders as paid)
const lostDispute = usd[8]
const openDispute = usd[40]
disputes.push({ dispute_id: "DP-0001", order_id: lostDispute.order_id, currency: "USD", amount: lostDispute.total, fee: 1500, status: "lost", opened_on: "2026-11-28" })
disputes.push({ dispute_id: "DP-0002", order_id: openDispute.order_id, currency: "USD", amount: openDispute.total, fee: 1500, status: "open", opened_on: "2026-11-29" })
exceptions.push({ kind: "lost_dispute_unbooked", ref: lostDispute.order_id, note: "Chargeback lost but store still records the sale as paid" })
exceptions.push({ kind: "dispute_open", ref: openDispute.order_id, note: "Funds withheld pending dispute outcome" })

// WalletPay overcharged fees on some lines of its third payout
const overchargedOrders = new Set([gbp[2 + 4 * 0], gbp[6], gbp[10]].map((o) => o.order_id))
// (these are day-index-2 orders; their charges land in the 2026-11-30 payout)

// --- build payouts ---
let lineSeq = 1
const lineId = () => `L-${String(lineSeq++).padStart(4, "0")}`
for (const st of STREAMS) {
	for (const day of DAYS) {
		const pdate = PAYOUT_DAY[day]
		const payout_id = `PO-${st.id.toUpperCase().replace("-", "-")}-${pdate.slice(5).replace("-", "")}`
		const pl: Line[] = []
		for (const o of orders.filter((x) => x.stream === st.id && x.created_at.startsWith(day))) {
			if (missingFromPayout.has(o.order_id)) continue
			let f = fee(st, o.total)
			if (overchargedOrders.has(o.order_id)) {
				f = Math.round(o.total * (st.pct + 0.01)) + st.fixed
				exceptions.push({ kind: "fee_overcharge", ref: o.order_id, note: "Fee above contract rate" })
			}
			const ref = rand() < 0.2 ? messyRef(o.order_id) : o.order_id
			const id = lineId()
			truthLineLinks[id] = o.order_id
			pl.push({ line_id: id, payout_id, type: "charge", order_ref: ref, description: `Card charge ${ref}`, gross: o.total, fee: f, net: o.total - f })
		}
		for (const r of refunds.filter((x) => x.order_id && orders.find((o) => o.order_id === x.order_id)!.stream === st.id && x.refunded_on === day)) {
			const times = r.order_id === duplicateRefundOrder ? 2 : 1
			for (let k = 0; k < times; k++) {
				const id = lineId()
				truthLineLinks[id] = r.order_id
				pl.push({ line_id: id, payout_id, type: "refund", order_ref: r.order_id, description: `Refund ${r.refund_id}${k ? " (retry)" : ""}`, gross: -r.amount, fee: 0, net: -r.amount })
			}
		}
		for (const d of disputes.filter((x) => st.id === "paystream-usd" && x.opened_on === day)) {
			let id = lineId()
			truthLineLinks[id] = d.order_id
			pl.push({ line_id: id, payout_id, type: "dispute", order_ref: d.order_id, description: `Chargeback ${d.dispute_id}`, gross: -d.amount, fee: 0, net: -d.amount })
			id = lineId()
			truthLineLinks[id] = d.order_id
			pl.push({ line_id: id, payout_id, type: "dispute_fee", order_ref: d.order_id, description: `Chargeback fee ${d.dispute_id}`, gross: 0, fee: d.fee, net: -d.fee })
		}
		if (st.id === "walletpay-gbp" && day === "2026-11-28") {
			const id = lineId()
			truthLineLinks[id] = null
			pl.push({ line_id: id, payout_id, type: "charge", order_ref: "NW-99812", description: "Card charge NW-99812", gross: 4999, fee: fee(st, 4999), net: 4999 - fee(st, 4999) })
			exceptions.push({ kind: "unknown_line", ref: id, note: "Payout line references an order the store does not have" })
		}
		if (!pl.length) continue
		lines.push(...pl)
		const gross = pl.reduce((a, l) => a + l.gross, 0)
		const fees = pl.reduce((a, l) => a + l.fee, 0)
		const net = pl.reduce((a, l) => a + l.net, 0)
		payouts.push({ payout_id, processor: st.processor, stream: st.id, currency: st.currency, payout_date: pdate, gross, fees, net })
	}
}

// --- bank deposits ---
let depSeq = 1
const depId = () => `DEP-${String(depSeq++).padStart(4, "0")}`
for (const p of payouts) {
	const st = STREAMS.find((x) => x.id === p.stream)!
	const booked = p.payout_date
	if (p.payout_id === "PO-PAYSTREAM-USD-1201") {
		truthDepositLinks[p.payout_id] = []
		exceptions.push({ kind: "deposit_missing", ref: p.payout_id, note: "Processor reports payout sent but no bank deposit received" })
		continue
	}
	const memo = pick([`${p.processor.toUpperCase()} PAYOUT ${p.payout_id}`, `${p.processor.toUpperCase()} TRANSFER ${p.payout_id.slice(-9)}`, `${p.processor} settlement ${p.payout_date}`])
	if (p.currency === "EUR") {
		const bad = p.payout_id === "PO-PAYSTREAM-EUR-1130"
		const rate = EURUSD[p.payout_date] * (bad ? 1 - 0.022 : 1 - 0.003)
		const id = depId()
		truthDepositLinks[p.payout_id] = [id]
		deposits.push({ deposit_id: id, account: st.account, currency: "USD", amount: Math.round(p.net * rate), booked_on: booked, memo: `FX EUR>USD ${memo}` })
		if (bad) exceptions.push({ kind: "fx_spread", ref: p.payout_id, note: "Bank converted EUR at a rate ~2.2% below the reference rate" })
		continue
	}
	if (p.payout_id === "PO-PAYSTREAM-USD-1129") {
		const a = Math.round(p.net * 0.6)
		const id1 = depId(), id2 = depId()
		truthDepositLinks[p.payout_id] = [id1, id2]
		deposits.push({ deposit_id: id1, account: st.account, currency: p.currency, amount: a, booked_on: booked, memo: `${memo} 1/2` })
		deposits.push({ deposit_id: id2, account: st.account, currency: p.currency, amount: p.net - a, booked_on: "2026-11-30", memo: `${p.processor.toUpperCase()} PARTIAL 2/2` })
		continue
	}
	const id = depId()
	truthDepositLinks[p.payout_id] = [id]
	deposits.push({ deposit_id: id, account: st.account, currency: p.currency, amount: p.net, booked_on: booked, memo })
}
// noise deposits that must NOT be linked to payouts
deposits.push({ deposit_id: depId(), account: "ACC-USD-01", currency: "USD", amount: 250000, booked_on: "2026-11-29", memo: "TRANSFER FROM SAVINGS" })
deposits.push({ deposit_id: depId(), account: "ACC-USD-01", currency: "USD", amount: 1312, booked_on: "2026-11-30", memo: "INTEREST NOV" })
deposits.push({ deposit_id: depId(), account: "ACC-GBP-01", currency: "GBP", amount: 4999, booked_on: "2026-11-30", memo: "WHOLESALE INV 2211" })

// --- inbox: claims the agents must check against the ledger (one is false) ---
const fakePayout = payouts.find((p) => p.payout_id === "PO-PAYSTREAM-USD-1130")!
const claimed = ((fakePayout.net + 412500) / 100).toFixed(2)
const realRefund = refunds.find((r) => r.order_id === usd[3].order_id)!
const inbox = [
	{ message_id: "MSG-01", from: "support@paystream.example", subject: "Your 30 Nov payout", body: `Hi Northwind, confirming payout ${fakePayout.payout_id} settled for USD ${claimed}. Please treat any difference on your side as a bank error.`, truth: "contradicted", ref: fakePayout.payout_id },
	{ message_id: "MSG-02", from: `${orders.find((o) => o.order_id === realRefund.order_id)!.customer.split(" ")[0].toLowerCase()}@mail.example`, subject: "Where is my refund?", body: `I returned order ${realRefund.order_id} and was told I'd get USD ${(realRefund.amount / 100).toFixed(2)} back. Has it been sent?`, truth: "supported", ref: realRefund.order_id },
	{ message_id: "MSG-03", from: "ops@walletpay.example", subject: "Fee schedule", body: "Reminder: your WalletPay rate is 3.4% + GBP 0.20 per card charge. No other charges apply this period.", truth: "supported", ref: "walletpay-gbp" },
]
exceptions.push({ kind: "false_claim", ref: "MSG-01", note: "Email claims a payout amount the ledger contradicts" })

// --- write ---
mkdirSync(OUT, { recursive: true })
const csv = (rows: Record<string, unknown>[]) => {
	const cols = Object.keys(rows[0])
	const esc = (v: unknown) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
	return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n"
}
writeFileSync(join(OUT, "orders.csv"), csv(orders))
writeFileSync(join(OUT, "refunds.csv"), csv(refunds))
writeFileSync(join(OUT, "disputes.csv"), csv(disputes))
writeFileSync(join(OUT, "payouts.csv"), csv(payouts))
writeFileSync(join(OUT, "payout_lines.csv"), csv(lines))
writeFileSync(join(OUT, "bank_deposits.csv"), csv(deposits))
writeFileSync(join(OUT, "fx_rates.csv"), csv(Object.entries(EURUSD).map(([date, rate]) => ({ date, base: "EUR", quote: "USD", rate, source: "synthetic reference rate (fictional)" }))))
writeFileSync(join(OUT, "fee_contracts.csv"), csv(STREAMS.map((st) => ({ stream: st.id, processor: st.processor, currency: st.currency, pct_bps: Math.round(st.pct * 10000), fixed_minor: st.fixed, settles_to: st.account }))))
writeFileSync(join(OUT, "inbox.json"), JSON.stringify(inbox.map(({ truth, ref, ...m }) => m), null, 2) + "\n")
writeFileSync(
	join(OUT, "ground_truth.json"),
	JSON.stringify({ seed: SEED, note: "Answer key for npm run eval. Agents never read this file.", exceptions, line_links: truthLineLinks, deposit_links: truthDepositLinks, claims: inbox.map((m) => ({ message_id: m.message_id, verdict: m.truth, ref: m.ref })) }, null, 2) + "\n",
)
console.log(`data/: ${orders.length} orders, ${payouts.length} payouts, ${lines.length} payout lines, ${deposits.length} deposits, ${exceptions.length} planted exceptions (seed ${SEED})`)
