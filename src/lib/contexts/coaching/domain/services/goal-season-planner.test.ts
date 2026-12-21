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
		goalSpecificMinutes: null,
		elevationM: null,
		intensityMinutes: null,
		loadByMethod: [],
		...overrides
	};
}

const granFondoGoal: GoalRequirements = {
	sport: 'ride',
	intent: 'complete',
	targetDurationMinutes: 360,
	targetDistanceM: 120000,
	targetElevationM: 1500,
	surface: 'road',
	terrain: 'rolling'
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
			goalSpecificMinutes: 60,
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
		goalSpecificMinutes: 120,
		elevationM: 1500,
		intensityMinutes: 45
	});

	const workouts: readonly GoalWorkoutReference[] = [
		{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40, surface: 'road', terrain: 'flat', elevationM: 100 },
		{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60, surface: 'road', terrain: 'rolling', elevationM: 500 },
		{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80, surface: 'road', terrain: 'rolling', elevationM: 800 },
		{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120, surface: 'road', terrain: 'mountain', elevationM: 1500 },
		{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70, surface: 'road', terrain: 'rolling', elevationM: 300 },
		{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100, surface: 'road', terrain: 'rolling', elevationM: 500 },
		{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15, surface: 'road', terrain: 'flat', elevationM: 50 }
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
