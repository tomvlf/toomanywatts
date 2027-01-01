// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { calendarDayWeekday } from '$lib/shared-kernel/calendar-core';
import type { CapacityVector, GoalAvailableDay, GoalRequirements } from '../goal-model';
import type { GoalWorkoutReference } from '../goal-ports';
import { expandGoalSlots, groupSlotsByWeek, type GoalSlot } from './goal-slots';
import { prescribeWeek } from './goal-session-prescription';
import { generateGoalPlan, type GoalPlanInput, type GoalPlanResult } from './goal-season-planner';
import { goalSeason } from './goal-taper';
import type { TrajectoryWeekTarget } from './goal-trajectory';

const UTC = 'UTC';

function makeCapacity(overrides: Partial<CapacityVector> = {}): CapacityVector {
	return {
		weeklyMinutes: null,
		longestSessionMinutes: null,
		intensityMinutes: null,
		loadByMethod: [],
		...overrides
	};
}

/** Unwrap a slot-expansion Result; a planner error fails the test. */
function slots(
	days: readonly GoalAvailableDay[],
	startDay: string,
	goalDay: string,
	timeZone = UTC
): readonly GoalSlot[] {
	const result = expandGoalSlots(days, startDay, goalDay, timeZone);
	if (!result.ok) throw new Error(result.error);
	return result.value;
}

/** Unwrap a plan-generation Result; a planner error fails the test. */
function plan(input: GoalPlanInput): GoalPlanResult {
	const result = generateGoalPlan(input);
	if (!result.ok) throw new Error(result.error);
	return result.value;
}

const granFondoGoal: GoalRequirements = {
	sport: 'ride'
};

describe('expandGoalSlots', () => {
	it('expands selected weekdays into dated slots', () => {
		const days: readonly GoalAvailableDay[] = [
			{ weekday: 2, sport: 'ride' }, // Tuesday
			{ weekday: 4, sport: 'ride' }, // Thursday
			{ weekday: 6, sport: 'ride' } // Saturday
		];
		// 2026-12-21 is a Monday. Two weeks to 2027-01-04 (Sunday).
		const expanded = slots(days, '2026-12-21', '2027-01-04', UTC);
		// Tuesdays: 12-22, 12-29; Thursdays: 12-24, 12-31; Saturdays: 12-26, 01-02
		expect(expanded).toHaveLength(6);
		expect(expanded.map((s) => s.date)).toEqual([
			'2026-12-22',
			'2026-12-24',
			'2026-12-26',
			'2026-12-29',
			'2026-12-31',
			'2027-01-02'
		]);
	});

	it('excludes the goal day itself', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 1, sport: 'ride' }];
		// Start 2026-12-21 (Mon), goal 2026-12-28 (Mon).
		// Mondays in window: 12-21 (start, inclusive). Goal day 12-28 is exclusive.
		const expanded = slots(days, '2026-12-21', '2026-12-28', UTC);
		expect(expanded).toHaveLength(1);
		expect(expanded[0]!.date).toBe('2026-12-21'); // start day Monday, not goal day 12-28
	});

	it('returns an error when no days are selected', () => {
		const result = expandGoalSlots([], '2026-12-21', '2027-01-04', UTC);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('At least one weekday');
	});

	it('returns an error when goal day is before start day', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 1 }];
		const result = expandGoalSlots(days, '2027-01-04', '2026-12-21', UTC);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Goal day must be after the start day');
	});

	it('returns an error on invalid weekday', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 7 }];
		const result = expandGoalSlots(days, '2026-12-21', '2027-01-04', UTC);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Invalid weekday');
	});

	it('returns an error on an invalid timezone instead of throwing', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 1 }];
		const result = expandGoalSlots(days, '2026-12-21', '2027-01-04', '');
		expect(result.ok).toBe(false);
	});

	it('carries the longest-day mark onto the marked weekday’s slots only', () => {
		const expanded = slots(
			[{ weekday: 2, longest: true }, { weekday: 4 }],
			'2026-12-21',
			'2027-01-04',
			UTC
		);
		expect(expanded.filter((slot) => slot.longest).map((slot) => slot.date)).toEqual([
			'2026-12-22',
			'2026-12-29'
		]);
	});

	it('rejects a second marked day', () => {
		const result = expandGoalSlots(
			[
				{ weekday: 2, longest: true },
				{ weekday: 4, longest: true }
			],
			'2026-12-21',
			'2027-01-04',
			UTC
		);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe('Only one training day can be the longest.');
	});
});

