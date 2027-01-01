// SPDX-License-Identifier: Apache-2.0
// Random athletes living through random season plans. The seed is fixed, so a failure repeats.
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../domain/memory';
import type {
	Availability,
	GeneratePlanInput,
	Plan,
	PlanningEvidence,
	WorkoutReference
} from '../domain/model';
import { GeneratePlan } from './use-cases/GeneratePlan';
import { ReplanFutureWeeks } from './use-cases/ReplanFutureWeeks';

const DAY = 86_400_000;
const PLANS = 25;
const SPORTS = ['ride', 'run'] as const;
type Sport = (typeof SPORTS)[number];
const loadMethod = { ride: 'powerTSS', run: 'rTSS' } as const;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(day).getUTCDay();

/** A small repeatable generator; Math.random would make a failure impossible to repeat. */
function dice(seed: number) {
	let state = seed;
	const next = () => (state = (state * 1_103_515_245 + 12_345) & 0x7fffffff) / 0x80000000;
	return {
		chance: (share: number) => next() < share,
		int: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)),
		pick: <T>(values: readonly T[]) => values[Math.floor(next() * values.length)]!
	};
}

const catalog = memoryWorkoutCatalog(
	SPORTS.flatMap((sport) =>
		Array.from({ length: 48 }, (_, i) => 10 + i * 5).flatMap((minutes) =>
			(['easy', 'hard'] as const).map((intensity) => ({
				id: `${sport}-${intensity}-${minutes}`,
				sport,
				minutes,
				intensity,
				estimatedTss: Math.round(minutes * (intensity === 'easy' ? 0.7 : 1)),
				loadMethod: loadMethod[sport]
			}))
		)
	)
);

type Season = Readonly<{
	start: number;
	goal: number;
	availability: readonly Availability[];
	periodization: GeneratePlanInput['periodization'];
	/** Weekly minutes of each sport in the four weeks before the plan. */
	before: Readonly<Record<Sport, number>>;
	/** Which share of every session the athlete does. */
	share: number;
}>;

/** Live through a season, replanning after every session; `check` sees the plan each time. */
async function live(season: Season, check: (plan: Plan, today: string) => void = () => {}) {
	const { start, goal, availability, before, share } = season;
	const done: { day: string; sport: Sport; minutes: number; tss: number }[] = [];
	for (const sport of SPORTS)
		for (let time = start - 28 * DAY; time < start; time += DAY)
			if (before[sport] && [1, 4].includes(weekday(iso(time))))
				done.push({
					day: iso(time),
					sport,
					minutes: before[sport] / 2,
					tss: before[sport] * 0.35
				});
	const evidence = (today: string, sport: Sport) => {
		const since = iso(Date.parse(today) - 28 * DAY);
		const recent = done.filter((item) => item.sport === sport && item.day > since);
		return {
			sport,
			loadMethod: loadMethod[sport],
			calibrated: true,
			asOf: today,
			sufficiency: 'supported' as const,
			ftpWatts: sport === 'ride' ? 250 : null,
			thresholdPaceSeconds: sport === 'run' ? 280 : null,
			recentWeeklyMinutes: recent.reduce((sum, { minutes }) => sum + minutes, 0) / 4,
			recentWeeklyTss: recent.reduce((sum, { tss }) => sum + tss, 0) / 4,
			longestSessionMinutes: Math.max(0, ...recent.map(({ minutes }) => minutes))
		};
	};
	const main: Sport = availability.some(({ sport }) => sport !== 'run') ? 'ride' : 'run';
	const other: Sport = main === 'ride' ? 'run' : 'ride';
	const repo = new MemoryPlanRepository();
	const created = await GeneratePlan(
		repo,
		catalog,
		fixedClock(start),
		new EventBus()
	)({
		id: 'plan',
		goal: { id: 'goal', name: 'Goal', date: iso(goal), priority: 'B' },
		startDate: iso(start),
		availability,
		periodization: season.periodization,
		evidence: evidence(iso(start), main),
		sportEvidence: [evidence(iso(start), other)]
	});
	if (!created.ok) throw Error(created.error);
	const load = async () => {
		const saved = await repo.get('plan');
		if (!saved.ok || !saved.value) throw Error('plan missing');
		return saved.value;
	};
	const until = (plan: Plan, day: string) =>
		plan.weeks.flatMap((week) => week.sessions).filter(({ date }) => date <= day);
	let replans = 0;
	for (let time = start; time < goal; time += DAY) {
		const today = iso(time);
		const plan = await load();
		check(plan, today);
		const session = until(plan, today).find(({ date }) => date === today);
		if (!session) continue;
		if (share)
			done.push({
				day: today,
				sport: session.sport as Sport,
				minutes: session.minutes * share,
				tss: (session.estimatedTss ?? 0) * share
			});
		const replanned = await ReplanFutureWeeks(
			repo,
			memoryPlanningHistoryReader(SPORTS.map((sport) => evidence(today, sport))),
			catalog,
			fixedClock(time),
			new EventBus()
		)('plan', { id: today, explanation: 'Session done.' });
		if (!replanned.ok) throw Error(`${today}: ${replanned.error}`);
		expect(until(await load(), today), `${today}: the past changed`).toEqual(until(plan, today));
		replans++;
	}
	return { planned: created.value, lived: await load(), replans };
}

