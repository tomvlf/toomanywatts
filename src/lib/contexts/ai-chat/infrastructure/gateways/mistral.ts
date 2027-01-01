// SPDX-License-Identifier: Apache-2.0
/**
 * @file The only place in the app that talks to Mistral, the company that runs the model.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { MISTRAL_API, type ChatMessage, type StoredAiConnection } from '../../domain/model';
import type { AiModelCatalog, GatewayEvent, ToolGateway } from '../../domain/ports';

/** A reply slower than this counts as unreachable rather than leaving the page waiting. */
export const REQUEST_TIMEOUT_MS = 60_000;
/**
 * Output tokens billed per request are capped so one question cannot burn credits on an
 * unbounded answer; the system prompt already asks for short replies. Each tool round is
 * a separate request, so a question costs at most maxRounds times this. A round that hits
 * the cap mid-tool-call yields truncated arguments, which the handlers reject loudly.
 */
export const MAX_OUTPUT_TOKENS = 1024;

/** Sends a request and waits for the answer. */
type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** The network calls the gateway makes, replaceable in tests. */
export type MistralDeps = Readonly<{ fetch: Fetch; online: () => boolean }>;

/** The real browser. Tests use a stand-in. */
const browser: MistralDeps = {
	fetch: (url, init) => globalThis.fetch(url, init),
	online: () => globalThis.navigator?.onLine !== false
};

/** Say what went wrong in the athlete's terms; the key never appears in a message. */
export function failure(response: Pick<Response, 'status' | 'headers'>): string {
	if (response.status === 401 || response.status === 403) return 'Mistral refused the API key.';
	if (response.status === 429) {
		const wait = Number(response.headers.get('Retry-After'));
		return Number.isFinite(wait) && wait > 0
			? `Mistral asks to wait ${Math.ceil(wait)} s before the next request.`
			: 'Mistral is limiting requests. Try again in a few minutes.';
	}
	return `Mistral answered with an error (HTTP ${response.status}).`;
}

/**
 * Send one request to Mistral. Only this origin is ever contacted; the key travels in the
 * Authorization header, never in a URL; cookies, redirects and the HTTP cache are off.
 */
export async function request(
	deps: MistralDeps,
	key: string,
	path: string,
	init: RequestInit = {}
): Promise<Result<Response>> {
	// The base carries a path, so nothing appended to it can change the host.
	const url = `${MISTRAL_API}${path}`;
	if (!deps.online()) return err('Mistral is unavailable offline.');
	const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
	let response: Response;
	try {
		response = await deps.fetch(url, {
			...init,
			headers: {
				Accept: 'application/json',
				Authorization: `Bearer ${key}`,
				...init.headers
			},
			credentials: 'omit',
			redirect: 'error',
			cache: 'no-store',
			referrerPolicy: 'no-referrer',
			// Where the browser cannot join two signals, a stopped answer is simply no longer read.
			signal:
				init.signal && 'any' in AbortSignal ? AbortSignal.any([init.signal, timeout]) : timeout
		});
	} catch (cause) {
		if (cause instanceof DOMException && cause.name === 'TimeoutError')
			return err('Mistral did not answer in time. Try again later.');
		return err('Cannot reach Mistral. Check the connection and try again.');
	}
	if (!response.ok) return err(failure(response));
	return ok(response);
}

/** Map a local message to the provider's wire shape. */
function toWire(message: ChatMessage): Record<string, unknown> {
	if (message.role === 'tool')
		return { role: 'tool', tool_call_id: message.toolCallId, content: message.content };
	if (message.role === 'assistant' && message.toolCalls?.length)
		return {
			role: 'assistant',
			content: message.content || null,
			tool_calls: message.toolCalls.map((call) => ({
				id: call.id,
				type: 'function',
				function: { name: call.name, arguments: call.arguments }
			}))
		};
	return { role: message.role, content: message.content };
}

/** One SSE `data:` payload as streamed deltas, or null when the chunk carries nothing. */
type Delta = {
	/** The next words of the answer. */
	text?: string;
	/** Pieces of something the model asks for; they arrive in parts. */
	toolFragments?: { index: number; id?: string; name?: string; arguments?: string }[];
	/** Why the answer ended. */
	finish?: string;
};

/** Read one line of the answer; null when there is nothing in it. */
function parseDelta(data: string): Result<Delta | null> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(data);
	} catch {
		return err('Mistral sent a reply this app cannot read.');
	}
	const choice = /** The only fields that are read. */
	(parsed as { choices?: { delta?: Record<string, unknown>; finish_reason?: unknown }[] })
		.choices?.[0];
	if (!choice) return ok(null);
	const delta = choice.delta ?? {};
	const out: Delta = {};
	if (typeof delta.content === 'string') out.text = delta.content;
	if (Array.isArray(delta.tool_calls)) {
		out.toolFragments = delta.tool_calls.flatMap((fragment) => {
			if (!fragment || typeof fragment !== 'object') return [];
			const row = fragment as Record<string, unknown>;
			const fn = (row.function ?? {}) as Record<string, unknown>;
			return [
				{
					index: typeof row.index === 'number' ? row.index : 0,
					id: typeof row.id === 'string' ? row.id : undefined,
					name: typeof fn.name === 'string' ? fn.name : undefined,
					arguments: typeof fn.arguments === 'string' ? fn.arguments : undefined
				}
			];
		});
	}
	if (typeof choice.finish_reason === 'string') out.finish = choice.finish_reason;
	return ok(out.text === undefined && !out.toolFragments?.length && !out.finish ? null : out);
}

