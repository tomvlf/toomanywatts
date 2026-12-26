// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { fixedClock } from '../shared-kernel/types';
import { EventBus } from '../shared-kernel/events';
import type { GoalRequirements } from '../contexts/coaching/domain/goal-model';
import type { GoalWorkoutReference } from '../contexts/coaching/domain/goal-ports';
import type { GoalPlanFormInput } from '../contexts/coaching/application/dto';
import {
	MemoryGoalHistoryReader,
	MemoryGoalWorkoutCatalog
} from '../contexts/coaching/domain/goal-memory';
import { MemoryPlanRepository } from '../contexts/coaching/domain/memory';
import { composeGoalCoaching } from './goal-coaching';

describe('composeGoalCoaching', () => {
	const goal: GoalRequirements = {
		sport: 'ride'
	};

	const formInput: GoalPlanFormInput = {
		goalName: 'Gran Fondo Sportive',
		templateId: 'gran-fondo',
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
		{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60 },
		{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80 },
		{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120 },
		{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70 },
		{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15 }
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
					intensityMinutes: 20
				}
			]),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			plans,
			clock: fixedClock(Date.UTC(2026, 11, 21, 12, 0, 0)),
			bus: new EventBus(),
			newId: () => 'plan-1'
		});
		return { plans, goalCoaching: coaching };
	}

	it('previews the form input against the chosen template and real history', async () => {
		const { goalCoaching } = compose();
		const previewed = await goalCoaching.previewGoal(formInput);
		expect(previewed.ok).toBe(true);
		if (previewed.ok) {
			expect(previewed.value.assessment.required.weeklyMinutes).toBe(540);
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

	it('returns goal-template-unavailable for an unknown template id and saves nothing', async () => {
		const { plans, goalCoaching } = compose();
		const unmatched: GoalPlanFormInput = {
			...formInput,
			templateId: 'unknown-template'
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

	it("plans for the athlete's own road and freezes its numbers in the plan", async () => {
		const { plans, goalCoaching } = compose();
		const route = {
			routeId: 'lake',
			name: 'Round the lake',
			lengthM: 120_000,
			climbedM: 1500,
			estimatedMinutes: 385,
			required: { weeklyMinutes: 608, longestSessionMinutes: 263, intensityMinutes: 122 }
		};
		const input: GoalPlanFormInput = { ...formInput, templateId: 'gpx-route', route };
		const previewed = await goalCoaching.previewGoal(input);
		if (!previewed.ok) throw new Error(previewed.error);
		expect(previewed.value.assessment.required.weeklyMinutes).toBe(608);
		expect(await goalCoaching.createGoal(input)).toEqual({ ok: true, value: 'plan-1' });
		const saved = await plans.get('plan-1');
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		expect(saved.value).toMatchObject({ goalTemplateId: 'gpx-route', goalRoute: route });
		expect(saved.value.goalAssessment?.assumptions.map(({ id }) => id)).toContain('goal-route');
	});
});