/** What must hold for every plan on every day, whoever the athlete is. */
function problems(plan: Plan, { availability, goal }: Season): string[] {
	const found: string[] = [];
	const sessions = plan.weeks.flatMap((week) => week.sessions);
	if (new Set(sessions.map(({ id }) => id)).size < sessions.length) found.push('an ID used twice');
	if (new Set(sessions.map(({ date }) => date)).size < sessions.length)
		found.push('two sessions on one day');
	for (const { date, minutes, sport } of sessions) {
		const slot = availability.find((item) => item.weekday === weekday(date));
		if (!slot) found.push(`${date}: not a training day`);
		else if (minutes > slot.minutes) found.push(`${date}: longer than the day allows`);
		if (slot?.sport && slot.sport !== sport) found.push(`${date}: wrong sport`);
		if (!(minutes > 0)) found.push(`${date}: no length`);
		if (date >= iso(goal)) found.push(`${date}: on or after the goal`);
	}
	for (const week of plan.weeks) {
		const total = week.sessions.reduce((sum, { minutes }) => sum + minutes, 0);
		if (Math.abs(total - week.scheduledMinutes) > 0.01)
			found.push(`${week.startDate}: the total is not the sum of its sessions`);
		if (week.sessions.some(({ date }) => date < week.startDate || date > week.endDate))
			found.push(`${week.startDate}: a session outside its week`);
	}
	const hard = sessions
		.filter(({ intensity }) => intensity === 'hard')
		.map(({ date }) => Date.parse(date))
		.sort((a, b) => a - b);
	for (const [index, time] of hard.entries())
		if (index && time - hard[index - 1]! < 2 * DAY)
			found.push(`${iso(time)}: two hard days in a row`);
	return found;
}

describe('season plans of random athletes', () => {
	it(`keeps every rule on every day of ${PLANS} seasons`, async () => {
		const { chance, int, pick } = dice(7);
		let replans = 0;
		for (let index = 1; index <= PLANS; index++) {
			const start = Date.parse('2027-01-04T18:00:00Z') + int(0, 20) * DAY;
			const days = [0, 1, 2, 3, 4, 5, 6].filter(() => chance(0.55));
			const twoSports = chance(0.6);
			const season: Season = {
				start,
				goal: start + int(14, 170) * DAY,
				availability: (days.length ? days : [3]).map((day) => ({
					weekday: day,
					minutes: pick([30, 45, 60, 90, 120, 180]),
					...(twoSports && { sport: pick(SPORTS) })
				})),
				periodization: pick(['linear', 'block', 'polarized'] as const),
				before: { ride: pick([0, 20, 60, 120, 300]), run: pick([0, 20, 60, 120]) },
				share: pick([0, 0.5, 1, 1, 1.5])
			};
			const lived = await live(season, (plan, today) =>
				expect(problems(plan, season), `season ${index} on ${today}`).toEqual([])
			);
			replans += lived.replans;
		}
		// Guards the simulation itself: plans without sessions would pass every rule.
		expect(replans).toBeGreaterThan(PLANS * 10);
	}, 30_000);

	it('keeps building both sports for who follows a plan with two', async () => {
		const start = Date.parse('2027-01-04T18:00:00Z');
		const { planned, lived } = await live({
			start,
			goal: start + 118 * DAY,
			availability: [
				{ weekday: 1, minutes: 120, sport: 'ride' },
				{ weekday: 3, minutes: 90, sport: 'run' },
				{ weekday: 5, minutes: 90, sport: 'run' },
				{ weekday: 6, minutes: 180, sport: 'ride' }
			],
			periodization: 'linear',
			before: { ride: 120, run: 60 },
			share: 1
		});
		const peak = (plan: Plan, sport: Sport) =>
			Math.max(
				...plan.weeks.map((week) =>
					week.sessions
						.filter((session) => session.sport === sport)
						.reduce((sum, { minutes }) => sum + minutes, 0)
				)
			);
		for (const sport of SPORTS) {
			expect(peak(planned, sport), sport).toBeGreaterThan(0);
			expect(peak(lived, sport), sport).toBeGreaterThanOrEqual(peak(planned, sport) * 0.9);
		}
	});
});

async function generateMixed(
	availability: readonly Availability[],
	evidence: PlanningEvidence,
	sportEvidence: readonly PlanningEvidence[],
	workouts: readonly WorkoutReference[]
): Promise<Plan> {
	const result = await GeneratePlan(
		new MemoryPlanRepository(),
		memoryWorkoutCatalog(workouts),
		fixedClock(Date.parse('2027-01-04T18:00:00Z')),
		new EventBus()
	)({
		id: 'mixed-plan',
		goal: { id: 'mixed-goal', name: 'Mixed goal', date: '2027-02-01', priority: 'B' },
		startDate: '2027-01-04',
		availability,
		periodization: 'linear',
		evidence,
		sportEvidence
	});
	if (!result.ok) throw Error(result.error);
	return result.value;
}