/**
 * Read a streaming chat reply as SSE `data:` lines. Text deltas stream live; tool-call
 * fragments accumulate per index and flush as complete calls when the turn finishes.
 * A stream that breaks mid-reply is reported, and the partial answer stays visible.
 */
async function* readStream(response: Response): AsyncIterable<Result<GatewayEvent>> {
	if (!response.body) {
		yield err('Mistral sent a reply this app cannot read.');
		return;
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	const pending = new Map<number, { id: string; name: string; arguments: string }>();
	let buffer = '';
	/** Flush accumulated tool calls in index order; missing pieces make the call unreadable. */
	function* flush(): Generator<Result<GatewayEvent>> {
		for (const index of [...pending.keys()].sort((a, b) => a - b)) {
			const call = pending.get(index)!;
			if (!call.id || !call.name) {
				yield err('Mistral sent a tool call this app cannot read.');
				continue;
			}
			yield ok({ kind: 'tool', call: { id: call.id, name: call.name, arguments: call.arguments } });
		}
		pending.clear();
	}
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			let newline = buffer.indexOf('\n');
			while (newline >= 0) {
				const line = buffer.slice(0, newline).trim();
				buffer = buffer.slice(newline + 1);
				newline = buffer.indexOf('\n');
				if (!line.startsWith('data:')) continue;
				const data = line.slice(5).trim();
				if (data === '[DONE]') {
					yield* flush();
					return;
				}
				if (!data) continue;
				const delta = parseDelta(data);
				if (!delta.ok) {
					yield delta;
					return;
				}
				if (!delta.value) continue;
				if (delta.value.text) yield ok({ kind: 'text', text: delta.value.text });
				for (const fragment of delta.value.toolFragments ?? []) {
					const call = pending.get(fragment.index) ?? { id: '', name: '', arguments: '' };
					if (fragment.id) call.id = fragment.id;
					if (fragment.name) call.name = fragment.name;
					if (fragment.arguments) call.arguments += fragment.arguments;
					pending.set(fragment.index, call);
				}
				if (delta.value.finish) {
					yield* flush();
					return;
				}
			}
		}
		yield* flush();
	} catch {
		yield err('Mistral stopped mid-reply. The partial answer above is all that arrived.');
	} finally {
		// A stopped or broken answer must not keep downloading. Not awaited: nothing waits for it.
		reader.cancel().catch(() => {});
		reader.releaseLock();
	}
}

/**
 * The Mistral streaming chat gateway with function calling. Every request goes to
 * `https://api.mistral.ai` with the athlete's key and none is made while offline.
 * Request size is bounded only by the provider's own limits. Verify wire shapes against
 * the current Mistral docs when changing this file.
 */
export function mistralToolGateway(
	connection: StoredAiConnection,
	deps: MistralDeps = browser
): ToolGateway {
	return {
		/** Sends the chat to Mistral and passes the answer on piece by piece. */
		async *stream(messages, tools, signal) {
			const body = {
				model: connection.model,
				messages: messages.map(toWire),
				stream: true,
				max_tokens: MAX_OUTPUT_TOKENS,
				...(tools.length
					? {
							tools: tools.map((tool) => ({
								type: 'function',
								function: {
									name: tool.name,
									description: tool.description,
									parameters: tool.parameters
								}
							})),
							tool_choice: 'auto'
						}
					: {})
			};
			const encoded = JSON.stringify(body);
			const response = await request(deps, connection.key, '/chat/completions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
				body: encoded,
				signal
			});
			if (!response.ok) {
				yield response;
				return;
			}
			yield* readStream(response.value);
		}
	};
}

/** One model as Mistral lists it; other kinds of models say that they cannot chat. */
type ModelRow = { id?: unknown; capabilities?: { completion_chat?: unknown } } | null;

/** The models a key may use; also proves the key works before anything is stored. */
export function mistralModelCatalog(deps: MistralDeps = browser): AiModelCatalog {
	return {
		/** Asks Mistral which models this key may use. */
		async list(key) {
			const response = await request(deps, key, '/models');
			if (!response.ok) return response;
			let body: unknown;
			try {
				body = await response.value.json();
			} catch {
				return err('Mistral sent a reply this app cannot read.');
			}
			const rows = (body as { data?: unknown }).data;
			if (!Array.isArray(rows)) return err('Mistral sent a reply this app cannot read.');
			const ids = (rows as ModelRow[]).flatMap((row) =>
				typeof row?.id === 'string' && row.capabilities?.completion_chat !== false ? [row.id] : []
			);
			// One model can come under the same name twice.
			return ok([...new Set(ids)]);
		}
	};
}
