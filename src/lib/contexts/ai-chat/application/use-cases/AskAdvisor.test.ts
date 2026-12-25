// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { scriptedToolGateway, type ToolHandler } from '../../domain/ports';
import type { AskOptions, ChatMessage, ToolSchema } from '../../domain/model';
import { AskAdvisor, DEFAULT_SYSTEM_PROMPT, MAX_TOOL_ROUNDS } from './AskAdvisor';

const tools: readonly ToolSchema[] = [
	{
		name: 'get_plan_calendar',
		description: 'Read the plan calendar.',
		parameters: { type: 'object' }
	}
];

type Gateway = Parameters<typeof AskAdvisor>[0]['gateway'];

function deps(overrides: Partial<Parameters<typeof AskAdvisor>[0]> = {}) {
	const calls: { messages: readonly ChatMessage[]; tools: readonly ToolSchema[] }[] = [];
	const inner = overrides.gateway ?? scriptedToolGateway([]);
	const recording: Gateway = {
		async *stream(messages, tools) {
			calls.push({ messages: [...messages], tools });
			yield* inner.stream(messages, tools);
		}
	};
	const rest = { ...overrides };
	delete rest.gateway;
	return {
		calls,
		deps: {
			gateway: recording,
			tools,
			handlers: {} as Record<string, ToolHandler>,
			riding: () => false,
			readAttachment: async () => err('no attachment reader'),
			...rest
		}
	};
}

async function collect(
	ask: ReturnType<typeof AskAdvisor>,
	question = 'Why?',
	options: AskOptions = {}
) {
	const parts = [];
	for await (const part of ask(question, options)) parts.push(part);
	return parts;
}

it('refuses during a ride before any gateway call', async () => {
	const { deps: d, calls } = deps({ riding: () => true });
	expect(await collect(AskAdvisor(d))).toEqual([err('AI is unavailable during a ride.')]);
	expect(calls).toHaveLength(0);
});

it('rejects an invalid sport before any gateway call', async () => {
	const { deps: d, calls } = deps();
	expect(await collect(AskAdvisor(d), 'Why?', { sports: ['unknown'] })).toEqual([
		err('Unsupported sport: unknown')
	]);
	expect(calls).toHaveLength(0);
});

it('streams text deltas and ends when the model asks for no tools', async () => {
	const { deps: d, calls } = deps({
		gateway: scriptedToolGateway([
			ok({ kind: 'text', text: 'Easy ' }),
			ok({ kind: 'text', text: 'week.' })
		])
	});
	expect(await collect(AskAdvisor(d))).toEqual([
		ok({ kind: 'text', text: 'Easy ' }),
		ok({ kind: 'text', text: 'week.' })
	]);
	expect(calls).toHaveLength(1);
	const first = calls[0].messages;
	expect(first[0]).toEqual({ role: 'system', content: DEFAULT_SYSTEM_PROMPT });
	expect(first.at(-1)).toEqual({ role: 'user', content: 'Why?' });
	expect(calls[0].tools).toEqual(tools);
});

it('adds the sport prefix to the user message', async () => {
	const { deps: d, calls } = deps({ gateway: scriptedToolGateway([]) });
	await collect(AskAdvisor(d), 'Why?', { sports: ['ride'] });
	expect(calls[0].messages.at(-1)?.content).toContain('Sport: Ride (W)');
});

it('reads an attachment, sends it, and reports an unreadable one', async () => {
	const { deps: d, calls } = deps({
		gateway: scriptedToolGateway([]),
		readAttachment: async (ref) => ok(`workout ${ref.id} summary`)
	});
	await collect(AskAdvisor(d), 'Why?', { attachment: { kind: 'workout', id: 'w1' } });
	expect(calls[0].messages.at(-1)?.content).toBe('Attached workout w1:\nworkout w1 summary');
	const failing = deps({
		gateway: scriptedToolGateway([]),
		readAttachment: async () => err('Workout not found.')
	});
	expect(
		await collect(AskAdvisor(failing.deps), 'Why?', { attachment: { kind: 'workout', id: 'w1' } })
	).toEqual([err('Workout not found.')]);
	expect(failing.calls).toHaveLength(0);
});

it('runs a tool call locally, sends the result back and streams the final answer', async () => {
	const rounds: ChatMessage[][] = [];
	const gateway: Gateway = {
		async *stream(messages) {
			rounds.push([...messages]);
			if (rounds.length === 1) {
				yield ok({
					kind: 'tool',
					call: {
						id: 'c1',
						name: 'get_plan_calendar',
						arguments: '{"from":"2026-01-01","to":"2026-01-07"}'
					}
				});
			} else yield ok({ kind: 'text', text: 'Your week looks steady.' });
		}
	};
	const seen: string[] = [];
	const handler: ToolHandler = async (args) => {
		seen.push(args);
		return ok('{"weeks":[]}');
	};
	const { deps: d } = deps({ gateway, handlers: { get_plan_calendar: handler } });
	expect(await collect(AskAdvisor(d))).toEqual([
		ok({ kind: 'tool', name: 'get_plan_calendar', ok: true }),
		ok({ kind: 'text', text: 'Your week looks steady.' })
	]);
	expect(seen).toEqual(['{"from":"2026-01-01","to":"2026-01-07"}']);
	expect(rounds).toHaveLength(2);
	// Round two carries the assistant tool call and its result back to the model.
	const second = rounds[1];
	expect(second.at(-2)).toMatchObject({ role: 'assistant', toolCalls: [{ id: 'c1' }] });
	expect(second.at(-1)).toEqual({
		role: 'tool',
		toolCallId: 'c1',
		content: '{"weeks":[]}'
	});
});