describe('groupSlotsByWeek', () => {
	it('groups slots into 7-day buckets from start day', () => {
		const days: readonly GoalAvailableDay[] = [
			{ weekday: 2, sport: 'ride' },
			{ weekday: 4, sport: 'ride' },
			{ weekday: 6, sport: 'ride' }
		];
		const expanded = slots(days, '2026-12-21', '2027-01-04', UTC);
		const weeks = groupSlotsByWeek(expanded, '2026-12-21');
		expect(weeks).toHaveLength(2);
		expect(weeks[0]).toHaveLength(3);
		expect(weeks[1]).toHaveLength(3);
	});
});

describe('prescribeWeek', () => {
	const demonstrated = makeCapacity({ weeklyMinutes: 120, longestSessionMinutes: 90 });
	const weekTarget: TrajectoryWeekTarget = {
		weekStart: '2026-12-21',
		progress: 0.5,
		target: makeCapacity({
			weeklyMinutes: 200,
			longestSessionMinutes: 150,
			intensityMinutes: 30
		}),
		appliedRules: []
	};

	it('assigns long role to the first slot', () => {
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' },
				{ weekday: 6, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated);
		expect(prescriptions[0]!.role).toBe('long');
	});

	it('assigns intensity to the second slot when targeted', () => {
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' },
				{ weekday: 6, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated);
		expect(prescriptions[1]!.role).toBe('intensity');
		expect(prescriptions[1]!.intensity).toBe('hard');
	});

	it('assigns recovery to the last slot of a 3+ slot week', () => {
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' },
				{ weekday: 6, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated);
		expect(prescriptions[2]!.role).toBe('recovery');
		expect(prescriptions[2]!.intensity).toBe('easy');
	});

	it('is deterministic', () => {
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const a = prescribeWeek(expanded, weekTarget, demonstrated);
		const b = prescribeWeek(expanded, weekTarget, demonstrated);
		expect(a).toEqual(b);
	});

	it('gives the long role to the marked day, and says so', () => {
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' },
				{ weekday: 6, sport: 'ride', longest: true }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated);
		// The marked day ends the week with the long session; the first free slot takes the
		// intensity, so the mark moves roles instead of dropping one.
		expect(prescriptions.map((prescription) => prescription.role)).toEqual([
			'intensity',
			'endurance',
			'long'
		]);
		expect(prescriptions[2]!.appliedRules[0]!.explanation).toContain(
			'the day the athlete marked as the one that can be the longest'
		);
	});

	it('keeps the back-to-back stage load on the day after the marked long one', () => {
		const expanded = slots(
			[
				{ weekday: 6, sport: 'ride', longest: true },
				{ weekday: 0, sport: 'ride' }
			],
			'2026-12-26',
			'2027-01-02',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated, 2);
		expect(prescriptions.map((prescription) => prescription.role)).toEqual(['long', 'intensity']);
	});
});

