// SPDX-License-Identifier: Apache-2.0
// A goal plan replanned after every ride, by athletes who do and do not do what it asks.
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../domain/goal-memory';
import { MemoryPlanRepository, memoryAdaptationEvidenceReader } from '../domain/memory';
import type { Plan, PlannedSession } from '../domain/model';
import { GRAN_FONDO_TEMPLATE } from '../domain/services/goal-templates';
import { AdaptGoalPlan } from './use-cases/AdaptGoalPlan';
import { GenerateGoalPlan } from './use-cases/GoalPlan';

const DAY = 86_400_000;
const START = '2027-01-04';
const GOAL = '2027-04-19';
const at = (day: string) => Date.parse(`${day}T18:00:00Z`);
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const catalog = new MemoryGoalWorkoutCatalog(
	Array.from({ length: 60 }, (_, i) => 15 + i * 5).flatMap((minutes) =>
		(['easy', 'hard'] as const).map((intensity) => ({
			id: `${intensity}-${minutes}`,
			sport: 'ride',
			minutes,
			intensity,
			estimatedTss: minutes,
			loadMethod: 'powerTSS' as const
		}))
	)
);
type Ride = { day: string; minutes: number; hard: boolean };

/** The 56 days ending on `today`, as Analysis reports them. */
function history(rides: readonly Ride[], today: string) {
	const recent = rides.filter(({ day }) => day > iso(at(today) - 56 * DAY) && day <= today);
	const weekly = (list: readonly Ride[]) =>
		Math.round(list.reduce((sum, ride) => sum + ride.minutes, 0) / 8);
	return new MemoryGoalHistoryReader(
		recent.length
			? [
					{
						sport: 'ride',
						loadMethod: 'powerTSS',
						activeWeeks: 8,
						weeklyMinutes: weekly(recent),
						weeklyTss: weekly(recent),
						longestSessionMinutes: Math.max(...recent.map(({ minutes }) => minutes)),
						intensityMinutes: weekly(recent.filter(({ hard }) => hard))
					}
				]
			: []
	);
}

/** Live through the plan: `ride` says how many minutes the athlete does of today's session. */
async function season(
	ride: (session: PlannedSession, day: number) => number,
	options: Readonly<{ weekly?: number; prepare?: (plan: Plan) => Plan }> = {}
) {
	const { weekly = 120, prepare } = options;
	const rides: Ride[] = [];
	for (let time = at(START) - 56 * DAY; time < at(START); time += DAY)
		if (weekly && [1, 3, 6].includes(new Date(time).getUTCDay()))
			rides.push({ day: iso(time), minutes: weekly / 3, hard: false });
	let repo = new MemoryPlanRepository();
	const created = await GenerateGoalPlan({
		history: history(rides, START),
		catalog,
		plans: repo,
		clock: fixedClock(at(START)),
		bus: new EventBus()
	})({
		id: 'goal',
		goalName: 'Gran fondo',
		goal: { sport: 'ride' },
		startDate: START,
		goalDate: GOAL,
		timeZone: 'UTC',
		days: [{ weekday: 1 }, { weekday: 3 }, { weekday: 6 }],
		template: GRAN_FONDO_TEMPLATE
	});
	if (!created.ok) throw Error(created.error);
	const load = async () => {
		const saved = await repo.get('goal');
		if (!saved.ok || !saved.value) throw Error('plan missing');
		return saved.value;
	};
	const planned = await load();
	if (prepare) {
		repo = new MemoryPlanRepository();
		const audit = {
			id: 'old',
			planId: 'goal',
			at: at(START),
			kind: 'plan-generated' as const,
			confidence: 'low' as const,
			explanation: 'Older version.',
			appliedRules: []
		};
		const saved = await repo.saveGenerated(prepare(planned), audit);
		if (!saved.ok) throw Error(saved.error);
	}
	for (let day = 0; at(START) + day * DAY < at(GOAL); day++) {
		const today = iso(at(START) + day * DAY);
		const session = (await load()).weeks
			.flatMap((week) => week.sessions)
			.find(({ date }) => date === today);
		if (!session) continue;
		const minutes = ride(session, day);
		if (minutes) rides.push({ day: today, minutes, hard: session.intensity === 'hard' });
		const adapted = await AdaptGoalPlan({
			repo,
			history: history(rides, today),
			catalog,
			evidence: memoryAdaptationEvidenceReader({
				recordings: [],
				wellness: [],
				recordingsComplete: false,
				wellnessComplete: false
			}),
			clock: fixedClock(at(today)),
			bus: new EventBus()
		})({ planId: 'goal' }, { id: `ride-${today}`, explanation: 'Ride.' });
		if (!adapted.ok) throw Error(adapted.error);
	}
	const minutes = (plan: Plan) => plan.weeks.map((week) => week.scheduledMinutes);
	const lived = await load();
	return {
		planned: minutes(planned),
		lived: minutes(lived),
		starts: [planned.goalStart?.weeklyMinutes, lived.goalStart?.weeklyMinutes]
	};
}

describe('a goal plan replanned after every session', () => {
	it.each([0, 120, 300])('keeps building for who follows it from %i min a week', async (weekly) => {
		const { planned, lived } = await season((session) => session.minutes, { weekly });
		for (const [week, minutes] of lived.entries())
			expect(Math.abs(minutes - planned[week]!), `week ${week + 1}`).toBeLessThanOrEqual(15);
		expect(lived.at(-2)! / lived[0]!).toBeGreaterThan(1.5);
	});

	it('asks less of who does half, week after week', async () => {
		const { planned, lived } = await season((session) => session.minutes / 2);
		expect(lived.at(-2)!).toBeLessThan(planned.at(-2)! * 0.8);
	});

	it('drops after three weeks off and builds again from there', async () => {
		const off = (day: number) => day >= 28 && day < 49;
		const { planned, lived } = await season((session, day) => (off(day) ? 0 : session.minutes));
		expect(lived[7]!).toBeLessThan(planned[7]!);
		expect(lived.at(-2)!).toBeGreaterThan(lived[7]!);
	});

	it('follows an athlete who does more', async () => {
		const { planned, lived } = await season((session) => session.minutes * 1.5);
		expect(lived.at(-2)!).toBeGreaterThanOrEqual(planned.at(-2)!);
	});

	it('continues the line of a plan saved without its starting level', async () => {
		const { planned, lived, starts } = await season((session) => session.minutes, {
			prepare: ({ goalStart: _start, goalAssessment: _assessment, ...older }) => older
		});
		expect(lived.at(-2)! / planned.at(-2)!).toBeGreaterThan(0.9);
		expect(starts[1]).toBe(starts[0]);
	});
});
