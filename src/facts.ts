/**
 * The fact registry: the ONLY source of numbers in CloseDesk's output.
 *
 * Agents never type amounts. Code computes every figure from the source files,
 * registers it here with an id, the rows it came from and how it was derived,
 * and agents refer to it as {{F-12}}. The report renderer swaps the token for the
 * formatted value and a footnote pointing at the source rows.
 */
import { fmt } from "./ledger.js"

export type Fact = {
	id: string
	label: string
	/** Minor units for money, or a plain number when unit is "count" / "rate". */
	value: number
	unit: "USD" | "EUR" | "GBP" | "count" | "rate" | "pct"
	sources: string[]
	derivation: string
}

export class FactRegistry {
	private facts = new Map<string, Fact>()
	private byKey = new Map<string, string>()
	private seq = 1

	/** Register (or return the existing) fact for a stable key. */
	add(key: string, f: Omit<Fact, "id">): Fact {
		const existing = this.byKey.get(key)
		if (existing) return this.facts.get(existing)!
		const id = `F-${String(this.seq++).padStart(3, "0")}`
		const fact = { id, ...f }
		this.facts.set(id, fact)
		this.byKey.set(key, id)
		return fact
	}

	get = (id: string) => this.facts.get(id)
	/** Stable key a fact was registered under (fact ids depend on registration order; keys do not). */
	keyOf = (id: string) => [...this.byKey.entries()].find(([, v]) => v === id)?.[0]
	idOf = (key: string) => this.byKey.get(key)
	all = () => [...this.facts.values()]

	display(f: Fact): string {
		if (f.unit === "count") return String(f.value)
		if (f.unit === "rate") return f.value.toFixed(4)
		if (f.unit === "pct") return `${f.value.toFixed(2)}%`
		return fmt(f.value, f.unit)
	}

	/** Compact view handed to agents: they see values, but may only cite ids. */
	brief(f: Fact) {
		return { fact: f.id, label: f.label, shows_as: this.display(f) }
	}
}

/** Tokens like {{F-012}} inside agent prose. */
export const FACT_TOKEN = /\{\{\s*(F-\d{3,})\s*\}\}/g

/**
 * Number gate: finds figures in agent prose that do not come from a fact token.
 * Ids such as NW-10023, PO-PAYSTREAM-USD-1129, L-0042, MSG-01, DEP-0003, dates
 * and small counts (< 100) are allowed; amounts, percentages and rates are not.
 */
/** Digit runs that are parts of real record ids (order 10037, payout date code 1129, line 0042, ...). */
let idDigits = new Set<string>()
export function setIdDigits(ids: Iterable<string>) {
	idDigits = new Set([...ids].flatMap((id) => id.match(/\d+/g) ?? []).flatMap((d) => [d, String(Number(d))]))
}

export function findUnsourcedNumbers(text: string): string[] {
	const stripped = text
		.replace(FACT_TOKEN, " ")
		.replace(/\b[A-Z]{1,10}(?:-[A-Z0-9]+)+\b/gi, " ") // ids: NW-10023, PO-PAYSTREAM-USD-1129, F-001
		.replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ") // ISO dates
		.replace(/\b(?:Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}\b/gi, " ")
	const hits: string[] = []
	const re = /[$€£]\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*\.\d+%?|\d+(?:\.\d+)?\s?%|\b\d{1,3}(?:,\d{3})+\b|\b\d{3,}\b|\b(?:USD|EUR|GBP)\s?\d[\d,.]*/g
	for (const m of stripped.matchAll(re)) {
		const h = m[0].trim()
		// a bare number that is part of a real id (e.g. "payout 1129", "order 10037") is a reference, not a figure
		if (/^\d+$/.test(h) && idDigits.has(h)) continue
		hits.push(h)
	}
	return hits
}