const evidence = (sport: string, loadMethod: 'powerTSS' | 'rTSS' | 'sTSS'): PlanningEvidence => ({
	sport,
	loadMethod,
	asOf: '2027-01-04',
	sufficiency: 'limited',
	ftpWatts: sport === 'ride' ? 250 : sport === 'row' ? 200 : null,
	thresholdPaceSeconds: sport === 'run' ? 280 : null,
	recentWeeklyMinutes: 60,
	recentWeeklyTss: sport === 'swim' ? null : 40,
	longestSessionMinutes: 60
});

const mixedWorkouts = (sports: readonly string[]): readonly WorkoutReference[] =>
	sports.flatMap((sport) =>
		([30, 60, 90] as const).flatMap((minutes) =>
			(['easy', 'hard'] as const).map((intensity) => ({
				id: `${sport}-${intensity}-${minutes}`,
				sport,
				minutes,
				intensity,
				estimatedTss: sport === 'swim' ? null : minutes,
				loadMethod:
					sport === 'ride' || sport === 'row'
						? ('powerTSS' as const)
						: sport === 'run'
							? ('rTSS' as const)
							: ('sTSS' as const),
				emphasis: 'endurance' as const
			}))
		)
	);

describe('swimming and mixed-sport season simulations', () => {
	it('plans a swimmer without CSS with one first-week test and timed easy swims', async () => {
		const workouts = [
			...mixedWorkouts(['swim']),
			{
				id: 'swim-css-test',
				sport: 'swim',
				minutes: 60,
				intensity: 'hard' as const,
				estimatedTss: null,
				emphasis: 'test' as const,
				planningSlot: 'css-test' as const
			}
		];
		const plan = await generateMixed(
			[{ weekday: 1, minutes: 90, sport: 'swim' }],
			evidence('swim', 'sTSS'),
			[],
			workouts
		);
		const sessions = plan.weeks.flatMap((week) => week.sessions);
		expect(sessions.filter((session) => session.workoutId === 'swim-css-test')).toHaveLength(1);
		expect(plan.weeks[0]?.sessions.some((session) => session.workoutId === 'swim-css-test')).toBe(
			true
		);
		expect(
			sessions.some((session) => session.intensity === 'easy' && session.sport === 'swim')
		).toBe(true);
	});

	it('plans a rower by watts of their own, and keeps four sports in one week', async () => {
		const rower = await generateMixed(
			[
				{ weekday: 1, minutes: 60, sport: 'row' },
				{ weekday: 4, minutes: 90, sport: 'row' }
			],
			{ ...evidence('row', 'powerTSS'), sufficiency: 'supported' },
			[],
			mixedWorkouts(['row'])
		);
		const rows = rower.weeks.flatMap((week) => week.sessions);
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.every(({ sport }) => sport === 'row')).toBe(true);
		expect(rows.every(({ estimatedTss }) => estimatedTss !== null)).toBe(true);

		const sports = ['ride', 'run', 'swim', 'row'] as const;
		const known = { sufficiency: 'supported', calibrated: true } as const;
		const mixed = await generateMixed(
			sports.map((sport, index) => ({ weekday: index + 1, minutes: 90, sport })),
			{ ...evidence('ride', 'powerTSS'), ...known },
			[
				{ ...evidence('run', 'rTSS'), ...known },
				{ ...evidence('swim', 'sTSS'), ...known, thresholdPaceSeconds: 1000 },
				{ ...evidence('row', 'powerTSS'), ...known }
			],
			mixedWorkouts(sports)
		);
		const first = mixed.weeks[0]?.sessions ?? [];
		expect(new Set(first.map(({ sport }) => sport))).toEqual(new Set(sports));
	});

	it('keeps ride, run and swim sessions in one mixed week', async () => {
		const sports = ['ride', 'run', 'swim'] as const;
		const plan = await generateMixed(
			[
				{ weekday: 1, minutes: 90, sport: 'ride' },
				{ weekday: 3, minutes: 90, sport: 'run' },
				{ weekday: 5, minutes: 90, sport: 'swim' }
			],
			evidence('ride', 'powerTSS'),
			[evidence('run', 'rTSS'), evidence('swim', 'sTSS')],
			mixedWorkouts(sports)
		);
		const firstWeek = plan.weeks[0]?.sessions ?? [];
		expect(new Set(firstWeek.map((session) => session.sport))).toEqual(new Set(sports));
		for (const session of firstWeek) {
			expect(session.minutes).toBeLessThanOrEqual(90);
			if (session.sport === 'swim') expect(session.estimatedTss).toBeNull();
		}
	});
});
