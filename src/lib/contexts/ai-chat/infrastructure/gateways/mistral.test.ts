// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import {
	MISTRAL_API,
	type ChatMessage,
	type StoredAiConnection,
	type ToolSchema
} from '../../domain/model';
import {
	failure,
	MAX_OUTPUT_TOKENS,
	mistralModelCatalog,
	mistralToolGateway,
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

const messages: readonly ChatMessage[] = [{ role: 'user', content: 'Why?' }];
const tools: readonly ToolSchema[] = [
	{
		name: 'get_plan_calendar',
		description: 'Read the plan calendar.',
		parameters: { type: 'object', properties: { from: { type: 'string' } } }
	}
];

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

const chunk = (delta: Record<string, unknown>, finish?: string) =>
	`data: ${JSON.stringify({ choices: [{ delta, ...(finish ? { finish_reason: finish } : {}) }] })}\n\n`;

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

async function collect(
	gateway: ReturnType<typeof mistralToolGateway>,
	msgs: readonly ChatMessage[] = messages,
	toolSchemas: readonly ToolSchema[] = []
) {
	const parts = [];
	for await (const part of gateway.stream(msgs, toolSchemas)) parts.push(part);
	return parts;
}

it('streams text deltas in order, skips empty chunks and stops at [DONE]', async () => {
	const deps = scripted(
		sseResponse([
			chunk({ role: 'assistant' }),
			chunk({ content: 'Hel' }),
			chunk({ content: 'lo' }),
			'data: [DONE]\n\n',
			chunk({ content: 'never' })
		])
	);
	expect(await collect(mistralToolGateway(connection, deps))).toEqual([
		ok({ kind: 'text', text: 'Hel' }),
		ok({ kind: 'text', text: 'lo' })
	]);
});

it('splits lines across chunk boundaries', async () => {
	const full = chunk({ content: 'abc' }) + 'data: [DONE]\n\n';
	const mid = Math.floor(full.length / 2);
	const deps = scripted(sseResponse([full.slice(0, mid), full.slice(mid)]));
	expect(await collect(mistralToolGateway(connection, deps))).toEqual([
		ok({ kind: 'text', text: 'abc' })
	]);
});

it('accumulates streamed tool-call fragments and flushes them at finish_reason', async () => {
	const deps = scripted(
		sseResponse([
			chunk({
				tool_calls: [{ index: 0, id: 'c1', function: { name: 'get_plan_calendar', arguments: '' } }]
			}),
			chunk({ tool_calls: [{ index: 0, function: { arguments: '{"from":"2026-01-01",' } }] }),
			chunk({ tool_calls: [{ index: 0, function: { arguments: '"to":"2026-01-07"}' } }] }),
			chunk({}, 'tool_calls')
		])
	);
	expect(await collect(mistralToolGateway(connection, deps), messages, tools)).toEqual([
		ok({
			kind: 'tool',
			call: {
				id: 'c1',
				name: 'get_plan_calendar',
				arguments: '{"from":"2026-01-01","to":"2026-01-07"}'
			}
		})
	]);
});

it('sends one hardened POST with the key in the header and tools in the body', async () => {
	const deps = scripted(sseResponse(['data: [DONE]\n\n']));
	await collect(mistralToolGateway(connection, deps), messages, tools);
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
	const body = JSON.parse(String(init.body));
	expect(body.model).toBe('mistral-large-latest');
	expect(body.stream).toBe(true);
	expect(body.max_tokens).toBe(MAX_OUTPUT_TOKENS);
	expect(body.messages).toEqual([{ role: 'user', content: 'Why?' }]);
	expect(body.tools[0].function.name).toBe('get_plan_calendar');
	expect(body.tool_choice).toBe('auto');
	expect(url).not.toContain('secret-key');
});

it('maps tool results and assistant tool calls to the wire shape', async () => {
	const deps = scripted(sseResponse(['data: [DONE]\n\n']));
	const history: readonly ChatMessage[] = [
		{ role: 'system', content: 'sys' },
		{ role: 'user', content: 'q' },
		{
			role: 'assistant',
			content: '',
			toolCalls: [{ id: 'c1', name: 'get_plan_calendar', arguments: '{}' }]
		},
		{ role: 'tool', toolCallId: 'c1', content: '{"weeks":[]}' }
	];
	await collect(mistralToolGateway(connection, deps), history);
	const body = JSON.parse(String(deps.calls[0].init.body));
	expect(body.messages[2]).toEqual({
		role: 'assistant',
		content: null,
		tool_calls: [
			{ id: 'c1', type: 'function', function: { name: 'get_plan_calendar', arguments: '{}' } }
		]
	});
	expect(body.messages[3]).toEqual({ role: 'tool', tool_call_id: 'c1', content: '{"weeks":[]}' });
});

it('maps refused keys, rate limits and server errors to athlete terms', async () => {
	const refused = scripted(new Response('{}', { status: 401 }));
	expect(await collect(mistralToolGateway(connection, refused))).toEqual([
		err('Mistral refused the API key.')
	]);
	const limited = scripted(new Response('{}', { status: 429, headers: { 'Retry-After': '30' } }));
	expect(await collect(mistralToolGateway(connection, limited))).toEqual([
		err('Mistral asks to wait 30 s before the next request.')
	]);
	const broken = scripted(new Response('{}', { status: 500 }));
	expect(await collect(mistralToolGateway(connection, broken))).toEqual([
		err('Mistral answered with an error (HTTP 500).')
	]);
	expect(failure(new Response('{}', { status: 403 }))).toBe('Mistral refused the API key.');
});

it('reports offline and unreachable without a fake reply', async () => {
	const offline = { ...scripted(sseResponse([])), online: () => false };
	expect(await collect(mistralToolGateway(connection, offline))).toEqual([
		err('Mistral is unavailable offline.')
	]);
	expect(offline.calls).toHaveLength(0);
	const down = scripted(new Error('network down'));
	expect(await collect(mistralToolGateway(connection, down))).toEqual([
		err('Cannot reach Mistral. Check the connection and try again.')
	]);
});

it('reports an unreadable reply instead of treating it as empty', async () => {
	const deps = scripted(sseResponse(['data: {not json}\n\n']));
	expect(await collect(mistralToolGateway(connection, deps))).toEqual([
		err('Mistral sent a reply this app cannot read.')
	]);
});

it('reports a tool call missing its id or name', async () => {
	const deps = scripted(
		sseResponse([
			chunk({ tool_calls: [{ index: 0, function: { arguments: '{}' } }] }),
			chunk({}, 'tool_calls')
		])
	);
	expect(await collect(mistralToolGateway(connection, deps))).toEqual([
		err('Mistral sent a tool call this app cannot read.')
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
	expect(await collect(mistralToolGateway(connection, deps))).toEqual([
		ok({ kind: 'text', text: 'partial' }),
		err('Mistral stopped mid-reply. The partial answer above is all that arrived.')
	]);
});

it('lists the models a key may use, and proves the key works', async () => {
	const deps = scripted(
		new Response(JSON.stringify({
				data: [
					{ id: 'mistral-large-latest', capabilities: { completion_chat: true } },
					{ id: 'mistral-large-latest' },
					{ id: 'mistral-embed', capabilities: { completion_chat: false } },
					{ id: 'other' }
				]
			}), {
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

it('ends the request when the athlete stops the answer', async () => {
	const stop = new AbortController();
	const calls: Call[] = [];
	const deps = scripted(sseResponse([chunk({ content: 'Hi' }), 'data: [DONE]\n\n']), calls);
	for await (const part of mistralToolGateway(connection, deps).stream(messages, [], stop.signal))
		expect(part.ok).toBe(true);
	const { signal } = calls[0]!.init;
	expect(signal!.aborted).toBe(false);
	stop.abort();
	expect(signal!.aborted).toBe(true);
});

it('stops downloading an answer nobody reads any more', async () => {
	let cancelled = false;
	const body = new ReadableStream({
		pull: (controller) => controller.enqueue(new TextEncoder().encode(chunk({ content: 'word ' }))),
		cancel: () => void (cancelled = true)
	});
	const gateway = mistralToolGateway(connection, scripted(new Response(body)));
	for await (const part of gateway.stream(messages, [])) {
		expect(part.ok).toBe(true);
		break;
	}
	expect(cancelled).toBe(true);
});
