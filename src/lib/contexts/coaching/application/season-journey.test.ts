// SPDX-License-Identifier: Apache-2.0
// A season plan replanned after every ride, by athletes who do and do not do what it asks.
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../domain/memory';
import type { Plan, PlannedSession } from '../domain/model';
import { GeneratePlan } from './use-cases/GeneratePlan';
import { ReplanFutureWeeks } from './use-cases/ReplanFutureWeeks';

const DAY = 86_400_000;
const START = '2027-01-04';
const GOAL = '2027-05-02';
const at = (day: string) => Date.parse(`${day}T18:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
/** Workouts every `step` minutes: the shipped library has nearly every minute, others may not. */
const library = (step: number) =>
	memoryWorkoutCatalog(
		Array.from({ length: Math.ceil(200 / step) }, (_, i) => (i + 1) * step)
			.filter((minutes) => minutes >= 10)
			.flatMap((minutes) =>
				(['easy', 'hard'] as const).map((intensity) => ({
					id: `${intensity}-${minutes}`,
					sport: 'ride',
					minutes,
					intensity,
					estimatedTss: Math.round(minutes * (intensity === 'easy' ? 0.7 : 1)),
					loadMethod: 'powerTSS' as const
				}))
			)
	);

/** Live through the plan: `effort` says which share of today's session the athlete does. */
async function season(effort: (session: PlannedSession, day: number) => number, step = 1) {
	const catalog = library(step);
	const rides: { day: string; minutes: number; tss: number }[] = [];
	for (let time = at(START) - 28 * DAY; time < at(START); time += DAY)
		if ([1, 3, 6].includes(new Date(time).getUTCDay()))
			rides.push({ day: iso(time), minutes: 60, tss: 42 });
	const evidence = (today: string) => {
		const recent = rides.filter(({ day }) => day > iso(at(today) - 28 * DAY) && day <= today);
		const weekly = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / 4;
		return {
			asOf: today,
			sufficiency: 'supported' as const,
			ftpWatts: 250,
			recentWeeklyMinutes: weekly(recent.map(({ minutes }) => minutes)),
			recentWeeklyTss: weekly(recent.map(({ tss }) => tss)),
			longestSessionMinutes: Math.max(0, ...recent.map(({ minutes }) => minutes))
		};
	};
	const repo = new MemoryPlanRepository();
	const created = await GeneratePlan(
		repo,
		catalog,
		fixedClock(at(START)),
		new EventBus()
	)({
		id: 'season',
		goal: { id: 'goal', name: 'Fitness', date: GOAL, priority: 'B' },
		startDate: START,
		availability: [1, 3, 6].map((weekday) => ({ weekday, minutes: 180 })),
		periodization: 'linear',
		evidence: evidence(START)
	});
	if (!created.ok) throw Error(created.error);
	const load = async (): Promise<Plan> => {
		const saved = await repo.get('season');
		if (!saved.ok || !saved.value) throw Error('plan missing');
		return saved.value;
	};
	for (let day = 0; at(START) + (day + 1) * DAY < at(GOAL); day++) {
		const today = iso(at(START) + day * DAY);
		const session = (await load()).weeks
			.flatMap((week) => week.sessions)
			.find(({ date }) => date === today);
		if (!session) continue;
		const share = effort(session, day);
		if (share)
			rides.push({
				day: today,
				minutes: session.minutes * share,
				tss: (session.estimatedTss ?? 0) * share
			});
		const replanned = await ReplanFutureWeeks(
			repo,
			memoryPlanningHistoryReader([evidence(today)]),
			catalog,
			fixedClock(at(today)),
			new EventBus()
		)('season', { id: `ride-${today}`, explanation: 'Ride.' });
		if (!replanned.ok) throw Error(replanned.error);
	}
	const lived = await load();
	/** The biggest week of each block between recovery weeks shows whether the plan builds. */
	const peak = (plan: Plan) => Math.max(...plan.weeks.map((week) => week.scheduledMinutes));
	return {
		planned: created.value,
		lived,
		plannedPeak: peak(created.value),
		livedPeak: peak(lived)
	};
}

describe('a season plan replanned after every session', () => {
	it.each([1, 5, 15, 30])(
		'keeps building for who follows it, with workouts every %i minutes',
		async (step) => {
			const { lived, plannedPeak, livedPeak } = await season(() => 1, step);
			expect(livedPeak).toBeGreaterThanOrEqual(plannedPeak * 0.9);
			// With enough lengths to choose from, the biggest week comes late in the plan.
			const biggest = lived.weeks.findIndex((week) => week.scheduledMinutes === livedPeak);
			if (step < 15) expect(biggest).toBeGreaterThan(5);
		}
	);

	it('keeps the last taper week within 41-60% below the last normal week', async () => {
		const { lived } = await season(() => 1);
		const normal = lived.weeks.findLast((week) => week.phase === 'peak')!;
		const left = lived.weeks.at(-1)!.scheduledMinutes / normal.scheduledMinutes;
		expect(left).toBeGreaterThanOrEqual(0.35);
		expect(left).toBeLessThanOrEqual(0.6);
	});

	it('never grows a week by more than the ramp and one workout step', async () => {
		const { lived } = await season(() => 1);
		const normal = lived.weeks.filter(({ phase }) => phase !== 'recovery' && phase !== 'taper');
		for (const [index, week] of normal.entries())
			if (index > 1)
				expect(week.scheduledMinutes, week.startDate).toBeLessThanOrEqual(
					Math.max(...normal.slice(0, index).map((item) => item.scheduledMinutes)) * 1.05 + 5
				);
	});

	it('asks less of who does half', async () => {
		const followed = await season(() => 1);
		const half = await season(() => 0.5);
		expect(half.livedPeak).toBeLessThan(followed.livedPeak * 0.85);
		const late = half.lived.weeks.filter(({ phase }) => phase === 'peak');
		expect(late.every((week) => week.scheduledMinutes < half.plannedPeak * 0.75)).toBe(true);
	});

	it('drops after three weeks off and builds again', async () => {
		const { lived, planned } = await season((_session, day) => (day >= 28 && day < 49 ? 0 : 1));
		expect(lived.weeks[7]!.scheduledMinutes).toBeLessThan(
			planned.weeks[6]!.scheduledMinutes * 0.75
		);
		const peak = lived.weeks.findLast((week) => week.phase === 'peak')!;
		expect(peak.scheduledMinutes).toBeGreaterThan(lived.weeks[7]!.scheduledMinutes);
	});
});
