// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import {
	INSPECT_TOOL_SCHEMAS,
	inspectHandlers,
	readAttachment,
	serializeCapped,
	TOOL_RESULT_CAP_BYTES
} from './advisor-tools';
import type { AttachmentDeps, InspectDeps, ToolHandler } from '../../domain/ports';

/** Inspect handlers ignore the call; the runner satisfies the two-argument contract. */
const run = (handler: ToolHandler, args: string) =>
	handler(args, { id: 'c1', name: 'tool', arguments: args });

const inspect: InspectDeps = {
	planCalendar: async (from, to) => ok({ from, to, weeks: [] }),
	workoutCatalog: async (sport) => ok({ sport, items: [] }),
	activityDetail: async (id) => ok({ id, sport: 'ride' }),
	planningHistory: async () => ok([{ week: '2026-W01' }])
};

it('names four read-only tools, none of them writes', () => {
	expect(INSPECT_TOOL_SCHEMAS.map((tool) => tool.name)).toEqual([
		'get_plan_calendar',
		'list_workouts',
		'get_activity_summary',
		'get_planning_history'
	]);
	expect(INSPECT_TOOL_SCHEMAS.every((tool) => !tool.write)).toBe(true);
});

it('serializes results as capped JSON and truncates with a marker', () => {
	expect(serializeCapped({ a: 1 })).toBe('{"a":1}');
	const big = serializeCapped({ text: 'x'.repeat(TOOL_RESULT_CAP_BYTES * 2) });
	expect(new TextEncoder().encode(big).length).toBeLessThanOrEqual(TOOL_RESULT_CAP_BYTES);
	expect(big.endsWith('…[truncated]')).toBe(true);
});

it('runs each inspect handler and caps what goes back', async () => {
	const handlers = inspectHandlers(inspect);
	expect(await run(handlers.get_plan_calendar, '{"from":"2026-01-01","to":"2026-01-07"}')).toEqual(
		ok('{"from":"2026-01-01","to":"2026-01-07","weeks":[]}')
	);
	expect(await run(handlers.list_workouts, '{"sport":"ride"}')).toEqual(
		ok('{"sport":"ride","items":[]}')
	);
	expect(await run(handlers.get_activity_summary, '{"activityId":"a1"}')).toEqual(
		ok('{"id":"a1","sport":"ride"}')
	);
	expect(await run(handlers.get_planning_history, '{}')).toEqual(ok('[{"week":"2026-W01"}]'));
});

it('validates arguments before calling any reader', async () => {
	const handlers = inspectHandlers(inspect);
	expect((await run(handlers.get_plan_calendar, 'not json')).ok).toBe(false);
	expect((await run(handlers.get_plan_calendar, '{"from":"2026-01-01"}')).ok).toBe(false);
	expect((await run(handlers.list_workouts, '{"sport":"teleport"}')).ok).toBe(false);
	expect(await run(handlers.list_workouts, '{"sport":"teleport"}')).toEqual(err('Unknown sport.'));
	expect((await run(handlers.get_activity_summary, '{}')).ok).toBe(false);
});

it('propagates a reader failure instead of guessing', async () => {
	const failing: InspectDeps = {
		...inspect,
		activityDetail: async () => err('Activity not found.')
	};
	expect(await run(inspectHandlers(failing).get_activity_summary, '{"activityId":"a1"}')).toEqual(
		err('Activity not found.')
	);
});

const attachment: AttachmentDeps = {
	getWorkout: async (id) => ok({ id, name: 'Endurance' }),
	activityDetail: async (id) => ok({ id }),
	planCalendar: async (from, to) => ok({ from, to }),
	today: () => '2026-06-15'
};

it('serializes workout and activity attachments', async () => {
	const read = readAttachment(attachment);
	expect(await read({ kind: 'workout', id: 'w1' })).toEqual(ok('{"id":"w1","name":"Endurance"}'));
	expect(await read({ kind: 'activity', id: 'a1' })).toEqual(ok('{"id":"a1"}'));
});

it('reads a plan attachment as the calendar around today', async () => {
	const read = readAttachment(attachment);
	expect(await read({ kind: 'plan', id: 'p1' })).toEqual(
		ok('{"from":"2026-05-11","to":"2027-05-11"}')
	);
});

it('reports an unreadable attachment', async () => {
	const read = readAttachment({ ...attachment, getWorkout: async () => err('Workout not found.') });
	expect(await read({ kind: 'workout', id: 'w1' })).toEqual(err('Workout not found.'));
});
