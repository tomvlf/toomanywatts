// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { MISTRAL_API, type StoredAiConnection } from '../../domain/model';
import type { AiModelCatalog, LlmGateway } from '../../domain/ports';

/** A reply slower than this counts as unreachable rather than leaving the page waiting. */
export const REQUEST_TIMEOUT_MS = 60_000;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** The network calls the gateway makes, replaceable in tests. */
export type MistralDeps = Readonly<{ fetch: Fetch; online: () => boolean }>;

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
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		});
	} catch (cause) {
		if (cause instanceof DOMException && cause.name === 'TimeoutError')
			return err('Mistral did not answer in time. Try again later.');
		return err('Cannot reach Mistral. Check the connection and try again.');
	}
	if (!response.ok) return err(failure(response));
	return ok(response);
}

/** One SSE `data:` payload as text, or null when the chunk carries no content (a role marker). */
function content(data: string): Result<string | null> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(data);
	} catch {
		return err('Mistral sent a reply this app cannot read.');
	}
	const choice = (parsed as { choices?: { delta?: { content?: unknown } }[] }).choices?.[0];
	const text = choice?.delta?.content;
	if (text === undefined || text === null) return ok(null);
	return typeof text === 'string' ? ok(text) : err('Mistral sent a reply this app cannot read.');
}

/**
 * Read a streaming chat reply as SSE `data:` lines, yielding each content delta as it
 * arrives. A stream that ends without `[DONE]` or breaks mid-reply is reported, and the
 * partial answer stays visible to the panel.
 */
async function* readStream(response: Response): AsyncIterable<Result<string>> {
	if (!response.body) {
		yield err('Mistral sent a reply this app cannot read.');
		return;
	}
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';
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
				if (data === '[DONE]') return;
				if (!data) continue;
				const chunk = content(data);
				if (!chunk.ok) {
					yield chunk;
					return;
				}
				if (chunk.value !== null) yield ok(chunk.value);
			}
		}
	} catch {
		yield err('Mistral stopped mid-reply. The partial answer above is all that arrived.');
	} finally {
		reader.releaseLock();
	}
}

/**
 * The Mistral streaming chat gateway. Every request goes to `https://api.mistral.ai` with
 * the athlete's key, and none is made while offline. Verify request shapes against the
 * current Mistral docs when changing this file.
 */
export function mistralGateway(
	connection: StoredAiConnection,
	deps: MistralDeps = browser
): LlmGateway {
	return {
		async *stream(prompt) {
			const response = await request(deps, connection.key, '/chat/completions', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
				body: JSON.stringify({
					model: connection.model,
					messages: [{ role: 'user', content: prompt }],
					stream: true
				})
			});
			if (!response.ok) {
				yield response;
				return;
			}
			yield* readStream(response.value);
		}
	};
}

/** The models a key may use; also proves the key works before anything is stored. */
export function mistralModelCatalog(deps: MistralDeps = browser): AiModelCatalog {
	return {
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
			const ids = rows.flatMap((row) =>
				row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string'
					? [(row as { id: string }).id]
					: []
			);
			return ok(ids);
		}
	};
}
