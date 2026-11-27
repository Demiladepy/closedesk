/**
 * The Verifier: a participant with no model. It reacts to every `closedesk.proposal`
 * event, re-checks the claim against the source rows with plain arithmetic, records
 * the verdict in shared state and publishes `closedesk.verdict`.
 *
 * Agents decide WHICH records belong together; the Verifier decides whether the
 * numbers actually agree. Nothing an agent proposes reaches the books unchecked.
 */
import { createHuman, SemanticEvent, SituationSpecification, type SituationContext, type SituationHandler } from "@mozaik-ai/core"
import { CloseState, EXCEPTION_KINDS, state, sendEvent, type Verdict } from "./state.js"
import { findUnsourcedNumbers, type Fact } from "./facts.js"
import { fmt, type Line, type Payout } from "./ledger.js"
import { checkEntry, unposted, type JournalLine } from "./books.js"
import { CONTACTS } from "./contacts.js"

export const FX_TOLERANCE_PCT = 0.5

export type Proposal =
	| { kind: "line_links"; links: { line_id: string; order_id: string | null }[] }
	| { kind: "deposit_link"; payout_id: string; deposit_ids: string[] }
	| { kind: "exception"; exception_kind: string; ref: string; note: string }
	| { kind: "claim"; message_id: string; ref: string; verdict: string; note?: string }
	| { kind: "journal"; ref: string; memo: string; lines: JournalLine[] }
	| { kind: "draft"; exception_id: string; to: string; subject: string; body: string }

export type ProposalPayload = { proposalId: string; agentId: string; proposal: Proposal }
export type VerdictPayload = { proposalId: string; agentId: string; results: (Verdict & { item: string })[] }

const ok = (reason: string, factIds: string[] = []): Verdict => ({ status: "accepted", reason, factIds })
const no = (reason: string, factIds: string[] = []): Verdict => ({ status: "rejected", reason, factIds })