it('reports a tool failure to the panel and to the model', async () => {
	let round = 0;
	const gateway: Gateway = {
		async *stream() {
			if (++round === 1)
				yield ok({ kind: 'tool', call: { id: 'c1', name: 'get_plan_calendar', arguments: '{}' } });
			else yield ok({ kind: 'text', text: 'Could not read it.' });
		}
	};
	const { deps: d } = deps({
		gateway,
		handlers: { get_plan_calendar: async () => err('Cannot load the latest coaching plan.') }
	});
	expect(await collect(AskAdvisor(d))).toEqual([
		ok({ kind: 'tool', name: 'get_plan_calendar', ok: false }),
		ok({ kind: 'text', text: 'Could not read it.' })
	]);
});

it('answers an unknown tool with an error instead of crashing', async () => {
	let round = 0;
	const rounds: ChatMessage[][] = [];
	const gateway: Gateway = {
		async *stream(messages) {
			rounds.push([...messages]);
			if (++round === 1)
				yield ok({ kind: 'tool', call: { id: 'c1', name: 'not_a_tool', arguments: '{}' } });
			else yield ok({ kind: 'text', text: 'done' });
		}
	};
	const { deps: d } = deps({ gateway });
	expect(await collect(AskAdvisor(d))).toEqual([
		ok({ kind: 'tool', name: 'not_a_tool', ok: false }),
		ok({ kind: 'text', text: 'done' })
	]);
	expect(rounds[1].at(-1)?.content).toBe('Error: Unknown tool: not_a_tool');
});

it('stops after too many tool rounds', async () => {
	const gateway: Gateway = {
		async *stream() {
			yield ok({ kind: 'tool', call: { id: 'c1', name: 'get_plan_calendar', arguments: '{}' } });
		}
	};
	const { deps: d } = deps({
		gateway,
		handlers: { get_plan_calendar: async () => ok('{}') },
		maxRounds: MAX_TOOL_ROUNDS
	});
	const parts = await collect(AskAdvisor(d));
	expect(parts.at(-1)).toEqual(err('The advisor stopped: too many tool rounds in one question.'));
	expect(parts.filter((p) => p.ok && p.value.kind === 'tool')).toHaveLength(MAX_TOOL_ROUNDS);
});

it('propagates a gateway failure mid-answer', async () => {
	const { deps: d } = deps({
		gateway: scriptedToolGateway([
			ok({ kind: 'text', text: 'partial' }),
			err('Mistral stopped mid-reply.')
		])
	});
	expect(await collect(AskAdvisor(d))).toEqual([
		ok({ kind: 'text', text: 'partial' }),
		err('Mistral stopped mid-reply.')
	]);
});

it('passes the tool call to the handler', async () => {
	let round = 0;
	const seen: { id: string }[] = [];
	const gateway: Gateway = {
		async *stream() {
			if (++round === 1)
				yield ok({ kind: 'tool', call: { id: 'c9', name: 'get_plan_calendar', arguments: '{}' } });
			else yield ok({ kind: 'text', text: 'done' });
		}
	};
	const { deps: d } = deps({
		gateway,
		handlers: {
			get_plan_calendar: async (_args, call) => {
				seen.push(call);
				return ok('{}');
			}
		}
	});
	await collect(AskAdvisor(d));
	expect(seen.map((call) => call.id)).toEqual(['c9']);
});

it('caps write tools per question and stops the turn', async () => {
	const writeTools: readonly ToolSchema[] = [
		{ name: 'revise_plan', description: 'Revise.', parameters: {}, write: true }
	];
	let round = 0;
	const gateway: Gateway = {
		async *stream() {
			yield ok({
				kind: 'tool',
				call: { id: `c${++round}`, name: 'revise_plan', arguments: '{}' }
			});
		}
	};
	const { deps: d } = deps({
		gateway,
		tools: writeTools,
		handlers: { revise_plan: async () => ok('{}') },
		maxWrites: 2
	});
	const parts = await collect(AskAdvisor(d));
	expect(parts.at(-1)).toEqual(err('The advisor stopped: too many plan changes in one question.'));
	expect(parts.filter((p) => p.ok && p.value.kind === 'tool')).toHaveLength(2);
});

it('does not count read-only tools toward the write cap', async () => {
	let round = 0;
	const gateway: Gateway = {
		async *stream() {
			if (++round <= 3)
				yield ok({
					kind: 'tool',
					call: { id: `c${round}`, name: 'get_plan_calendar', arguments: '{}' }
				});
			else yield ok({ kind: 'text', text: 'done' });
		}
	};
	const { deps: d } = deps({
		gateway,
		handlers: { get_plan_calendar: async () => ok('{}') },
		maxWrites: 1
	});
	const parts = await collect(AskAdvisor(d));
	expect(parts.at(-1)).toEqual(ok({ kind: 'text', text: 'done' }));
});
