// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { CapacityVector, GoalAvailableDay, GoalRequirements } from '../goal-model';
import type { GoalWorkoutReference } from '../goal-ports';
import { expandGoalSlots, groupSlotsByWeek } from './goal-slots';
import { prescribeWeek } from './goal-session-prescription';
import { generateGoalPlan } from './goal-season-planner';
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

const granFondoGoal: GoalRequirements = {
	sport: 'ride'
};

describe('expandGoalSlots', () => {
	it('expands selected weekdays into dated slots', () => {
		const days: readonly GoalAvailableDay[] = [
			{ weekday: 2, sport: 'ride' }, // Tuesday
			{ weekday: 4, sport: 'ride' }, // Thursday
			{ weekday: 6, sport: 'ride' }  // Saturday
		];
		// 2026-12-21 is a Monday. Two weeks to 2027-01-04 (Sunday).
		const slots = expandGoalSlots(days, '2026-12-21', '2027-01-04', UTC);
		// Tuesdays: 12-22, 12-29; Thursdays: 12-24, 12-31; Saturdays: 12-26, 01-02
		expect(slots).toHaveLength(6);
		expect(slots.map((s) => s.date)).toEqual([
			'2026-12-22', '2026-12-24', '2026-12-26',
			'2026-12-29', '2026-12-31', '2027-01-02'
		]);
	});

	it('excludes the goal day itself', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 1, sport: 'ride' }];
		// Start 2026-12-21 (Mon), goal 2026-12-28 (Mon).
		// Mondays in window: 12-21 (start, inclusive). Goal day 12-28 is exclusive.
		const slots = expandGoalSlots(days, '2026-12-21', '2026-12-28', UTC);
		expect(slots).toHaveLength(1);
		expect(slots[0]!.date).toBe('2026-12-21'); // start day Monday, not goal day 12-28
	});

	it('throws when no days are selected', () => {
		expect(() => expandGoalSlots([], '2026-12-21', '2027-01-04', UTC)).toThrow();
	});

	it('throws when goal day is before start day', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 1 }];
		expect(() => expandGoalSlots(days, '2027-01-04', '2026-12-21', UTC)).toThrow();
	});

	it('throws on invalid weekday', () => {
		const days: readonly GoalAvailableDay[] = [{ weekday: 7 }];
		expect(() => expandGoalSlots(days, '2026-12-21', '2027-01-04', UTC)).toThrow();
	});
});

