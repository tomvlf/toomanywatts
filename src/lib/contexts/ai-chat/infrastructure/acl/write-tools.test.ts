// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { WRITE_TOOL_SCHEMAS, writeHandlers } from './write-tools';
import type { AiCommandDeps } from '../../domain/ports';
import type { ToolCall } from '../../domain/model';

const call: ToolCall = { id: 'call-1', name: 'revise_plan', arguments: '{}' };

const validCreate = JSON.stringify({
	planningMode: 'legacy',
	goal: { name: 'Gran fondo', date: '2026-09-01', priority: 'B' },
	startDate: '2026-06-01',
	availability: [{ weekday: 2, minutes: 90, sport: 'ride' }],
	periodization: 'linear',
	reason: 'The athlete asked for a plan.'
});

const validGoalCreate = JSON.stringify({
	planningMode: 'goal-directed',
	goal: { name: 'Gran fondo', date: '2026-09-01', priority: 'B' },
	templateId: 'gran-fondo',
	startDate: '2026-06-01',
	timeZone: 'Europe/Paris',
	availability: [{ weekday: 2, sport: 'ride' }, { weekday: 4 }],
	reason: 'The athlete asked for a goal-based plan.'
});

const validRevise = JSON.stringify({
	planId: 'plan-1',
	expectedRevision: 3,
	changes: [{ sessionId: 's1', workoutId: 'easy-45' }],
	reason: 'Swap Tuesday for a hard session.'
});

type Previews = Pick<AiCommandDeps, 'previewCreate' | 'previewRevise'>;

function deps(overrides: Partial<Previews> = {}) {
	const calls: { kind: string; args: unknown[] }[] = [];
	const commands: Previews & { model: () => string } = {
		previewCreate: async (command) => {
			calls.push({ kind: 'create', args: [command] });
			return ok({ weeks: 13 });
		},
		previewRevise: async (command) => {
			calls.push({ kind: 'revise', args: [command] });
			return ok({ overridden: [] });
		},
		model: () => 'mistral-large-latest',
		...overrides
	};
	return { calls, commands };
}

it('names two plan tools, both marked as writes', () => {
	expect(WRITE_TOOL_SCHEMAS.map((tool) => tool.name)).toEqual(['create_plan', 'revise_plan']);
	expect(WRITE_TOOL_SCHEMAS.every((tool) => tool.write)).toBe(true);
});

it('turns a valid create_plan call into a suggestion with its call id and model', async () => {
	const { calls, commands } = deps();
	const result = await writeHandlers(commands).create_plan(validCreate, {
		...call,
		name: 'create_plan'
	});
	expect(result.ok).toBe(true);
	expect(calls).toHaveLength(1);
	expect(calls[0].kind).toBe('create');
	expect(result.ok && result.value.proposal).toMatchObject({
		kind: 'create',
		id: 'call-1',
		model: 'mistral-large-latest'
	});
	// The model must not tell the athlete that a plan was made.
	expect(result.ok && result.value.content).toContain('Suggested, not saved');
	const command = calls[0].args[0] as Record<string, unknown>;
	expect(command.goal).toEqual({ name: 'Gran fondo', date: '2026-09-01', priority: 'B' });
	expect(command.reason).toBe('The athlete asked for a plan.');
	expect(command.planningMode).toBe('legacy');
});

it('passes a valid goal-directed create_plan command through without minutes', async () => {
	const { calls, commands } = deps();
	const result = await writeHandlers(commands).create_plan(validGoalCreate, {
		...call,
		name: 'create_plan'
	});
	expect(result.ok).toBe(true);
	expect(calls).toHaveLength(1);
	expect(calls[0].args[0]).toEqual({
		planningMode: 'goal-directed',
		goal: { name: 'Gran fondo', date: '2026-09-01', priority: 'B' },
		templateId: 'gran-fondo',
		startDate: '2026-06-01',
		timeZone: 'Europe/Paris',
		availability: [{ weekday: 2, sport: 'ride' }, { weekday: 4 }],
		reason: 'The athlete asked for a goal-based plan.'
	});
});

it('requires an explicit planningMode', async () => {
	const { calls, commands } = deps();
	const withoutMode = JSON.parse(validCreate) as Record<string, unknown>;
	delete withoutMode.planningMode;
	const result = await writeHandlers(commands).create_plan(JSON.stringify(withoutMode), call);
	expect(result.ok).toBe(false);
	if (!result.ok) expect(result.error).toContain('planningMode');
	expect(calls).toHaveLength(0);
});

