// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MISTRAL_API, type StoredAiConnection } from '../../domain/model';
import {
	failure,
	mistralGateway,
	mistralModelCatalog,
	request,
	type MistralDeps
} from './mistral';

const connection: StoredAiConnection = {
	provider: 'mistral',
	model: 'mistral-large-latest',
	connectedAt: 1_700_000_000_000,
	keyHint: 'ghij',
	key: 'secret-key'
};

type Call = { url: string; init: RequestInit };
/** A scripted fetch: records calls and replies with the given response or error. */
function scripted(reply: Response | Error, calls: Call[] = []): MistralDeps & { calls: Call[] } {
	return {
		calls,
		online: () => true,
		fetch: async (url, init) => {
			calls.push({ url, init });
			if (reply instanceof Error) throw reply;
			return reply;
		}
	};
}

const chunk = (delta: Record<string, unknown>) =>
	`data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;

/** An SSE response whose body arrives in the given encoded pieces. */
function sseResponse(pieces: string[]): Response {
	const encoder = new TextEncoder();
	return new Response(
		new ReadableStream({
			start(controller) {
				for (const piece of pieces) controller.enqueue(encoder.encode(piece));
				controller.close();
			}
		}),
		{ status: 200, headers: { 'Content-Type': 'text/event-stream' } }
	);
}

async function collect(gateway: ReturnType<typeof mistralGateway>, prompt = 'Why?') {
	const parts = [];
	for await (const part of gateway.stream(prompt)) parts.push(part);
	return parts;
}

it('streams content deltas in order, skips role markers and stops at [DONE]', async () => {
	const deps = scripted(
		sseResponse([
			chunk({ role: 'assistant' }),
			chunk({ content: 'Hel' }),
			chunk({ content: 'lo' }),
			'data: [DONE]\n\n',
			chunk({ content: 'never' })
		])
	);
	const parts = await collect(mistralGateway(connection, deps));
	expect(parts).toEqual([ok('Hel'), ok('lo')]);
});

it('splits lines across chunk boundaries', async () => {
	const full = chunk({ content: 'abc' }) + 'data: [DONE]\n\n';
	const mid = Math.floor(full.length / 2);
	const deps = scripted(sseResponse([full.slice(0, mid), full.slice(mid)]));
	expect(await collect(mistralGateway(connection, deps))).toEqual([ok('abc')]);
});

it('sends one hardened POST to the Mistral origin with the key in the header', async () => {
	const deps = scripted(sseResponse(['data: [DONE]\n\n']));
	await collect(mistralGateway(connection, deps), 'My question');
	expect(deps.calls).toHaveLength(1);
	const { url, init } = deps.calls[0];
	expect(url).toBe(`${MISTRAL_API}/chat/completions`);
	expect(init.method).toBe('POST');
	expect(init.credentials).toBe('omit');
	expect(init.redirect).toBe('error');
	expect(init.cache).toBe('no-store');
	expect(init.referrerPolicy).toBe('no-referrer');
	const headers = init.headers as Record<string, string>;
	expect(headers.Authorization).toBe('Bearer secret-key');
	expect(headers['Content-Type']).toBe('application/json');
	expect(String(init.body)).toContain('mistral-large-latest');
	expect(String(init.body)).toContain('My question');
	expect(url).not.toContain('secret-key');
});

it('maps refused keys, rate limits and server errors to athlete terms', async () => {
	const refused = scripted(new Response('{}', { status: 401 }));
	expect(await collect(mistralGateway(connection, refused))).toEqual([
		err('Mistral refused the API key.')
	]);
	const limited = scripted(
		new Response('{}', { status: 429, headers: { 'Retry-After': '30' } })
	);
	expect(await collect(mistralGateway(connection, limited))).toEqual([
		err('Mistral asks to wait 30 s before the next request.')
	]);
	const broken = scripted(new Response('{}', { status: 500 }));
	expect(await collect(mistralGateway(connection, broken))).toEqual([
		err('Mistral answered with an error (HTTP 500).')
	]);
	expect(failure(new Response('{}', { status: 403 }))).toBe('Mistral refused the API key.');
});

it('reports offline and unreachable without a fake reply', async () => {
	const offline = { ...scripted(sseResponse([])), online: () => false };
	expect(await collect(mistralGateway(connection, offline))).toEqual([
		err('Mistral is unavailable offline.')
	]);
	expect(offline.calls).toHaveLength(0);
	const down = scripted(new Error('network down'));
	expect(await collect(mistralGateway(connection, down))).toEqual([
		err('Cannot reach Mistral. Check the connection and try again.')
	]);
});

it('reports an unreadable reply instead of treating it as empty', async () => {
	const deps = scripted(sseResponse(['data: {not json}\n\n']));
	expect(await collect(mistralGateway(connection, deps))).toEqual([
		err('Mistral sent a reply this app cannot read.')
	]);
});

it('keeps the partial answer when the stream breaks mid-reply', async () => {
	const encoder = new TextEncoder();
	// A pull-based stream: the first read gets the chunk, the second read fails. Erroring a
	// stream discards its queued chunks, so the break must come from the pull, not the queue.
	let sent = false;
	const response = new Response(
		new ReadableStream({
			pull(controller) {
				if (!sent) {
					sent = true;
					controller.enqueue(encoder.encode(chunk({ content: 'partial' })));
				} else controller.error(new Error('connection reset'));
			}
		}),
		{ status: 200 }
	);
	const deps = scripted(response);
	expect(await collect(mistralGateway(connection, deps))).toEqual([
		ok('partial'),
		err('Mistral stopped mid-reply. The partial answer above is all that arrived.')
	]);
});

it('lists the models a key may use, and proves the key works', async () => {
	const deps = scripted(
		new Response(JSON.stringify({ data: [{ id: 'mistral-large-latest' }, { id: 'other' }] }), {
			status: 200
		})
	);
	expect(await mistralModelCatalog(deps).list('secret-key')).toEqual(
		ok(['mistral-large-latest', 'other'])
	);
	expect(deps.calls[0].url).toBe(`${MISTRAL_API}/models`);
	const refused = scripted(new Response('{}', { status: 401 }));
	expect(await mistralModelCatalog(refused).list('bad')).toEqual(
		err('Mistral refused the API key.')
	);
	const unreadable = scripted(new Response('not json', { status: 200 }));
	expect(await mistralModelCatalog(unreadable).list('k')).toEqual(
		err('Mistral sent a reply this app cannot read.')
	);
	const shapeless = scripted(new Response(JSON.stringify({ nope: true }), { status: 200 }));
	expect(await mistralModelCatalog(shapeless).list('k')).toEqual(
		err('Mistral sent a reply this app cannot read.')
	);
});

it('never sends a request while offline, even for a direct call', async () => {
	const deps = { ...scripted(sseResponse([])), online: () => false };
	expect(await request(deps, 'k', '/models')).toEqual(err('Mistral is unavailable offline.'));
	expect(deps.calls).toHaveLength(0);
});