describe('groupSlotsByWeek', () => {
	it('groups slots into 7-day buckets from start day', () => {
		const days: readonly GoalAvailableDay[] = [
			{ weekday: 2, sport: 'ride' },
			{ weekday: 4, sport: 'ride' },
			{ weekday: 6, sport: 'ride' }
		];
		const slots = expandGoalSlots(days, '2026-12-21', '2027-01-04', UTC);
		const weeks = groupSlotsByWeek(slots, '2026-12-21', UTC);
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
		const slots = expandGoalSlots(
			[{ weekday: 2, sport: 'ride' }, { weekday: 4, sport: 'ride' }, { weekday: 6, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const prescriptions = prescribeWeek(slots, weekTarget, demonstrated);
		expect(prescriptions[0]!.role).toBe('long');
	});

	it('assigns intensity to the second slot when targeted', () => {
		const slots = expandGoalSlots(
			[{ weekday: 2, sport: 'ride' }, { weekday: 4, sport: 'ride' }, { weekday: 6, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const prescriptions = prescribeWeek(slots, weekTarget, demonstrated);
		expect(prescriptions[1]!.role).toBe('intensity');
		expect(prescriptions[1]!.intensity).toBe('hard');
	});

	it('assigns recovery to the last slot of a 3+ slot week', () => {
		const slots = expandGoalSlots(
			[{ weekday: 2, sport: 'ride' }, { weekday: 4, sport: 'ride' }, { weekday: 6, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const prescriptions = prescribeWeek(slots, weekTarget, demonstrated);
		expect(prescriptions[2]!.role).toBe('recovery');
		expect(prescriptions[2]!.intensity).toBe('easy');
	});

	it('is deterministic', () => {
		const slots = expandGoalSlots(
			[{ weekday: 2, sport: 'ride' }, { weekday: 4, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const a = prescribeWeek(slots, weekTarget, demonstrated);
		const b = prescribeWeek(slots, weekTarget, demonstrated);
		expect(a).toEqual(b);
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

	it('generates sessions for selected weekdays only', () => {
		const result = generateGoalPlan({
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
		const result = generateGoalPlan({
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
		const result = generateGoalPlan({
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
		const a = generateGoalPlan(input);
		const b = generateGoalPlan(input);
		expect(a).toEqual(b);
	});

	it('matches whole workouts, never cuts them', () => {
		const result = generateGoalPlan({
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
		const result = generateGoalPlan({
			...base,
			workouts: [ride({ id: 'w-45', minutes: 45 }), ride({ id: 'w-60', minutes: 60 })]
		});
		expect(result.sessions).toHaveLength(1);
		expect(result.sessions[0]!.workoutId).toBe('w-60');
	});

	it('breaks equal-duration ties by stable ID', () => {
		// Both are 15 min from the 60 min prescription.
		const result = generateGoalPlan({
			...base,
			workouts: [ride({ id: 'w-75', minutes: 75 }), ride({ id: 'w-45', minutes: 45 })]
		});
		expect(result.sessions[0]!.workoutId).toBe('w-45');
	});

	it('prescribes a scalable variant under the same stable ID when no whole workout fits', () => {
		const result = generateGoalPlan({
			...base,
			workouts: [ride({ id: 'scale-easy', minutes: 999, scalableMinutes: [60, 45, 75] })]
		});
		expect(result.sessions).toHaveLength(1);
		expect(result.sessions[0]!.workoutId).toBe('scale-easy');
		expect(result.sessions[0]!.minutes).toBe(60);
	});

	it('leaves the slot empty when no scalable variant fits either', () => {
		const result = generateGoalPlan({
			...base,
			workouts: [ride({ id: 'scale-far', minutes: 999, scalableMinutes: [500] })]
		});
		expect(result.sessions).toHaveLength(0);
		expect(result.emptySlots).toHaveLength(1);
		expect(result.emptySlots[0]!.rule.id).toBe('no-fitting-workout');
	});

	it('reports the calendar gap when selected days cannot reach the required volume', () => {
		const result = generateGoalPlan({
			...base,
			goalDay: '2027-01-18',
			required: makeCapacity({ weeklyMinutes: 10000, longestSessionMinutes: 100 }),
			workouts: [ride({ id: 'w-60', minutes: 60 })]
		});
		expect(result.appliedRules.some((rule) => rule.explanation.includes('Calendar gap'))).toBe(true);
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
		const result = generateGoalPlan({ ...base, workouts: legacySpelled });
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
		const slots = expandGoalSlots(
			[
				{ weekday: 1, sport: 'ride' },
				{ weekday: 2, sport: 'ride' },
				{ weekday: 3, sport: 'ride' }
			],
			'2026-12-21', '2026-12-28', UTC
		);
		const prescriptions = prescribeWeek(slots, weekTarget, demonstrated, 5);
		expect(prescriptions.map((p) => p.role)).toEqual(['long', 'intensity', 'recovery']);
		expect(prescriptions.map((p) => p.slot.date)).toEqual(['2026-12-21', '2026-12-22', '2026-12-23']);
	});

	it('records the multi-day-stages rule on every prescription', () => {
		const slots = expandGoalSlots(
			[{ weekday: 1, sport: 'ride' }, { weekday: 2, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const prescriptions = prescribeWeek(slots, weekTarget, demonstrated, 5);
		for (const prescription of prescriptions) {
			expect(prescription.appliedRules.map((rule) => rule.id)).toContain('multi-day-stages');
		}
	});

	it('falls back to the default role order without consecutive days', () => {
		// Tuesday, Thursday, Saturday: no adjacent days.
		const slots = expandGoalSlots(
			[{ weekday: 2, sport: 'ride' }, { weekday: 4, sport: 'ride' }, { weekday: 6, sport: 'ride' }],
			'2026-12-21', '2026-12-28', UTC
		);
		const multi = prescribeWeek(slots, weekTarget, demonstrated, 5);
		const single = prescribeWeek(slots, weekTarget, demonstrated, 1);
		expect(multi.map((p) => p.role)).toEqual(single.map((p) => p.role));
	});

	it('generates a plan whose applied rules include multi-day-stages', () => {
		const result = generateGoalPlan({
			goal: granFondoGoal,
			days: [{ weekday: 1, sport: 'ride' }, { weekday: 2, sport: 'ride' }],
			startDay: '2026-12-21',
			goalDay: '2027-01-18',
			timeZone: UTC,
			demonstrated,
			required: weekTarget.target,
			workouts: [
				{
					id: 'hard-300',
					sport: 'ride',
					minutes: 300,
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
