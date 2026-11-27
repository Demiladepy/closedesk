/**
 * Inference runner wrapper plugged into Mozaik via inferenceRunnerConfig.runner.
 *
 * - limits concurrent model calls (agents run in parallel; providers rate-limit)
 * - retries transient failures with backoff
 * - never throws: Mozaik's runLoop is fire-and-forget, so a thrown error would become
 *   an unhandled rejection. A failed call becomes an answer the Coordinator can see.
 * - counts tokens per run
 */
import { defineRuntime, RuntimeState, ModelMessageItem, type InferenceInput, type InferenceOutput, type InferenceRunner, type SemanticEvent } from "@mozaik-ai/core"

export const usage = { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, budgetHit: false }

class Semaphore {
	private queue: (() => void)[] = []
	constructor(private free: number) {}
	async acquire() {
		if (this.free > 0) return void this.free--
		await new Promise<void>((r) => this.queue.push(r))
	}
	release() {
		const next = this.queue.shift()
		if (next) next()
		else this.free++
	}
}

export class ResilientRunner implements InferenceRunner {
	private sem: Semaphore
	constructor(private inner: InferenceRunner, maxConcurrent = 3, private maxCalls = Infinity, private retries = 4) {
		this.sem = new Semaphore(maxConcurrent)
	}
	async run(input: InferenceInput): Promise<InferenceOutput> {
		if (usage.calls >= this.maxCalls) {
			usage.failures++
			usage.budgetHit = true
			return { items: [ModelMessageItem.rehydrate({ text: `[inference failed: model-call budget of ${this.maxCalls} reached]` })], tokenUsage: undefined, rowResponse: null }
		}
		await this.sem.acquire()
		try {
			let lastErr: unknown
			for (let attempt = 0; attempt <= this.retries; attempt++) {
				try {
					usage.calls++
					const out = await this.inner.run(input)
					usage.inputTokens += out.tokenUsage?.inputTokens ?? 0
					usage.outputTokens += out.tokenUsage?.outputTokens ?? 0
					if (out.items.some((i) => i.type === "function_call" || i.type === "message")) return out
					lastErr = new Error("model returned no message and no tool call")
				} catch (e) {
					lastErr = e
				}
				await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
			}
			usage.failures++
			return { items: [ModelMessageItem.rehydrate({ text: `[inference failed: ${String(lastErr).slice(0, 300)}]` })], tokenUsage: undefined, rowResponse: null }
		} finally {
			this.sem.release()
		}
	}
	stream(input: InferenceInput): AsyncGenerator<SemanticEvent> {
		return this.inner.stream(input)
	}
}

/**
 * Mozaik's own multi-provider runner (OpenAI, Anthropic, Gemini, DeepSeek), picked by model
 * name, with its request validation. Taken from a separate, empty runtime instance because
 * the validator is not exported; the wrapper above adds concurrency limits and retries.
 */
export function providerRunner(): InferenceRunner {
	class Empty extends RuntimeState {}
	return defineRuntime<Empty>().initializeRuntime({ state: new Empty() }).getInferenceRunner()
}