describe('generateGoalPlan', () => {
	const demonstrated = makeCapacity({ weeklyMinutes: 120, longestSessionMinutes: 90 });
	const required = makeCapacity({
		weeklyMinutes: 240,
		longestSessionMinutes: 180,
		intensityMinutes: 45
	});

	const workouts: readonly GoalWorkoutReference[] = [
		{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40 },
		{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60 },
		{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80 },
		{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120 },
		{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70 },
		{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100 },
		{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15 }
	];

	const days: readonly GoalAvailableDay[] = [
		{ weekday: 2, sport: 'ride' },
		{ weekday: 4, sport: 'ride' },
		{ weekday: 6, sport: 'ride' }
	];

	describe('with calibrated workouts', () => {
		const ride = (
			id: string,
			minutes: number,
			emphasis: NonNullable<GoalWorkoutReference['emphasis']>,
			intensity: 'easy' | 'hard' = 'hard'
		): GoalWorkoutReference => ({
			id,
			sport: 'ride',
			minutes,
			intensity,
			estimatedTss: minutes,
			emphasis
		});
		const catalog = [
			...[30, 45, 60, 75, 90, 105, 120, 150, 180].map((minutes) =>
				ride(`easy-${minutes}`, minutes, 'endurance', 'easy')
			),
			...[45, 55, 65, 75].flatMap((minutes) => [
				ride(`a-test-${minutes}`, minutes, 'test'),
				ride(`b-surges-${minutes}`, minutes, 'endurance'),
				...(['tempo', 'sweetspot', 'threshold', 'vo2', 'anaerobic'] as const).flatMap((kind) => [
					ride(`${kind}-1-${minutes}`, minutes, kind),
					ride(`${kind}-2-${minutes}`, minutes, kind)
				])
			])
		];
		const input: GoalPlanInput = {
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-03-15',
			timeZone: UTC,
			demonstrated: makeCapacity({ weeklyMinutes: 180, longestSessionMinutes: 90 }),
			required: makeCapacity({
				weeklyMinutes: 300,
				longestSessionMinutes: 180,
				intensityMinutes: 80
			}),
			workouts: catalog
		};
		const emphasisOf = new Map(catalog.map((workout) => [workout.id, workout.emphasis]));

		it('keeps every long session easy, also when the goal asks for much intensity', () => {
			const { sessions } = plan(input);
			const long = sessions.filter((session) => session.role === 'long');
			expect(long.length).toBeGreaterThan(8);
			expect(long.every((session) => session.intensity === 'easy')).toBe(true);
			expect(sessions.some((session) => session.intensity === 'hard')).toBe(true);
		});

		it('varies the hard sessions and never picks a test or a mild ride for one', () => {
			const hard = plan(input).sessions.filter((session) => session.intensity === 'hard');
			const kinds = hard.map((session) => emphasisOf.get(session.workoutId));
			expect(kinds).not.toContain('test');
			expect(kinds).not.toContain('endurance');
			for (let i = 1; i < hard.length; i++)
				expect(hard[i]!.workoutId).not.toBe(hard[i - 1]!.workoutId);
		});

		it('keeps the workouts when only the remaining days are planned again', () => {
			const whole = plan(input).sessions.filter((session) => session.date >= '2027-01-11');
			const again = plan({
				...input,
				startDay: '2027-01-11',
				season: goalSeason(input.startDay, input.goalDay),
				progress: { start: input.demonstrated, followed: 1 }
			}).sessions;
			expect(again.map((session) => session.workoutId)).toEqual(
				whole.map((session) => session.workoutId)
			);
		});
	});

	it('generates sessions for selected weekdays only', () => {
		const result = plan({
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		});
		expect(result.sessions.length).toBeGreaterThan(0);
		// All sessions must be on Tue/Thu/Sat.
		for (const session of result.sessions) {
			const day = new Date(`${session.date}T12:00:00Z`).getUTCDay();
			expect([2, 4, 6]).toContain(day);
		}
	});

	it('never schedules on the goal day', () => {
		const result = plan({
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		});
		for (const session of result.sessions) {
			expect(session.date).not.toBe('2027-01-18');
		}
	});

	it('reports empty slots when no workout fits', () => {
		const result = plan({
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts: [] // empty catalog
		});
		expect(result.sessions).toHaveLength(0);
		expect(result.emptySlots.length).toBeGreaterThan(0);
		expect(result.emptySlots[0]!.rule.id).toBe('no-fitting-workout');
	});

	it('is deterministic', () => {
		const input = {
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		};
		const a = plan(input);
		const b = plan(input);
		expect(a).toEqual(b);
	});

	it('matches whole workouts, never cuts them', () => {
		const result = plan({
			goal: granFondoGoal,
			days,
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		});
		for (const session of result.sessions) {
			const workout = workouts.find((w) => w.id === session.workoutId);
			expect(workout).toBeDefined();
			// Session minutes must equal the workout's minutes (whole workout).
			expect(session.minutes).toBe(workout!.minutes);
		}
	});

	it('says when the goal asks for faster growth than a season plan, and plans it anyway', () => {
		const from = (weeklyMinutes: number, longestSessionMinutes: number) =>
			plan({
				goal: granFondoGoal,
				days,
				startDay: '2026-06-01',
				goalDay: '2026-08-24',
				timeZone: UTC,
				demonstrated: { ...demonstrated, weeklyMinutes, longestSessionMinutes },
				required,
				workouts
			});
		const steep = from(80, 60);
		const warned = steep.appliedRules.filter(({ id }) => id === 'goal-growth-fast');
		expect(warned).toHaveLength(1);
		expect(steep.weeklyTargets.at(-3)!.target.weeklyMinutes).toBeGreaterThan(180);
		const ready = from(required.weeklyMinutes!, required.longestSessionMinutes!);
		expect(ready.appliedRules.some(({ id }) => id === 'goal-growth-fast')).toBe(false);
	});

	it('returns an error instead of throwing on invalid input', () => {
		const result = generateGoalPlan({
			goal: granFondoGoal,
			days: [],
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('At least one weekday');
	});
});

describe('generateGoalPlan matching and gap rules', () => {
	// One Tuesday slot in a one-week horizon: progress 0 keeps the week target at the
	// demonstrated capacity, so the long prescription is exactly 60 min easy (tolerance 18).
	const demonstrated = makeCapacity({ weeklyMinutes: 150, longestSessionMinutes: 100 });
	const required = makeCapacity({
		weeklyMinutes: 150,
		longestSessionMinutes: 100,
		intensityMinutes: 0
	});
	const days: readonly GoalAvailableDay[] = [{ weekday: 2, sport: 'ride' }];
	const base = {
		days,
		startDay: '2026-12-21',
		goalDay: '2026-12-28',
		timeZone: UTC,
		demonstrated,
		required,
		goal: granFondoGoal
	};
	const ride = (overrides: Partial<GoalWorkoutReference>): GoalWorkoutReference => ({
		id: 'w',
		sport: 'ride',
		minutes: 60,
		intensity: 'easy',
		estimatedTss: null,
		...overrides
	});

	it('ranks fitting workouts by closest duration', () => {
		const result = plan({
			...base,
			workouts: [ride({ id: 'w-45', minutes: 45 }), ride({ id: 'w-60', minutes: 60 })]
		});
		expect(result.sessions).toHaveLength(1);
		expect(result.sessions[0]!.workoutId).toBe('w-60');
	});

	it('breaks equal-duration ties by stable ID', () => {
		// Both are 15 min from the 60 min prescription.
		const result = plan({
			...base,
			workouts: [ride({ id: 'w-75', minutes: 75 }), ride({ id: 'w-45', minutes: 45 })]
		});
		expect(result.sessions[0]!.workoutId).toBe('w-45');
	});

	it('prescribes a scalable variant under the same stable ID when no whole workout fits', () => {
		const result = plan({
			...base,
			workouts: [ride({ id: 'scale-easy', minutes: 999, scalableMinutes: [60, 45, 75] })]
		});
		expect(result.sessions).toHaveLength(1);
		expect(result.sessions[0]!.workoutId).toBe('scale-easy');
		expect(result.sessions[0]!.minutes).toBe(60);
	});

	it('leaves the slot empty when no scalable variant fits either', () => {
		const result = plan({
			...base,
			workouts: [ride({ id: 'scale-far', minutes: 999, scalableMinutes: [500] })]
		});
		expect(result.sessions).toHaveLength(0);
		expect(result.emptySlots).toHaveLength(1);
		expect(result.emptySlots[0]!.rule.id).toBe('no-fitting-workout');
	});

	it('reports the calendar gap when selected days cannot reach the required volume', () => {
		const result = plan({
			...base,
			goalDay: '2027-01-18',
			required: makeCapacity({ weeklyMinutes: 10000, longestSessionMinutes: 100 }),
			workouts: [ride({ id: 'w-60', minutes: 60 })]
		});
		expect(result.appliedRules.some((rule) => rule.explanation.includes('Calendar gap'))).toBe(
			true
		);
	});

	/** Catalog rows keep legacy sport spellings; matching compares canonical sport IDs. */
	it('matches catalog rows with legacy sport spellings against canonical goal sports', () => {
		const legacySpelled: readonly GoalWorkoutReference[] = [
			{ id: 'legacy-30', sport: 'Ride', minutes: 30, intensity: 'easy', estimatedTss: null },
			{ id: 'legacy-60', sport: 'Ride', minutes: 60, intensity: 'easy', estimatedTss: null },
			{ id: 'legacy-90', sport: 'Ride', minutes: 90, intensity: 'easy', estimatedTss: null },
			{ id: 'legacy-120', sport: 'Ride', minutes: 120, intensity: 'easy', estimatedTss: null },
			{ id: 'legacy-180', sport: 'Ride', minutes: 180, intensity: 'easy', estimatedTss: null },
			{ id: 'legacy-hard-60', sport: 'Ride', minutes: 60, intensity: 'hard', estimatedTss: null },
			{ id: 'legacy-hard-90', sport: 'Ride', minutes: 90, intensity: 'hard', estimatedTss: null }
		];
		const result = plan({ ...base, workouts: legacySpelled });
		expect(result.sessions.length).toBeGreaterThan(0);
		for (const session of result.sessions) {
			expect(legacySpelled.some((w) => w.id === session.workoutId)).toBe(true);
		}
	});
});

describe('multi-day goals (stages > 1)', () => {
	const demonstrated = makeCapacity({ weeklyMinutes: 300, longestSessionMinutes: 200 });
	const weekTarget: TrajectoryWeekTarget = {
		weekStart: '2026-12-21',
		progress: 0.5,
		target: makeCapacity({
			weeklyMinutes: 720,
			longestSessionMinutes: 300,
			intensityMinutes: 144
		}),
		appliedRules: []
	};

	it('schedules hard sessions on consecutive selected days', () => {
		// Monday 2026-12-21, Tuesday 12-22, Wednesday 12-23 are consecutive.
		const expanded = slots(
			[
				{ weekday: 1, sport: 'ride' },
				{ weekday: 2, sport: 'ride' },
				{ weekday: 3, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated, 5);
		expect(prescriptions.map((p) => p.role)).toEqual(['long', 'intensity', 'recovery']);
		expect(prescriptions.map((p) => p.slot.date)).toEqual([
			'2026-12-21',
			'2026-12-22',
			'2026-12-23'
		]);
	});

	it('records the multi-day-stages rule on every prescription', () => {
		const expanded = slots(
			[
				{ weekday: 1, sport: 'ride' },
				{ weekday: 2, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const prescriptions = prescribeWeek(expanded, weekTarget, demonstrated, 5);
		for (const prescription of prescriptions) {
			expect(prescription.appliedRules.map((rule) => rule.id)).toContain('multi-day-stages');
		}
	});

	it('falls back to the default role order without consecutive days', () => {
		// Tuesday, Thursday, Saturday: no adjacent days.
		const expanded = slots(
			[
				{ weekday: 2, sport: 'ride' },
				{ weekday: 4, sport: 'ride' },
				{ weekday: 6, sport: 'ride' }
			],
			'2026-12-21',
			'2026-12-28',
			UTC
		);
		const multi = prescribeWeek(expanded, weekTarget, demonstrated, 5);
		const single = prescribeWeek(expanded, weekTarget, demonstrated, 1);
		expect(multi.map((p) => p.role)).toEqual(single.map((p) => p.role));
	});

	it('generates a plan whose applied rules include multi-day-stages', () => {
		const result = plan({
			goal: granFondoGoal,
			days: [
				{ weekday: 1, sport: 'ride' },
				{ weekday: 2, sport: 'ride' }
			],
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required: weekTarget.target,
			workouts: [
				{
					id: 'hard-200',
					sport: 'ride',
					minutes: 200,
					intensity: 'hard',
					estimatedTss: null
				}
			],
			stages: 5
		});
		expect(result.appliedRules.map((rule) => rule.id)).toContain('multi-day-stages');
		expect(result.sessions.length).toBeGreaterThan(0);
	});
});

describe('the day that can be the longest', () => {
	const demonstrated = makeCapacity({ weeklyMinutes: 120, longestSessionMinutes: 90 });
	const required = makeCapacity({
		weeklyMinutes: 240,
		longestSessionMinutes: 180,
		intensityMinutes: 45
	});
	const workouts: readonly GoalWorkoutReference[] = [
		{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40 },
		{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60 },
		{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80 },
		{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120 },
		{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70 },
		{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100 },
		{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15 }
	];
	const tuesdayThursday = (longest?: boolean): GoalAvailableDay[] => [
		{ weekday: 2, sport: 'ride' },
		{ weekday: 4, sport: 'ride' },
		{ weekday: 6, sport: 'ride', ...(longest && { longest: true }) }
	];

	it('puts every week’s long session on the marked day', () => {
		const input: GoalPlanInput = {
			goal: granFondoGoal,
			days: tuesdayThursday(true),
			startDay: '2026-12-21',
			goalDay: '2027-03-15',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		};
		const marked = plan(input);
		const longs = marked.sessions.filter((session) => session.role === 'long');
		expect(longs.length).toBeGreaterThan(0);
		for (const session of longs) expect(calendarDayWeekday(session.date)).toBe(6);

		// Without a mark the week's first slot — Tuesday — is the long one.
		const plain = plan({ ...input, days: tuesdayThursday() });
		const plainLongs = plain.sessions.filter((session) => session.role === 'long');
		expect(plainLongs.length).toBeGreaterThan(0);
		for (const session of plainLongs) expect(calendarDayWeekday(session.date)).toBe(2);
	});

	it('rejects two marked days', () => {
		const result = generateGoalPlan({
			goal: granFondoGoal,
			days: [
				{ weekday: 2, sport: 'ride', longest: true },
				{ weekday: 4, sport: 'ride', longest: true }
			],
			startDay: '2026-12-21',
			goalDay: '2027-03-15',
			timeZone: UTC,
			demonstrated,
			required,
			workouts
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toBe('Only one training day can be the longest.');
	});
});

describe('a swimmer without CSS', () => {
	it('schedules the 400 + 200 test once in week one, then easy timed swims', () => {
		const capacity = makeCapacity({
			weeklyMinutes: 150,
			longestSessionMinutes: 100,
			intensityMinutes: 0
		});
		const workouts: readonly GoalWorkoutReference[] = [
			{
				id: 'swim-easy-60',
				sport: 'swim',
				minutes: 60,
				intensity: 'easy',
				estimatedTss: null,
				emphasis: 'endurance'
			},
			{
				id: 'swim-css-test',
				sport: 'swim',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: 'test',
				planningSlot: 'css-test'
			}
		];
		const result = plan({
			goal: { sport: 'swim' },
			days: [{ weekday: 2, sport: 'swim' }],
			startDay: '2026-12-21',
			goalDay: '2027-01-04',
			timeZone: UTC,
			demonstrated: capacity,
			required: capacity,
			workouts
		});
		expect(result.sessions.map((session) => session.workoutId)).toEqual([
			'swim-css-test',
			'swim-easy-60'
		]);
		expect(result.sessions[0]).toMatchObject({ minutes: 60, estimatedTss: null });
		expect(result.appliedRules.map((rule) => rule.id)).toContain('css-test');
		expect(result.appliedRules.find((rule) => rule.id === 'css-test')?.explanation).toContain(
			'planning choice, not an estimated swim duration'
		);
	});

	/** A plan of six growing weeks, whose first weeks have no swim of an hour. */
	const growing = (over: Partial<GoalPlanInput> = {}) =>
		plan({
			goal: { sport: 'swim' },
			days: [
				{ weekday: 2, sport: 'swim' },
				{ weekday: 5, sport: 'swim' }
			],
			startDay: '2026-12-21',
			goalDay: '2027-03-01',
			timeZone: UTC,
			demonstrated: makeCapacity({ weeklyMinutes: 60, longestSessionMinutes: 35 }),
			required: makeCapacity({ weeklyMinutes: 150, longestSessionMinutes: 75 }),
			workouts: [
				...[30, 45, 60].map((minutes) => ({
					id: `swim-easy-${minutes}`,
					sport: 'swim',
					minutes,
					intensity: 'easy' as const,
					estimatedTss: null,
					emphasis: 'endurance' as const
				})),
				{
					id: 'swim-css-test',
					sport: 'swim',
					minutes: 60,
					intensity: 'hard' as const,
					estimatedTss: null,
					emphasis: 'test' as const,
					planningSlot: 'css-test' as const
				}
			],
			...over
		});

	it('waits for the first swim with room for the test, and plans it once', () => {
		const { sessions } = growing();
		const tests = sessions.filter(({ workoutId }) => workoutId === 'swim-css-test');
		expect(tests).toHaveLength(1);
		// The first week has only short swims.
		expect(tests[0]!.date > '2026-12-27').toBe(true);
	});

	it('does not plan the test again once it was done', () => {
		const { sessions } = growing({ swimTested: true });
		expect(sessions.some(({ workoutId }) => workoutId === 'swim-css-test')).toBe(false);
	});
});