it('rejects minutes, periodization and weeklyMinutes in goal-directed mode', async () => {
	const { calls, commands } = deps();
	const handlers = writeHandlers(commands);
	const base = JSON.parse(validGoalCreate) as Record<string, unknown>;
	const withMinutes = {
		...base,
		availability: [{ weekday: 2, minutes: 90 }]
	};
	expect((await handlers.create_plan(JSON.stringify(withMinutes), call)).ok).toBe(false);
	expect(
		(await handlers.create_plan(JSON.stringify({ ...base, periodization: 'linear' }), call)).ok
	).toBe(false);
	expect(
		(await handlers.create_plan(JSON.stringify({ ...base, weeklyMinutes: 300 }), call)).ok
	).toBe(false);
	expect(calls).toHaveLength(0);
});

it('requires templateId and a known timeZone in goal-directed mode', async () => {
	const { calls, commands } = deps();
	const handlers = writeHandlers(commands);
	const base = JSON.parse(validGoalCreate) as Record<string, unknown>;
	const noTemplate = { ...base };
	delete noTemplate.templateId;
	expect((await handlers.create_plan(JSON.stringify(noTemplate), call)).ok).toBe(false);
	const noZone = { ...base };
	delete noZone.timeZone;
	expect((await handlers.create_plan(JSON.stringify(noZone), call)).ok).toBe(false);
	expect(
		(await handlers.create_plan(JSON.stringify({ ...base, timeZone: 'Not/AZone' }), call)).ok
	).toBe(false);
	expect(calls).toHaveLength(0);
});

it('turns a valid revise_plan call into a suggestion, after a preview', async () => {
	const { calls, commands } = deps();
	const result = await writeHandlers(commands).revise_plan!(validRevise, call);
	const command = {
		planId: 'plan-1',
		expectedRevision: 3,
		changes: [{ sessionId: 's1', workoutId: 'easy-45' }],
		reason: 'Swap Tuesday for a hard session.'
	};
	expect(calls).toEqual([{ kind: 'revise', args: [command] }]);
	expect(result.ok && result.value.proposal).toEqual({
		kind: 'revise',
		id: 'call-1',
		model: 'mistral-large-latest',
		command
	});
});

it('reads a move, a skip and both kinds of change together, and drops empty fields', async () => {
	const { calls, commands } = deps();
	const revise = (changes: unknown[]) =>
		writeHandlers(commands).revise_plan!(
			JSON.stringify({ planId: 'p', expectedRevision: 1, changes, reason: 'r' }),
			call
		);
	await revise([
		{ sessionId: 'a', to: '2026-12-27', workoutId: '', skip: false },
		{ sessionId: 'b', skip: true, to: null },
		{ sessionId: 'c', to: '2026-12-28', workoutId: 'easy-45' }
	]);
	expect((calls[0]!.args[0] as { changes: unknown }).changes).toEqual([
		{ sessionId: 'a', to: '2026-12-27' },
		{ sessionId: 'b', skip: true },
		{ sessionId: 'c', workoutId: 'easy-45', to: '2026-12-28' }
	]);
	for (const bad of [
		{ sessionId: 'a' },
		{ sessionId: 'a', to: 'Sunday' },
		{ sessionId: 'a', skip: 'yes' },
		{ sessionId: 'a', workoutId: 5 }
	])
		expect((await revise([bad])).ok).toBe(false);
	expect(calls).toHaveLength(1);
});

it('validates arguments before calling any command', async () => {
	const { calls, commands } = deps();
	const handlers = writeHandlers(commands);
	expect((await handlers.create_plan('not json', call)).ok).toBe(false);
	expect((await handlers.create_plan('{}', call)).ok).toBe(false);
	expect(
		(
			await handlers.create_plan(
				JSON.stringify({
					planningMode: 'legacy',
					goal: { name: 'X', date: 'not-a-day', priority: 'B' },
					startDate: '2026-06-01',
					availability: [{ weekday: 2, minutes: 90 }],
					periodization: 'linear',
					reason: 'r'
				}),
				call
			)
		).ok
	).toBe(false);
	expect(
		(
			await handlers.create_plan(
				JSON.stringify({
					planningMode: 'legacy',
					goal: { name: 'X', date: '2026-09-01', priority: 'B' },
					startDate: '2026-06-01',
					availability: [{ weekday: 9, minutes: 90 }],
					periodization: 'linear',
					reason: 'r'
				}),
				call
			)
		).ok
	).toBe(false);
	expect((await handlers.revise_plan('{}', call)).ok).toBe(false);
	expect(
		(
			await handlers.revise_plan(
				JSON.stringify({ planId: 'p', expectedRevision: 1.5, changes: [], reason: 'r' }),
				call
			)
		).ok
	).toBe(false);
	expect(calls).toHaveLength(0);
});

it('gives an impossible change back to the model, not to the athlete', async () => {
	const { commands } = deps({
		previewRevise: async () =>
			err('The plan changed since it was read; read it again before revising.')
	});
	expect(await writeHandlers(commands).revise_plan(validRevise, call)).toEqual(
		err('The plan changed since it was read; read it again before revising.')
	);
});
