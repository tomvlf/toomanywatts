// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryPlanRepository, memoryDoneActivityReader } from '../../domain/memory';
import type { DoneActivity, Plan, PlannedSession, PlanWeek } from '../../domain/model';
import { MoveDays } from './move-days';

const session = (over: Partial<PlannedSession> & { id: string; date: string }): PlannedSession => ({
	status: 'planned',
	phase: 'base',
	workoutId: `w-${over.id}`,
	minutes: 60,
	intensity: 'easy',
	estimatedTss: 50,
	appliedRules: [],
	...over
});

const week = (start: string, sessions: PlannedSession[]): PlanWeek => ({
	id: `week-${start}`,
	startDate: start,
	endDate: new Date(Date.parse(`${start}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10),
	phase: 'base',
	// A high target, so a move never trips the ramp rate in these fixtures.
	targetMinutes: 500,
	scheduledMinutes: sessions.reduce((sum, item) => sum + item.minutes, 0),
	targetTss: null,
	scheduledTss: null,
	rampRate: 0,
	sessions,
	appliedRules: []
});

const plan = (over: Partial<Plan> = {}): Plan => ({
	id: 'plan',
	goal: { id: 'goal', name: 'Gran fondo', date: '2026-03-15', priority: 'A' },
	startDate: '2026-01-05',
	generatedAt: 1,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	availability: [],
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
		week('2026-01-05', [
			session({ id: 'mon', date: '2026-01-05', minutes: 45 }),
			session({ id: 'wed', date: '2026-01-07', minutes: 60, intensity: 'hard' }),
			session({ id: 'sat', date: '2026-01-10', minutes: 120 })
		]),
		week('2026-01-12', [
			session({ id: 'tue2', date: '2026-01-13', minutes: 45 }),
			session({ id: 'thu2', date: '2026-01-15', minutes: 60, intensity: 'hard' }),
			session({ id: 'sat2', date: '2026-01-17', minutes: 90 })
		])
	],
	workoutIds: [],
	appliedRules: [],
	...over
});

const activity = (over: Partial<DoneActivity> & { id: string; day: string }): DoneActivity => ({
	sport: 'ride',
	durationMinutes: 60,
	tss: 40,
	simulated: false,
	name: null,
	...over
});

const repoWith = async (saved: Plan) => {
	const repo = new MemoryPlanRepository();
	await repo.saveGenerated(saved, {
		id: 'audit',
		planId: saved.id,
		at: 1,
		kind: 'plan-generated',
		explanation: 'Plan generated.',
		confidence: 'low',
		appliedRules: []
	});
	return repo;
};

/** Wednesday 2026-01-07 at noon UTC. */
const clock = fixedClock(Date.parse('2026-01-07T12:00:00Z'));
const read = (repo: MemoryPlanRepository, activities: readonly DoneActivity[] = []) =>
	MoveDays(repo, memoryDoneActivityReader(activities), clock);

describe('the offered days and their words', () => {
	it('offers the domain days with Free, Swap with, and what else is on the day', async () => {
		const repo = await repoWith(plan());
		const result = await read(repo, [
			activity({ id: 'a1', day: '2026-01-12', name: 'Morning ride' }),
			activity({ id: 'a2', day: '2026-01-14' })
		])('plan', 'sat');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const byDate = Object.fromEntries(result.value.map((view) => [view.date, view]));
		// The workout's own day is not offered; the past is not offered.
		expect(byDate['2026-01-10']).toBeUndefined();
		expect(byDate['2026-01-06']).toBeUndefined();
		expect(byDate['2026-01-07']).toMatchObject({
			hold: 'Swap with hard ride',
			warning: null
		});
		expect(byDate['2026-01-07']!.swapsWith?.id).toBe('wed');
		expect(byDate['2026-01-08']).toMatchObject({ hold: 'Free', swapsWith: null });
		expect(byDate['2026-01-12']).toMatchObject({ hold: 'Morning ride' });
		expect(byDate['2026-01-14']).toMatchObject({ hold: 'Ride' });
		expect(byDate['2026-01-13']).toMatchObject({ hold: 'Swap with easy ride' });
	});

	it('gives the coach rule a move goes past in a few words', async () => {
		const repo = await repoWith(plan());
		const result = await read(repo)('plan', 'wed');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		// Moving Wednesday's hard session to the 14th puts it a day before Thursday's hard one.
		expect(result.value.find((view) => view.date === '2026-01-14')).toMatchObject({
			warning: 'Two hard days in a row'
		});
		expect(result.value.find((view) => view.date === '2026-01-08')!.warning).toBeNull();
	});

	it('never offers the goal day, even inside the plan', async () => {
		const repo = await repoWith(
			plan({ goal: { id: 'goal', name: 'Gran fondo', date: '2026-01-09', priority: 'A' } })
		);
		const result = await read(repo)('plan', 'sat');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.some((view) => view.date === '2026-01-09')).toBe(false);
		// Its neighbours are still offered.
		expect(result.value.some((view) => view.date === '2026-01-08')).toBe(true);
		expect(result.value.some((view) => view.date === '2026-01-11')).toBe(true);
	});
});

describe('the best day', () => {
	it('is the nearest free day, the earlier one when two are equally near', async () => {
		const repo = await repoWith(plan());
		const result = await read(repo)('plan', 'sat');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		// The 9th and the 11th are both one day from the 10th; the earlier wins.
		expect(result.value.filter((view) => view.best).map((view) => view.date)).toEqual([
			'2026-01-09'
		]);
	});

	it('skips a day with an Intervals.icu workout', async () => {
		const repo = await repoWith(plan());
		const result = await MoveDays(repo, memoryDoneActivityReader([]), clock)('plan', 'sat', [
			{ id: 'x', day: '2026-01-09', name: 'Tempo', type: 'Ride', minutes: 45, load: null }
		]);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.filter((view) => view.best).map((view) => view.date)).toEqual([
			'2026-01-11'
		]);
		expect(result.value.find((view) => view.date === '2026-01-09')).toMatchObject({
			hold: 'Tempo',
			best: false
		});
	});

	it('is nobody when every offered day holds something', async () => {
		const repo = await repoWith(plan());
		const busy = [
			'2026-01-08',
			'2026-01-09',
			'2026-01-11',
			'2026-01-12',
			'2026-01-14',
			'2026-01-16'
		].map((day, index) => activity({ id: `a${index}`, day }));
		const result = await read(repo, busy)('plan', 'sat');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.every((view) => !view.best)).toBe(true);
	});
});

describe("the plan's own day", () => {
	it("reads today in the plan's time zone, not UTC", async () => {
		// 02:00 UTC on the 8th is 21:00 on the 7th in New York.
		const local = plan({ dateFrame: 'local', timeZone: 'America/New_York' });
		const repo = await repoWith(local);
		const lateClock = fixedClock(Date.parse('2026-01-08T02:00:00Z'));
		const result = await MoveDays(repo, memoryDoneActivityReader([]), lateClock)('plan', 'sat');
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		// In New York today is still the 7th, so the 7th is offered; in UTC it would be over.
		expect(result.value[0]!.date).toBe('2026-01-07');
		const utc = await MoveDays(
			await repoWith(plan()),
			memoryDoneActivityReader([]),
			lateClock
		)('plan', 'sat');
		expect(utc.ok && utc.value[0]!.date).toBe('2026-01-08');
	});
});

describe('what cannot be read', () => {
	it('refuses a missing plan and a session that is gone', async () => {
		const repo = new MemoryPlanRepository();
		expect(await read(repo)('plan', 'sat')).toEqual({
			ok: false,
			error: 'Your plan was not found.'
		});
		const saved = await repoWith(plan());
		expect(await read(saved)('plan', 'gone')).toEqual({
			ok: false,
			error: 'That workout is no longer in your plan.'
		});
	});
});