export const normalizeRef = (ref: string) => {
	const m = ref.match(/nw[\s#-]*(\d{5})/i)
	return m ? `NW-${m[1]}` : ref.trim().toUpperCase()
}

// ---------- facts derived from source rows ----------
export function payoutNetFact(s: CloseState, p: Payout): Fact {
	return s.facts.add(`payout-net:${p.payout_id}`, { label: `Net payout ${p.payout_id}`, value: p.net, unit: p.currency, sources: [p.src], derivation: "payouts.csv net column" })
}
export function fxFacts(s: CloseState, p: Payout, depositIds: string[]) {
	const deps = depositIds.map((d) => s.ledger.deposit(d)!)
	const received = deps.reduce((a, d) => a + d.amount, 0)
	const fx = s.ledger.fxRate(p.payout_date, p.currency, deps[0].currency)!
	const expected = Math.round(p.net * fx.rate)
	const implied = received / p.net
	const devPct = ((fx.rate - implied) / fx.rate) * 100
	const src = [p.src, ...deps.map((d) => d.src), fx.src]
	// key by payout AND the exact deposits: a rejected pairing must never leave figures a later pairing reuses
	const k = `${p.payout_id}:${depositIds.join("+")}`
	return {
		devPct,
		received: s.facts.add(`fx-received:${k}`, { label: `USD received for ${p.payout_id}`, value: received, unit: "USD", sources: deps.map((d) => d.src), derivation: "sum of linked deposits" }),
		rate: s.facts.add(`fx-ref:${p.payout_id}`, { label: `Reference EUR/USD on ${p.payout_date}`, value: fx.rate, unit: "rate", sources: [fx.src], derivation: "fx_rates.csv" }),
		implied: s.facts.add(`fx-implied:${k}`, { label: `Rate the bank applied to ${p.payout_id}`, value: implied, unit: "rate", sources: src, derivation: "USD received ÷ EUR net" }),
		shortfall: s.facts.add(`fx-shortfall:${k}`, { label: `FX shortfall vs reference on ${p.payout_id}`, value: expected - received, unit: "USD", sources: src, derivation: "round(EUR net × reference rate) − USD received" }),
		deviation: s.facts.add(`fx-dev:${k}`, { label: `FX deviation on ${p.payout_id}`, value: devPct, unit: "pct", sources: src, derivation: "(reference − applied) ÷ reference" }),
	}
}

export const BANK_FEE_TOLERANCE_MINOR = 5000 // deposits up to 50.00 short are linked and flagged, not rejected

function amountMismatchFact(s: CloseState, orderId: string, line: Line): Fact {
	const o = s.ledger.order(orderId)!
	return s.facts.add(`mismatch:${orderId}`, { label: `Order ${orderId} total minus amount captured`, value: o.total - line.gross, unit: o.currency, sources: [o.src, line.src], derivation: "order total − charge gross" })
}
function bankFeeFact(s: CloseState, p: Payout, srcs: string[], short: number): Fact {
	return s.facts.add(`bank-short:${p.payout_id}`, { label: `Deposit shortfall on ${p.payout_id}`, value: short, unit: p.currency, sources: [p.src, ...srcs], derivation: "payout net − deposit received" })
}

// ---------- individual checks ----------
function checkLineLink(s: CloseState, agentId: string, lineId: string, orderId: string | null): Verdict {
	const L = s.ledger
	const line = L.line(lineId)
	if (!line) return no(`line ${lineId} does not exist`)
	const stream = s.assignment.get(agentId)
	const payout = L.payout(line.payout_id)!
	if (stream && payout.stream !== stream) return no(`line ${lineId} belongs to ${payout.stream}, not your stream ${stream}`)
	if (s.lineLinks.has(lineId)) return no(`line ${lineId} is already linked to ${s.lineLinks.get(lineId)!.orderId}`)
	if (orderId === null) {
		if (L.order(normalizeRef(line.order_ref))) return no(`line ${lineId} reference "${line.order_ref}" does match an order; link it`)
		const f = s.facts.add(`line-net:${lineId}`, { label: `Net of unmatched line ${lineId}`, value: line.net, unit: payout.currency, sources: [line.src], derivation: "payout_lines.csv net column" })
		return ok(`no order matches "${line.order_ref}"; recorded as unmatched (raise unknown_line)`, [f.id])
	}
	const order = L.order(orderId)
	if (!order) return no(`order ${orderId} does not exist`)
	if (order.currency !== payout.currency) return no(`currency mismatch: order ${order.currency}, payout ${payout.currency}`)
	const linkedLines = [...s.lineLinks.values()].filter((x) => x.orderId === orderId).map((x) => L.line(x.lineId)!)
	switch (line.type) {
		case "charge": {
			if (linkedLines.some((l) => l.type === "charge")) return no(`order ${orderId} already has a charge line linked`)
			if (line.gross !== order.total) {
				// The reference names this order but the processor captured a different amount: link it, flag it.
				if (normalizeRef(line.order_ref) !== orderId) return no(`charge gross ${fmt(line.gross, order.currency)} does not equal order total ${fmt(order.total, order.currency)}`)
				const f = amountMismatchFact(s, orderId, line)
				s.warnings.push({ kind: "amount_mismatch", ref: orderId, detail: `line ${lineId} captured a different amount than the order total`, factIds: [f.id] })
				return ok(`linked; WARNING captured amount differs from order total by {{${f.id}}}`, [f.id])
			}
			const expected = L.contractFee(payout.stream, line.gross)
			if (line.fee !== expected) {
				const f = s.facts.add(`fee-over:${lineId}`, { label: `Fee above contract on ${orderId}`, value: line.fee - expected, unit: payout.currency, sources: [line.src, L.contract(payout.stream).src], derivation: "charged fee − (gross × contract % + fixed)" })
				s.warnings.push({ kind: "fee_overcharge", ref: orderId, detail: `line ${lineId} fee differs from contract`, factIds: [f.id] })
				return ok(`linked; WARNING fee differs from contract by {{${f.id}}}`, [f.id])
			}
			return ok("linked; gross and fee agree with order and contract")
		}
		case "refund": {
			const refunds = L.refunds.filter((r) => r.order_id === orderId)
			const used = linkedLines.filter((l) => l.type === "refund").length
			if (!refunds.length) return no(`refunds.csv has no refund for ${orderId}`)
			if (used >= refunds.length) {
				const f = s.facts.add(`dup-refund:${lineId}`, { label: `Extra refund debit on ${orderId}`, value: -line.net, unit: payout.currency, sources: [line.src, ...refunds.map((r) => r.src)], derivation: "refund line with no matching row left in refunds.csv" })
				s.warnings.push({ kind: "duplicate_refund", ref: orderId, detail: `line ${lineId} is a second refund debit`, factIds: [f.id] })
				return ok(`linked; WARNING refunds.csv has ${refunds.length} refund(s) for ${orderId} and all are already matched, so this debit is a duplicate refund ({{${f.id}}})`, [f.id])
			}
			if (!refunds.some((r) => r.amount === -line.gross)) return no(`refund amount does not equal any refund for ${orderId}`)
			return ok("linked; refund amount agrees with refunds.csv")
		}
		case "dispute":
		case "dispute_fee": {
			const d = L.disputes.find((x) => x.order_id === orderId)
			if (!d) return no(`disputes.csv has no dispute for ${orderId}`)
			const amt = line.type === "dispute" ? -line.gross : line.fee
			if (amt !== (line.type === "dispute" ? d.amount : d.fee)) return no("amount does not equal disputes.csv")
			if (linkedLines.some((l) => l.type === line.type)) return no(`order ${orderId} already has a ${line.type} line linked`)
			return ok(`linked to ${d.dispute_id} (${d.status})`)
		}
	}
	return no(`unknown line type ${line.type}`)
}

function checkDepositLink(s: CloseState, payoutId: string, depositIds: string[]): Verdict {
	const L = s.ledger
	const p = L.payout(payoutId)
	if (!p) return no(`payout ${payoutId} does not exist`)
	if (s.depositLinks.has(payoutId)) return no(`payout ${payoutId} already has a deposit decision`)
	const net = payoutNetFact(s, p)
	if (!depositIds.length) return ok(`recorded: no deposit found for ${payoutId} (raise deposit_missing)`, [net.id])
	const taken = [...s.depositLinks.values()].flatMap((d) => d.depositIds)
	const account = L.contract(p.stream).settles_to
	for (const id of depositIds) {
		const d = L.deposit(id)
		if (!d) return no(`deposit ${id} does not exist`)
		if (taken.includes(id)) return no(`deposit ${id} is already linked to another payout`)
		if (d.account !== account) return no(`deposit ${id} is in ${d.account}; ${p.processor} ${p.currency} settles to ${account}`)
	}
	const deps = depositIds.map((id) => L.deposit(id)!)
	if (deps.some((d) => d.currency !== deps[0].currency)) return no("deposits are in different currencies")
	if (deps[0].currency === p.currency) {
		const sum = deps.reduce((a, d) => a + d.amount, 0)
		const got = s.facts.add(`dep-sum:${payoutId}:${depositIds.join("+")}`, { label: `Deposits received for ${payoutId}`, value: sum, unit: p.currency, sources: deps.map((d) => d.src), derivation: "sum of linked deposits" })
		const short = p.net - sum
		if (short > 0 && short <= BANK_FEE_TOLERANCE_MINOR && deps.length === 1) {
			const f = bankFeeFact(s, p, deps.map((d) => d.src), short)
			s.warnings.push({ kind: "bank_fee_short", ref: payoutId, detail: "deposit is short of the payout by a small amount (bank fee?)", factIds: [f.id] })
			return ok(`linked; WARNING deposit is {{${f.id}}} short of payout net {{${net.id}}}`, [net.id, got.id, f.id])
		}
		if (sum !== p.net) return no(`deposits total {{${got.id}}} but payout net is {{${net.id}}}`, [got.id, net.id])
		return ok(`deposits total equals payout net {{${net.id}}}`, [net.id, got.id])
	}
	const fx = fxFacts(s, p, depositIds)
	if (Math.abs(fx.devPct) > 5) return no(`implied FX rate {{${fx.implied.id}}} is nowhere near reference {{${fx.rate.id}}}; wrong deposit?`, [fx.implied.id, fx.rate.id])
	if (fx.devPct > FX_TOLERANCE_PCT) {
		s.warnings.push({ kind: "fx_spread", ref: payoutId, detail: "conversion below reference beyond tolerance", factIds: [fx.deviation.id, fx.shortfall.id] })
		return ok(`linked; WARNING bank rate {{${fx.implied.id}}} is {{${fx.deviation.id}}} below reference {{${fx.rate.id}}}, shortfall {{${fx.shortfall.id}}}`, [fx.implied.id, fx.rate.id, fx.deviation.id, fx.shortfall.id])
	}
	return ok(`linked; FX within tolerance (applied {{${fx.implied.id}}} vs reference {{${fx.rate.id}}})`, [fx.implied.id, fx.rate.id, fx.received.id])
}

/** Evidence for each exception kind, recomputed from source rows. Returns impact facts. */
export function checkException(s: CloseState, kind: string, ref: string, note: string): Verdict {
	const L = s.ledger
	if (!(EXCEPTION_KINDS as readonly string[]).includes(kind)) return no(`unknown exception kind ${kind}; use one of ${EXCEPTION_KINDS.join(", ")}`)
	const raw = findUnsourcedNumbers(note)
	if (raw.length) return no(`note contains figures not taken from facts (${raw.join(", ")}); describe the problem in words and cite {{F-xxx}} ids`)
	if (s.hasException(kind, ref)) return ok("already recorded by another agent (not counted twice)")
	const linesFor = (orderId: string) => L.lines.filter((l) => normalizeRef(l.order_ref) === orderId)
	switch (kind) {
		case "missing_from_payout": {
			const o = L.order(ref)
			if (!o) return no(`order ${ref} does not exist`)
			if (linesFor(ref).length) return no(`order ${ref} does appear in payout lines (${linesFor(ref).map((l) => l.line_id).join(", ")})`)
			const f = s.facts.add(`missing:${ref}`, { label: `Order ${ref} not paid out`, value: o.total, unit: o.currency, sources: [o.src], derivation: "order total; no payout line references it" })
			return ok("confirmed: no payout line references this order", [f.id])
		}
		case "duplicate_refund": {
			const refundLines = linesFor(ref).filter((l) => l.type === "refund")
			const refunds = L.refunds.filter((r) => r.order_id === ref)
			if (refundLines.length <= refunds.length) return no(`${refundLines.length} refund line(s) vs ${refunds.length} refund(s) in refunds.csv: no duplicate`)
			const extra = refundLines.slice(refunds.length)
			const ccy = L.order(ref)!.currency
			const f = s.facts.add(`dup-total:${ref}`, { label: `Duplicate refund debits on ${ref}`, value: extra.reduce((a, l) => a - l.net, 0), unit: ccy, sources: [...refundLines.map((l) => l.src), ...refunds.map((r) => r.src)], derivation: "refund debits beyond the refunds recorded by the store" })
			return ok("confirmed: more refund debits than refunds issued", [f.id])
		}
		case "fee_overcharge": {
			const charge = linesFor(ref).find((l) => l.type === "charge")
			if (!charge) return no(`no charge line for ${ref}`)
			const stream = L.payout(charge.payout_id)!.stream
			const expected = L.contractFee(stream, charge.gross)
			if (charge.fee <= expected) return no(`fee on ${charge.line_id} is within contract`)
			const f = s.facts.add(`fee-over:${charge.line_id}`, { label: `Fee above contract on ${ref}`, value: charge.fee - expected, unit: L.order(ref)!.currency, sources: [charge.src, L.contract(stream).src], derivation: "charged fee − (gross × contract % + fixed)" })
			return ok("confirmed: fee above contract rate", [f.id])
		}
		case "unknown_line": {
			const line = L.line(ref)
			if (!line) return no(`ref must be a line id (L-xxxx); ${ref} not found`)
			if (L.order(normalizeRef(line.order_ref))) return no(`line ${ref} matches order ${normalizeRef(line.order_ref)}`)
			const f = s.facts.add(`line-net:${ref}`, { label: `Net of unmatched line ${ref}`, value: line.net, unit: L.payout(line.payout_id)!.currency, sources: [line.src], derivation: "payout_lines.csv net column" })
			return ok("confirmed: no store order for this line", [f.id])
		}
		case "deposit_missing": {
			const p = L.payout(ref)
			if (!p) return no(`ref must be a payout id; ${ref} not found`)
			const d = s.depositLinks.get(ref)
			if (!d) return no(`record a deposit decision for ${ref} first (link_deposits with an empty list if nothing arrived)`)
			if (d.depositIds.length) return no(`${ref} is already matched to ${d.depositIds.join(", ")}`)
			return ok("confirmed: no deposit linked for this payout", [payoutNetFact(s, p).id])
		}
		case "fx_spread": {
			const p = L.payout(ref)
			const d = s.depositLinks.get(ref)
			if (!p || !d?.depositIds.length) return no(`link ${ref} to its deposit first`)
			if (p.currency === s.ledger.deposit(d.depositIds[0])!.currency) return no("no currency conversion on this payout")
			const fx = fxFacts(s, p, d.depositIds)
			if (fx.devPct <= FX_TOLERANCE_PCT) return no(`deviation {{${fx.deviation.id}}} is within tolerance`)
			return ok("confirmed: conversion below reference beyond tolerance", [fx.deviation.id, fx.shortfall.id])
		}
		case "lost_dispute_unbooked":
		case "dispute_open": {
			const d = L.disputes.find((x) => x.order_id === ref)
			if (!d) return no(`no dispute for ${ref}`)
			const o = L.order(ref)!
			if (kind === "dispute_open" && d.status !== "open") return no(`dispute ${d.dispute_id} is ${d.status}`)
			if (kind === "lost_dispute_unbooked" && (d.status !== "lost" || o.store_status !== "paid")) return no(`dispute ${d.dispute_id} is ${d.status}, store status ${o.store_status}`)
			const f = s.facts.add(`dispute:${d.dispute_id}`, { label: `${d.dispute_id} amount${kind === "lost_dispute_unbooked" ? " plus fee" : " withheld"}`, value: d.amount + (kind === "lost_dispute_unbooked" ? d.fee : 0), unit: d.currency, sources: [d.src, o.src], derivation: kind === "lost_dispute_unbooked" ? "dispute amount + dispute fee" : "dispute amount" })
			return ok(`confirmed from ${d.dispute_id}`, [f.id])
		}
		case "amount_mismatch": {
			const o = L.order(ref)
			const charge = linesFor(ref).find((l) => l.type === "charge")
			if (!o || !charge) return no(`no charge line for ${ref}`)
			if (charge.gross === o.total) return no(`charge on ${charge.line_id} equals the order total`)
			return ok("confirmed: captured amount differs from order total", [amountMismatchFact(s, ref, charge).id])
		}
		case "refund_not_processed": {
			const issued = L.refunds.filter((r) => r.order_id === ref)
			const debits = linesFor(ref).filter((l) => l.type === "refund")
			if (!issued.length) return no(`refunds.csv has no refund for ${ref}`)
			if (debits.length >= issued.length) return no(`every refund for ${ref} appears in a payout (${debits.map((l) => l.line_id).join(", ")})`)
			const unpaid = issued.slice(debits.length)
			const f = s.facts.add(`refund-unpaid:${ref}`, { label: `Refund owed to customer on ${ref}, never sent by processor`, value: unpaid.reduce((a, r) => a + r.amount, 0), unit: issued[0].currency, sources: issued.map((r) => r.src), derivation: "refunds in refunds.csv with no matching refund debit in any payout" })
			return ok("confirmed: store refund never debited by the processor, so the customer was not paid", [f.id])
		}
		case "bank_fee_short": {
			const p = L.payout(ref)
			const d = s.depositLinks.get(ref)
			if (!p || !d?.depositIds.length) return no(`link ${ref} to its deposit first`)
			const deps = d.depositIds.map((id) => L.deposit(id)!)
			if (deps[0].currency !== p.currency) return no("converted payout: use fx_spread")
			const short = p.net - deps.reduce((a, x) => a + x.amount, 0)
			if (short <= 0) return no(`deposit is not short of the payout`)
			return ok("confirmed: deposit short of payout net", [bankFeeFact(s, p, deps.map((x) => x.src), short).id])
		}
		case "false_claim": {
			const c = s.claims.get(ref)
			if (!c || c.status !== "accepted" || c.verdict !== "contradicted") return no(`assess ${ref} as contradicted with assess_claim first`)
			return ok("confirmed by claim check", c.factIds)
		}
	}
	return no("unhandled")
}

/** Pull money amounts written in a message body, e.g. "USD 6,570.54". */
export function amountsInText(text: string): number[] {
	return [...text.matchAll(/(?:USD|EUR|GBP|[$€£])\s?(\d[\d,]*\.\d{2})/g)].map((m) => Math.round(Number(m[1].replace(/,/g, "")) * 100))
}

function checkClaim(s: CloseState, messageId: string, ref: string, verdict: string): Verdict {
	const L = s.ledger
	const msg = L.inbox.find((m) => m.message_id === messageId)
	if (!msg) return no(`message ${messageId} not found`)
	if (!["supported", "contradicted", "unverifiable"].includes(verdict)) return no("verdict must be supported, contradicted or unverifiable")
	const claimed = amountsInText(msg.body)
	const p = L.payout(ref)
	const refund = L.refunds.find((r) => r.order_id === ref)
	const contract = L.contracts.find((c) => c.stream === ref)
	let actual: Fact | undefined
	let matches: boolean
	if (p) {
		actual = payoutNetFact(s, p)
		matches = claimed.includes(p.net)
	} else if (refund) {
		actual = s.facts.add(`refund:${refund.refund_id}`, { label: `Refund ${refund.refund_id} for ${ref}`, value: refund.amount, unit: refund.currency, sources: [refund.src], derivation: "refunds.csv amount" })
		// A refund claim is about what the customer is owed; whether it was paid out is reported alongside.
		matches = L.refunds.some((r) => r.order_id === ref && claimed.includes(r.amount))
	} else if (contract) {
		const pct = s.facts.add(`contract-pct:${contract.stream}`, { label: `${contract.processor} ${contract.currency} contract rate`, value: contract.pct_bps / 100, unit: "pct", sources: [contract.src], derivation: "fee_contracts.csv pct_bps ÷ 100" })
		actual = pct
		const pctInText = [...msg.body.matchAll(/(\d+(?:\.\d+)?)\s?%/g)].map((m) => Number(m[1]))
		matches = pctInText.includes(contract.pct_bps / 100)
	} else return no(`ref ${ref} must be a payout id, an order id with a refund, or a stream id`)
	const ids = [actual.id]
	if (claimed.length && !matches && p) {
		const c = s.facts.add(`claim:${messageId}`, { label: `Amount stated in ${messageId} (unverified claim)`, value: claimed[0], unit: p.currency, sources: [msg.src], derivation: "figure quoted in the email, not in the ledger" })
		ids.push(c.id)
	}
	const truth = matches ? "supported" : claimed.length || contract ? "contradicted" : "unverifiable"
	if (verdict !== truth) return no(`ledger says ${truth}: source value {{${actual.id}}}`, ids)
	return ok(`${verdict}: ledger value {{${actual.id}}}`, ids)
}

/** Outreach drafts: right counterparty type, no typed figures, cites the exception's own facts. */
function checkDraft(s: CloseState, exceptionId: string, to: string, subject: string, body: string): Verdict {
	const e = s.acceptedExceptions().find((x) => x.id === exceptionId)
	if (!e) return no(`no accepted exception ${exceptionId}`)
	if (!CONTACTS.some((c) => c.address === to) && !/^[a-z]+@mail\.example$/.test(to)) return no(`unknown recipient ${to}; use an address from get_exception`)
	const raw = findUnsourcedNumbers(`${subject}\n${body}`)
	if (raw.length) return no(`draft contains figures not taken from facts (${raw.join(", ")}); cite them as {{F-xxx}}`)
	const cited = [...body.matchAll(/\{\{\s*(F-\d{3,})\s*\}\}/g)].map((m) => m[1])
	const unknown = cited.filter((id) => !s.facts.get(id))
	if (unknown.length) return no(`unknown facts cited: ${unknown.join(", ")}`)
	if (e.factIds.length && !cited.some((id) => e.factIds.includes(id))) return no(`cite the exception's impact (${e.factIds.map((f) => `{{${f}}}`).join(", ")}) so the recipient sees the amount at stake`)
	if (s.drafts.some((d) => d.status === "accepted" && d.exceptionId === exceptionId && d.to === to)) return no(`a draft to ${to} for ${exceptionId} already exists`)
	return ok("draft accepted", cited)
}

// ---------- the participant ----------
class WhenAgentProposes extends SituationSpecification {
	isSatisfiedBy({ event }: SituationContext) {
		return event.type === "closedesk.proposal"
	}
}

export function verify(s: CloseState, payload: ProposalPayload): VerdictPayload {
	const { proposal: p, agentId } = payload
	const by = s.nameOf(agentId)
	const results: VerdictPayload["results"] = []
	const record = (item: string, v: Verdict) => {
		results.push({ item, ...v })
		if (v.status === "rejected") s.rejected.push({ by, what: item, reason: v.reason })
	}
	if (p.kind === "line_links") {
		for (const { line_id, order_id } of p.links) {
			const v = checkLineLink(s, agentId, line_id, order_id ?? null)
			if (v.status === "accepted") s.lineLinks.set(line_id, { ...v, lineId: line_id, orderId: order_id ?? null, by })
			record(`${line_id}→${order_id ?? "none"}`, v)
		}
	} else if (p.kind === "deposit_link") {
		const v = checkDepositLink(s, p.payout_id, p.deposit_ids)
		if (v.status === "accepted") s.depositLinks.set(p.payout_id, { ...v, payoutId: p.payout_id, depositIds: p.deposit_ids, by })
		record(`${p.payout_id}→[${p.deposit_ids.join(",")}]`, v)
	} else if (p.kind === "exception") {
		const dup = s.hasException(p.exception_kind, p.ref)
		const v = checkException(s, p.exception_kind, p.ref, p.note)
		if (!dup) s.exceptions.push({ ...v, id: `EX-${String(s.exceptions.length + 1).padStart(2, "0")}`, kind: p.exception_kind, ref: p.ref, note: p.note, raisedBy: by })
		record(`${p.exception_kind}:${p.ref}`, v)
	} else if (p.kind === "claim") {
		const v = checkClaim(s, p.message_id, p.ref, p.verdict)
		if (v.status === "accepted") s.claims.set(p.message_id, { ...v, messageId: p.message_id, ref: p.ref, verdict: p.verdict, by })
		record(`${p.message_id}:${p.verdict}`, v)
	} else if (p.kind === "journal") {
		const known = unposted(s)
		const v = !known.includes(p.ref) && !s.journal.some((j) => j.ref === p.ref && j.status === "accepted")
			? no(`unknown entry ref ${p.ref}; use one of the refs get_posting_facts lists as still to post`)
			: checkEntry(s, p.ref, p.lines)
		s.journal.push({ ...v, id: `JE-${String(s.journal.length + 1).padStart(3, "0")}`, ref: p.ref, memo: p.memo ?? "", lines: p.lines ?? [], by })
		record(`journal ${p.ref}`, v)
	} else if (p.kind === "draft") {
		const v = checkDraft(s, p.exception_id, p.to, p.subject ?? "", p.body ?? "")
		s.drafts.push({ ...v, id: `DR-${String(s.drafts.length + 1).padStart(2, "0")}`, exceptionId: p.exception_id, to: p.to, subject: p.subject ?? "", body: p.body ?? "", by })
		record(`draft ${p.exception_id}→${p.to}`, v)
	}
	const out = { proposalId: payload.proposalId, agentId, results }
	s.verdicts.set(payload.proposalId, out)
	return out
}

export function createVerifier() {
	const handler: SituationHandler = {
		specification: new WhenAgentProposes(),
		processor: {
			apply({ event, participant }) {
				const result = verify(state(), event.payload as ProposalPayload)
				sendEvent(SemanticEvent.create("closedesk.verdict", participant.getId(), result), participant.getId())
			},
		},
	}
	return createHuman({ name: "Verifier", capabilities: ["verification"], handlers: [handler] })
}

export type { Line }
