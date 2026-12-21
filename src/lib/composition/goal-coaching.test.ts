// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from 'vitest';
import { fixedClock } from '../shared-kernel/types';
import type { GoalRequirements } from '../contexts/coaching/domain/goal-model';
import type { GoalWorkoutReference } from '../contexts/coaching/domain/goal-ports';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../contexts/coaching/domain/goal-memory';
import { MemoryPlanRepository } from '../contexts/coaching/domain/memory';
import {
	composeGoalCoaching,
	goalCoachingRegistrations,
	hasGoalCoachingMode,
	registerGoalCoaching,
	resetGoalCoachingForTests,
	type GoalPlanFormInput
} from './goal-coaching';

describe('goal-coaching composition seam', () => {
	beforeEach(() => {
		resetGoalCoachingForTests();
	});

	it('starts with no registrations', () => {
		expect(goalCoachingRegistrations()).toEqual([]);
		expect(hasGoalCoachingMode('legacy')).toBe(false);
		expect(hasGoalCoachingMode('goal-directed')).toBe(false);
	});

	it('registers a module and reports its modes', () => {
		registerGoalCoaching({
			name: 'goal-planner',
			modes: ['goal-directed']
		});
		expect(goalCoachingRegistrations()).toHaveLength(1);
		expect(hasGoalCoachingMode('goal-directed')).toBe(true);
		expect(hasGoalCoachingMode('legacy')).toBe(false);
	});

	it('rejects duplicate registration names', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		expect(() =>
			registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] })
		).toThrow('already registered');
	});

	it('supports multiple modules', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		registerGoalCoaching({ name: 'goal-warnings', modes: ['goal-directed'] });
		expect(goalCoachingRegistrations()).toHaveLength(2);
	});

	it('resets between tests', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		resetGoalCoachingForTests();
		expect(goalCoachingRegistrations()).toEqual([]);
	});
});

describe('composeGoalCoaching', () => {
	beforeEach(() => {
		resetGoalCoachingForTests();
	});

	const goal: GoalRequirements = {
		sport: 'ride',
		intent: 'complete',
		targetDurationMinutes: 360,
		targetDistanceM: 120000,
		targetElevationM: 1500,
		surface: 'road',
		terrain: 'rolling'
	};

	const formInput: GoalPlanFormInput = {
		goalName: 'Gran Fondo Sportive',
		goal,
		startDate: '2026-12-21',
		goalDate: '2027-03-15',
		timeZone: 'UTC',
		days: [
			{ weekday: 2, sport: 'ride' },
			{ weekday: 4, sport: 'ride' },
			{ weekday: 6, sport: 'ride' }
		]
	};

	const workouts: readonly GoalWorkoutReference[] = [
		{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60, surface: 'road', terrain: 'rolling', elevationM: 500 },
		{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80, surface: 'road', terrain: 'rolling', elevationM: 800 },
		{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120, surface: 'road', terrain: 'mountain', elevationM: 1500 },
		{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70, surface: 'road', terrain: 'rolling', elevationM: 300 },
		{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15, surface: 'road', terrain: 'flat', elevationM: 50 }
	];

	function compose() {
		const plans = new MemoryPlanRepository();
		const coaching = composeGoalCoaching({
			history: new MemoryGoalHistoryReader([
				{
					sport: 'ride',
					loadMethod: 'powerTSS',
					activeWeeks: 6,
					weeklyMinutes: 180,
					weeklyTss: 100,
					longestSessionMinutes: 150,
					goalSpecificMinutes: null,
					elevationM: 800,
					intensityMinutes: 20
				}
			]),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			plans,
			clock: fixedClock(Date.UTC(2026, 11, 21, 12, 0, 0)),
			newId: () => 'plan-1'
		});
		return { plans, goalCoaching: coaching };
	}

	it('registers the goal-planner module for goal-directed mode', () => {
		compose();
		expect(hasGoalCoachingMode('goal-directed')).toBe(true);
		expect(hasGoalCoachingMode('legacy')).toBe(false);
		expect(goalCoachingRegistrations().map((r) => r.name)).toEqual(['goal-planner']);
	});

	it('previews the form input against the matched template and real history', async () => {
		const { goalCoaching } = compose();
		const previewed = await goalCoaching.previewGoal(formInput);
		expect(previewed.ok).toBe(true);
		if (previewed.ok) {
			expect(previewed.value.assessment.required.weeklyMinutes).toBe(240);
			expect(previewed.value.assessment.demonstrated.weeklyMinutes).toBe(180);
			expect(previewed.value.sessions.length).toBeGreaterThan(0);
		}
	});

	it('creates and saves a goal-directed plan from the form input', async () => {
		const { plans, goalCoaching } = compose();
		const created = await goalCoaching.createGoal(formInput);
		expect(created.ok).toBe(true);
		if (!created.ok) return;
		expect(created.value).toBe('plan-1');
		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		expect(saved.value.planningMode).toBe('goal-directed');
		expect(saved.value.goalRequirements).toEqual(goal);
		expect(saved.value.weeks.flatMap((week) => week.sessions).length).toBeGreaterThan(0);
	});

	it('returns goal-template-unavailable for an unmatched goal and saves nothing', async () => {
		const { plans, goalCoaching } = compose();
		const unmatched: GoalPlanFormInput = {
			...formInput,
			goal: { ...goal, sport: 'run' }
		};
		const previewed = await goalCoaching.previewGoal(unmatched);
		expect(previewed.ok).toBe(false);
		if (!previewed.ok) expect(previewed.error).toContain('goal-template-unavailable');
		const created = await goalCoaching.createGoal(unmatched);
		expect(created.ok).toBe(false);
		if (!created.ok) expect(created.error).toContain('goal-template-unavailable');
		const latest = await plans.getLatest();
		expect(latest.ok).toBe(true);
		if (!latest.ok) throw new Error('latest read failed');
		expect(latest.value).toBeNull();
	});
});
