// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { DoneActivity, Plan, PlannedSession } from '../model';
import { pairSessions } from './session-match';

const session = (id: string, date: string, minutes: number, over: Partial<PlannedSession> = {}) =>
	({ id, date, minutes, sport: 'ride', status: 'planned', ...over }) as PlannedSession;
const plan = (sessions: PlannedSession[], over: Partial<Plan> = {}) =>
	({ id: 'p', weeks: [{ sessions }], ...over }) as unknown as Plan;
const done = (
	id: string,
	day: string,
	durationMinutes: number | null,
	over: Partial<DoneActivity> = {}
) =>
	({
		id,
		day,
		durationMinutes,
		sport: 'ride',
		tss: null,
		simulated: false,
		...over
	}) as DoneActivity;

it('pairs each open session with the same-day, same-sport activity closest to its minutes', () => {
	const pairs = pairSessions(
		plan([
			session('long', '2026-01-03', 120),
			session('short', '2026-01-03', 45),
			session('run', '2026-01-04', 40, { sport: 'run' }),
			session('done', '2026-01-05', 60, { status: 'completed' })
		]),
		[
			done('a', '2026-01-03', 50),
			done('b', '2026-01-03', 110),
			done('c', '2026-01-04', 40),
			done('d', '2026-01-05', 60)
		],
		new Set()
	);
	expect(pairs.map((pair) => [pair.session.id, pair.activityId])).toEqual([
		['short', 'a'],
		['long', 'b']
	]);
});

it('skips simulated, taken and undone pairs, and unknown durations come last', () => {
	const sessions = [session('s', '2026-01-03', 60)];
	const activities = [
		done('sim', '2026-01-03', 60, { simulated: true }),
		done('taken', '2026-01-03', 60),
		done('undone', '2026-01-03', 60),
		done('unknown', '2026-01-03', null)
	];
	const rejectedMatches = [{ plannedSessionId: 's', recordingId: 'undone' }];
	expect(
		pairSessions(plan(sessions, { rejectedMatches }), activities, new Set(['taken'])).map(
			(pair) => pair.activityId
		)
	).toEqual(['unknown']);
	expect(
		pairSessions(
			plan(sessions),
			[done('y', '2026-01-03', 70), done('x', '2026-01-03', 50)],
			new Set()
		).map((pair) => pair.activityId)
	).toEqual(['x']);
});
