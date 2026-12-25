// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { INSPECT_TOOL_SCHEMAS, inspectHandlers, readAttachment, serialize } from './advisor-tools';
import type { AttachmentDeps, InspectDeps, ToolHandler } from '../../domain/ports';

/** Inspect handlers ignore the call; the runner satisfies the two-argument contract. */
const run = (handler: ToolHandler, args: string) =>
	handler(args, { id: 'c1', name: 'tool', arguments: args });

const inspect: InspectDeps = {
	planCalendar: async (from, to) => ok({ from, to, weeks: [] }),
	workouts: async (sport, wish) => ok({ sport, wish }),
	goalTemplates: async () => ok([{ id: 'gran-fondo' }]),
	activityDetail: async (id) => ok({ id, sport: 'ride' }),
	planningHistory: async () => ok([{ week: '2026-W01' }])
};

it('names five read-only tools, none of them writes', () => {
	expect(INSPECT_TOOL_SCHEMAS.map((tool) => tool.name)).toEqual([
		'get_plan_calendar',
		'list_workouts',
		'list_goal_templates',
		'get_activity_summary',
		'get_planning_history'
	]);
	expect(INSPECT_TOOL_SCHEMAS.every((tool) => !tool.write)).toBe(true);
});

it('serializes results as JSON without truncation', () => {
	expect(serialize({ a: 1 })).toBe('{"a":1}');
	const big = serialize({ text: 'x'.repeat(20_000) });
	expect(big).toBe(`{"text":"${'x'.repeat(20_000)}"}`);
});

it('runs each inspect handler, serializes what goes back and names what was sent', async () => {
	const handlers = inspectHandlers(inspect);
	expect(await run(handlers.get_plan_calendar!, '{"from":"2026-01-01","to":"2026-01-07"}')).toEqual(
		ok({
			content: '{"from":"2026-01-01","to":"2026-01-07","weeks":[]}',
			sent: { name: 'Your calendar', detail: '1 Jan to 7 Jan' }
		})
	);
	expect(
		await run(handlers.list_workouts!, '{"sport":"ride","minutes":45,"effort":"easy"}')
	).toEqual(
		ok({
			content: '{"sport":"ride","wish":{"minutes":45,"effort":"easy"}}',
			sent: { name: 'The Library', detail: 'A few workouts' }
		})
	);
	expect(await run(handlers.list_goal_templates!, '{}')).toMatchObject(
		ok({ content: '[{"id":"gran-fondo"}]' })
	);
	expect(await run(handlers.get_activity_summary!, '{"activityId":"a1"}')).toMatchObject(
		ok({ content: '{"id":"a1","sport":"ride"}', sent: { name: 'One activity' } })
	);
	expect(await run(handlers.get_planning_history!, '{}')).toMatchObject(
		ok({ content: '[{"week":"2026-W01"}]', sent: { name: 'Your training' } })
	);
});

it('validates arguments before calling any reader', async () => {
	const handlers = inspectHandlers(inspect);
	expect((await run(handlers.get_plan_calendar, 'not json')).ok).toBe(false);
	expect((await run(handlers.get_plan_calendar, '{"from":"2026-01-01"}')).ok).toBe(false);
	expect((await run(handlers.list_workouts, '{"sport":"teleport"}')).ok).toBe(false);
	expect(await run(handlers.list_workouts, '{"sport":"teleport"}')).toEqual(err('Unknown sport.'));
	expect((await run(handlers.list_workouts!, '{"sport":"ride","minutes":-5}')).ok).toBe(false);
	expect((await run(handlers.list_workouts!, '{"sport":"ride","effort":"brutal"}')).ok).toBe(false);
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
