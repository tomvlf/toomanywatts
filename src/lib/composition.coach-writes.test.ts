// SPDX-License-Identifier: Apache-2.0
// How the composition root runs coaching writes: which ones start, why, and never two at once.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { application, bus } from '$lib/composition';
import { openTrainingDB } from './contexts/persistence/infrastructure/database';
import type { Plan } from './contexts/coaching/domain/model';

/** Both plan-changing use cases, observed on their way through the real composition. */
const seen = vi.hoisted(() => ({
	goalReasons: [] as { id: string; explanation: string }[],
	running: 0,
	mostAtOnce: 0
}));

vi.mock('./contexts/coaching/application/use-cases/AdaptGoalPlan', () => ({
	AdaptGoalPlan: () => async (_input: unknown, audit: { id: string; explanation: string }) => {
		seen.goalReasons.push(audit);
		return { ok: true, value: null };
	}
}));

vi.mock('./contexts/coaching/application/use-cases/AdaptAfterMissedSessions', async (load) => {
	const actual =
		await load<
			typeof import('./contexts/coaching/application/use-cases/AdaptAfterMissedSessions')
		>();
	return {
		...actual,
		AdaptAfterMissedSessions: (
			...deps: Parameters<typeof actual.AdaptAfterMissedSessions>
		): ReturnType<typeof actual.AdaptAfterMissedSessions> => {
			const adapt = actual.AdaptAfterMissedSessions(...deps);
			return async (...input) => {
				seen.running++;
				seen.mostAtOnce = Math.max(seen.mostAtOnce, seen.running);
				// Long enough for a write that does not wait its turn to be caught in the act.
				await new Promise((resolve) => setTimeout(resolve, 20));
				try {
					return await adapt(...input);
				} finally {
					seen.running--;
				}
			};
		}
	};
});

vi.mock('./contexts/coaching/application/use-cases/ChangePlanByHand', async (load) => {
	const actual =
		await load<typeof import('./contexts/coaching/application/use-cases/ChangePlanByHand')>();
	return {
		...actual,
		ChangePlanByHand: (
			...deps: Parameters<typeof actual.ChangePlanByHand>
		): ReturnType<typeof actual.ChangePlanByHand> => {
			const change = actual.ChangePlanByHand(...deps);
			return async (...input) => {
				seen.running++;
				seen.mostAtOnce = Math.max(seen.mostAtOnce, seen.running);
				// Long enough for a write that does not wait its turn to be caught in the act.
				await new Promise((resolve) => setTimeout(resolve, 20));
				try {
					return await change(...input);
				} finally {
					seen.running--;
				}
			};
		}
	};
});

const now = Date.UTC(2026, 0, 3, 12);
const session = (id: string, date: string) => ({
	id,
	date,
	status: 'planned' as const,
	phase: 'base' as const,
	workoutId: 'cadence',
	minutes: 30,
	intensity: 'easy' as const,
	estimatedTss: 35,
	appliedRules: []
});
const plan = (values: Partial<Plan>): Plan => ({
	id: 'plan',
	goal: { id: 'event', name: 'Event', date: '2026-03-01', priority: 'A' },
	startDate: '2026-01-01',
	generatedAt: now - 1000,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	availability: [{ weekday: 1, minutes: 45 }],
	polarizationTargets: null,
	evidence: {
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	},
	confidence: 'low',
	weeks: [
		{
			id: 'week',
			startDate: '2026-01-01',
			endDate: '2026-01-07',
			phase: 'base',
			targetMinutes: 90,
			scheduledMinutes: 90,
			targetTss: null,
			scheduledTss: null,
			rampRate: 0,
			sessions: [
				session('first', '2026-01-01'),
				session('second', '2026-01-02'),
				session('today', '2026-01-03')
			],
			appliedRules: []
		}
	],
	workoutIds: ['cadence'],
	appliedRules: [],
	...values
});
const save = async (row: Plan) => {
	const db = await openTrainingDB();
	await db.put('coaching.plan', row);
	db.close();
};

beforeEach(() => {
	vi.spyOn(Date, 'now').mockReturnValue(now);
});
afterEach(() => vi.restoreAllMocks());

it('recalculates an event plan once on opening, and blames coverage only when you declare it', async () => {
	await save(plan({ id: 'event-plan', planningMode: 'goal-directed' }));
	const app = await application();
	await vi.waitFor(() => expect(seen.goalReasons).not.toEqual([]));
	// Anything else that opening the app started has run once a later write has had its turn.
	await app.unlinkSessionMatch('event-plan', 'none');
	expect(seen.goalReasons).toEqual([
		{
			id: expect.stringMatching(/^opened:/),
			explanation: 'Coach recalculated the weeks after today when the app opened.'
		}
	]);

	expect(await app.declareRecordingCoverage('2026-01-01')).toMatchObject({ ok: true });
	expect(seen.goalReasons).toHaveLength(2);
	expect(seen.goalReasons[1]!.explanation).toBe(
		'Coach checked the plan after you declared complete recording from 2026-01-01.'
	);
	expect(await app.declareRecordingCoverage(null)).toMatchObject({ ok: true });
});

it('lets a confirmed missed session wait for the automatic checks, so neither is lost', async () => {
	await save(plan({ id: 'season-plan', generatedAt: now }));
	const app = await application();
	const failures: string[] = [];
	const stop = bus.on('BackgroundTaskFailed', ({ message }) => failures.push(message));

	const [checkedIn, first, second] = await Promise.all([
		app.checkInWellness({ sleep: 2, fatigue: 2, stress: 2, soreness: 2 }),
		app.adaptAfterMissedSessions({ planId: 'season-plan', missedSessionIds: ['first'] }),
		app.adaptAfterMissedSessions({ planId: 'season-plan', missedSessionIds: ['second'] })
	]);
	stop();

	expect([checkedIn.ok, first.ok, second.ok]).toEqual([true, true, true]);
	expect(failures).toEqual([]);
	expect(seen.mostAtOnce).toBe(1);
	const db = await openTrainingDB();
	const saved = await db.get('coaching.plan', 'season-plan');
	db.close();
	expect(saved?.weeks[0].sessions.map(({ status }: { status: string }) => status)).toEqual([
		'missed',
		'missed',
		'planned'
	]);
});

it('a change by hand waits its turn behind the other coach writes', async () => {
	// Its own plan ID: the adaptation audit is replayed per plan, day, sessions and clock.
	await save(plan({ id: 'hand-plan', generatedAt: now }));
	const app = await application();
	const failures: string[] = [];
	const stop = bus.on('BackgroundTaskFailed', ({ message }) => failures.push(message));

	const [changed, adapted] = await Promise.all([
		app.changePlanByHand('hand-plan', { kind: 'skip', sessionId: 'today' }),
		app.adaptAfterMissedSessions({ planId: 'hand-plan', missedSessionIds: ['first'] })
	]);
	stop();

	expect(changed.ok).toBe(true);
	expect(adapted.ok).toBe(true);
	expect(failures).toEqual([]);
	expect(seen.mostAtOnce).toBe(1);
	const db = await openTrainingDB();
	const saved = await db.get('coaching.plan', 'hand-plan');
	db.close();
	expect(saved?.weeks[0].sessions.map(({ status }: { status: string }) => status)).toEqual([
		'missed',
		'planned',
		'missed'
	]);
});
