/**
 * Read-only view of the source files in data/. Every row keeps a `src` pointer
 * ("payout_lines.csv#L-0042") so any figure derived from it can cite its origin.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"

export type Ccy = "USD" | "EUR" | "GBP"
type Src = { src: string }
export type Order = Src & { order_id: string; created_at: string; stream: string; currency: Ccy; total: number; customer: string; country: string; store_status: string }
export type Refund = Src & { refund_id: string; order_id: string; currency: Ccy; amount: number; refunded_on: string; reason: string }
export type Dispute = Src & { dispute_id: string; order_id: string; currency: Ccy; amount: number; fee: number; status: string; opened_on: string }
export type Payout = Src & { payout_id: string; processor: string; stream: string; currency: Ccy; payout_date: string; gross: number; fees: number; net: number }
export type Line = Src & { line_id: string; payout_id: string; type: string; order_ref: string; description: string; gross: number; fee: number; net: number }
export type Deposit = Src & { deposit_id: string; account: string; currency: Ccy; amount: number; booked_on: string; memo: string }
export type FxRate = Src & { date: string; base: string; quote: string; rate: number; source: string }
export type Contract = Src & { stream: string; processor: string; currency: Ccy; pct_bps: number; fixed_minor: number; settles_to: string }
export type InboxMessage = Src & { message_id: string; from: string; subject: string; body: string }

const NUMERIC = new Set(["total", "amount", "fee", "gross", "fees", "net", "rate", "pct_bps", "fixed_minor"])

function parseCsv(text: string): Record<string, string>[] {
	const rows: string[][] = []
	let row: string[] = [], cell = "", q = false
	for (let i = 0; i < text.length; i++) {
		const c = text[i]
		if (q) {
			if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
			else if (c === '"') q = false
			else cell += c
		} else if (c === '"') q = true
		else if (c === ",") { row.push(cell); cell = "" }
		else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = "" }
		else if (c !== "\r") cell += c
	}
	if (cell || row.length) { row.push(cell); rows.push(row) }
	const [head, ...body] = rows
	return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}

function load<T>(dir: string, file: string, key: string): T[] {
	return parseCsv(readFileSync(join(dir, file), "utf8")).map((r) => {
		const o: any = { src: `${file}#${r[key]}` }
		for (const [k, v] of Object.entries(r)) o[k] = NUMERIC.has(k) ? Number(v) : v
		return o as T
	})
}

export class Ledger {
	readonly orders: Order[]
	readonly refunds: Refund[]
	readonly disputes: Dispute[]
	readonly payouts: Payout[]
	readonly lines: Line[]
	readonly deposits: Deposit[]
	readonly fx: FxRate[]
	readonly contracts: Contract[]
	readonly inbox: InboxMessage[]

	constructor(readonly dir = process.env.CLOSEDESK_DATA ?? join(process.cwd(), "data")) {
		this.orders = load(dir, "orders.csv", "order_id")
		this.refunds = load(dir, "refunds.csv", "refund_id")
		this.disputes = load(dir, "disputes.csv", "dispute_id")
		this.payouts = load(dir, "payouts.csv", "payout_id")
		this.lines = load(dir, "payout_lines.csv", "line_id")
		this.deposits = load(dir, "bank_deposits.csv", "deposit_id")
		this.fx = load(dir, "fx_rates.csv", "date")
		this.contracts = load(dir, "fee_contracts.csv", "stream")
		this.inbox = (JSON.parse(readFileSync(join(dir, "inbox.json"), "utf8")) as InboxMessage[]).map((m) => ({ ...m, src: `inbox.json#${m.message_id}` }))
	}

	order = (id: string) => this.orders.find((o) => o.order_id === id)
	line = (id: string) => this.lines.find((l) => l.line_id === id)
	payout = (id: string) => this.payouts.find((p) => p.payout_id === id)
	deposit = (id: string) => this.deposits.find((d) => d.deposit_id === id)
	contract = (stream: string) => this.contracts.find((c) => c.stream === stream)!
	fxRate = (date: string, base: string, quote: string) => this.fx.find((r) => r.date === date && r.base === base && r.quote === quote)
	linesOf = (payoutId: string) => this.lines.filter((l) => l.payout_id === payoutId)
	payoutsOf = (stream: string) => this.payouts.filter((p) => p.stream === stream)
	contractFee = (stream: string, gross: number) => {
		const c = this.contract(stream)
		return Math.round((gross * c.pct_bps) / 10000) + c.fixed_minor
	}
}

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£" }
/** 12345 USD → "$123.45". The only place minor units become display strings. */
export function fmt(minor: number, ccy: string): string {
	const sign = minor < 0 ? "-" : ""
	const abs = Math.abs(minor)
	const whole = Math.floor(abs / 100).toLocaleString("en-US")
	return `${sign}${SYMBOL[ccy] ?? ccy + " "}${whole}.${String(abs % 100).padStart(2, "0")}`
}
