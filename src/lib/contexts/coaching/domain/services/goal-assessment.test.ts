// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { CapacityVector, GoalTemplate } from '../goal-model';
import type { GoalHistoryEntry } from '../goal-ports';
import {
	assessGoal,
	demonstratedFromHistory,
	requiredFromTemplate
} from './goal-assessment';
import { computeTrajectory, projectCapacity } from './goal-trajectory';
import {
	GRAN_FONDO_WEEKLY_MINUTES,
	GRAN_FONDO_LONGEST_SESSION_MINUTES,
	GRAN_FONDO_INTENSITY_MINUTES
} from './goal-templates';

/** Gran Fondo template fixture matching the owner-approved constants. */
const granFondoTemplate: GoalTemplate = {
	id: 'gran-fondo',
	version: 2,
	name: 'Gran Fondo voltooien',
	sport: 'ride',
	stages: 1,
	required: {
		weeklyMinutes: GRAN_FONDO_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_LONGEST_SESSION_MINUTES,
		intensityMinutes: GRAN_FONDO_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

function makeCapacity(overrides: Partial<CapacityVector> = {}): CapacityVector {
	return {
		weeklyMinutes: null,
		longestSessionMinutes: null,
		intensityMinutes: null,
		loadByMethod: [],
		...overrides
	};
}

describe('requiredFromTemplate', () => {
	it('copies the template required vector', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		expect(required.weeklyMinutes).toBe(540);
		expect(required.longestSessionMinutes).toBe(240);
		expect(required.intensityMinutes).toBe(108);
	});
});

describe('demonstratedFromHistory', () => {
	it('returns empty capacity for no history', () => {
		const demonstrated = demonstratedFromHistory([], 'ride');
		expect(demonstrated.weeklyMinutes).toBeNull();
		expect(demonstrated.loadByMethod).toEqual([]);
	});

	it('maps history entries to capacity vector', () => {
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				activeWeeks: 6,
				weeklyMinutes: 180,
				weeklyTss: 100,
				longestSessionMinutes: 150,
				intensityMinutes: 20
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'ride');
		expect(demonstrated.weeklyMinutes).toBe(180);
		expect(demonstrated.longestSessionMinutes).toBe(150);
		expect(demonstrated.intensityMinutes).toBe(20);
		expect(demonstrated.loadByMethod).toHaveLength(1);
		expect(demonstrated.loadByMethod[0]!.weeklyTss).toBe(100);
	});

	it('assesses the goal sport, not whichever sport sorts first', () => {
		// 'ride' sorts before 'run'; a run goal must still be assessed from the
		// run history, never from the cycling volume.
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				activeWeeks: 6,
				weeklyMinutes: 360,
				weeklyTss: 300,
				longestSessionMinutes: 240,
				intensityMinutes: 60
			},
			{
				sport: 'run',
				loadMethod: 'rTSS',
				activeWeeks: 4,
				weeklyMinutes: 120,
				weeklyTss: 90,
				longestSessionMinutes: 60,
				intensityMinutes: 15
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'run');
		expect(demonstrated.weeklyMinutes).toBe(120);
		expect(demonstrated.longestSessionMinutes).toBe(60);
		expect(demonstrated.intensityMinutes).toBe(15);
		expect(demonstrated.loadByMethod).toHaveLength(1);
		expect(demonstrated.loadByMethod[0]!.sport).toBe('run');
	});

	it('returns all-null capacity when the goal sport has no history entry', () => {
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				activeWeeks: 6,
				weeklyMinutes: 360,
				weeklyTss: 300,
				longestSessionMinutes: 240,
				intensityMinutes: 60
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'run');
		expect(demonstrated.weeklyMinutes).toBeNull();
		expect(demonstrated.longestSessionMinutes).toBeNull();
		expect(demonstrated.intensityMinutes).toBeNull();
		expect(demonstrated.loadByMethod).toEqual([]);
	});

	it('prefers the registry load method over the hrTSS substitute', () => {
		// Ride's registry method is powerTSS; hrTSS may substitute but never wins
		// over an exact match, regardless of sort order.
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'hrTSS',
				activeWeeks: 6,
				weeklyMinutes: 100,
				weeklyTss: 80,
				longestSessionMinutes: 90,
				intensityMinutes: 10
			},
			{
				sport: 'ride',
				loadMethod: 'powerTSS',
				activeWeeks: 6,
				weeklyMinutes: 180,
				weeklyTss: 100,
				longestSessionMinutes: 150,
				intensityMinutes: 20
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'ride');
		expect(demonstrated.weeklyMinutes).toBe(180);
		expect(demonstrated.longestSessionMinutes).toBe(150);
		expect(demonstrated.intensityMinutes).toBe(20);
		expect(demonstrated.loadByMethod).toHaveLength(2);
	});

	it('uses hrTSS as the substitute when it is the only known method', () => {
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'hrTSS',
				activeWeeks: 6,
				weeklyMinutes: 100,
				weeklyTss: 80,
				longestSessionMinutes: 90,
				intensityMinutes: 10
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'ride');
		expect(demonstrated.weeklyMinutes).toBe(100);
		expect(demonstrated.longestSessionMinutes).toBe(90);
	});

	it('never yields capacity from an incompatible load method', () => {
		// sTSS is neither the ride registry method (powerTSS) nor the hrTSS
		// substitute: the scalars stay null, the entry stays visible in
		// loadByMethod for transparency.
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'ride',
				loadMethod: 'sTSS',
				activeWeeks: 6,
				weeklyMinutes: 180,
				weeklyTss: 100,
				longestSessionMinutes: 150,
				intensityMinutes: 20
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'ride');
		expect(demonstrated.weeklyMinutes).toBeNull();
		expect(demonstrated.longestSessionMinutes).toBeNull();
		expect(demonstrated.intensityMinutes).toBeNull();
		expect(demonstrated.loadByMethod).toHaveLength(1);
		expect(demonstrated.loadByMethod[0]!.loadMethod).toBe('sTSS');
	});

	it('does not treat another sport registry method as compatible', () => {
		// Run's registry method is rTSS; a ride-style powerTSS entry is not a
		// substitute for it.
		const history: readonly GoalHistoryEntry[] = [
			{
				sport: 'run',
				loadMethod: 'powerTSS',
				activeWeeks: 4,
				weeklyMinutes: 120,
				weeklyTss: 90,
				longestSessionMinutes: 60,
				intensityMinutes: 15
			}
		];
		const demonstrated = demonstratedFromHistory(history, 'run');
		expect(demonstrated.weeklyMinutes).toBeNull();
		expect(demonstrated.loadByMethod).toHaveLength(1);
	});
});

describe('assessGoal', () => {
	it('reports unknown when demonstrated is entirely null', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity();
		const projected = makeCapacity();
		const result = assessGoal(required, demonstrated, projected, 0);
		expect(result.status).toBe('unknown');
		expect(result.confidence).toBe('low');
	});

	it('reports on-track when demonstrated meets all required', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity({
			weeklyMinutes: 560,
			longestSessionMinutes: 250,
			intensityMinutes: 110
		});
		const result = assessGoal(required, demonstrated, demonstrated, 6);
		expect(result.status).toBe('on-track');
		expect(result.gaps).toEqual([]);
		expect(result.confidence).toBe('medium');
	});

	it('reports behind with gaps when demonstrated is below required', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity({
			weeklyMinutes: 120,
			longestSessionMinutes: 90,
			intensityMinutes: 15
		});
		const projected = makeCapacity({
			weeklyMinutes: 200,
			longestSessionMinutes: 150,
			intensityMinutes: 35
		});
		const result = assessGoal(required, demonstrated, projected, 6);
		expect(result.status).toBe('behind');
		expect(result.gaps.length).toBeGreaterThan(0);
		const weekGap = result.gaps.find((g) => g.field === 'weeklyMinutes');
		expect(weekGap).toBeDefined();
		expect(weekGap!.required).toBe(540);
		expect(weekGap!.demonstrated).toBe(120);
	});

	it('reports low confidence with fewer than 4 active weeks', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity({ weeklyMinutes: 100 });
		const result = assessGoal(required, demonstrated, demonstrated, 2);
		expect(result.confidence).toBe('low');
	});

	it('reports medium confidence with 4+ active weeks', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity({ weeklyMinutes: 100 });
		const result = assessGoal(required, demonstrated, demonstrated, 4);
		expect(result.confidence).toBe('medium');
	});

	it('never emits a success probability', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		const demonstrated = makeCapacity({ weeklyMinutes: 120 });
		const result = assessGoal(required, demonstrated, demonstrated, 6);
		expect(result).not.toHaveProperty('successProbability');
		expect(result).not.toHaveProperty('probability');
		expect(result).not.toHaveProperty('guarantee');
	});
});

describe('projectCapacity', () => {
	const demonstrated = makeCapacity({
		weeklyMinutes: 100,
		longestSessionMinutes: 60,
		intensityMinutes: 10
	});
	const required = makeCapacity({
		weeklyMinutes: 240,
		longestSessionMinutes: 180,
		intensityMinutes: 45
	});

	it('returns demonstrated at progress 0', () => {
		const result = projectCapacity(demonstrated, required, 0);
		expect(result.weeklyMinutes).toBe(100);
		expect(result.longestSessionMinutes).toBe(60);
	});

	it('returns required at progress 1', () => {
		const result = projectCapacity(demonstrated, required, 1);
		expect(result.weeklyMinutes).toBe(240);
		expect(result.longestSessionMinutes).toBe(180);
	});

	it('interpolates linearly at progress 0.5', () => {
		const result = projectCapacity(demonstrated, required, 0.5);
		// 100 + (240-100)*0.5 = 170
		expect(result.weeklyMinutes).toBe(170);
		// 60 + (180-60)*0.5 = 120
		expect(result.longestSessionMinutes).toBe(120);
	});

	it('clamps progress above 1', () => {
		const result = projectCapacity(demonstrated, required, 1.5);
		expect(result.weeklyMinutes).toBe(240);
	});

	it('projects from zero when demonstrated is null', () => {
		const noHistory = makeCapacity();
		const result = projectCapacity(noHistory, required, 0.5);
		// 0 + 240*0.5 = 120
		expect(result.weeklyMinutes).toBe(120);
	});

	it('keeps null when required is null', () => {
		const noRequirement = makeCapacity({ weeklyMinutes: null });
		const result = projectCapacity(demonstrated, noRequirement, 0.5);
		expect(result.weeklyMinutes).toBeNull();
	});
});

describe('computeTrajectory', () => {
	const demonstrated = makeCapacity({ weeklyMinutes: 100, longestSessionMinutes: 60 });
	const required = makeCapacity({ weeklyMinutes: 240, longestSessionMinutes: 180 });

	/** Unwrap the trajectory Result; a planner error fails the test. */
	function trajectory(
		startDay: string,
		goalDay: string,
		timeZone = 'UTC'
	): readonly import('./goal-trajectory').TrajectoryWeekTarget[] {
		const result = computeTrajectory(demonstrated, required, startDay, goalDay, timeZone);
		if (!result.ok) throw new Error(result.error);
		return result.value;
	}

	it('produces weekly targets from start to goal', () => {
		// 28-day horizon = 4 weeks
		const targets = trajectory('2026-12-21', '2027-01-18');
		expect(targets).toHaveLength(4);
		expect(targets[0]!.weekStart).toBe('2026-12-21');
		expect(targets[0]!.progress).toBe(0);
		expect(targets[3]!.progress).toBeGreaterThan(0.7);
	});

	it('marks checkpoint weeks', () => {
		const targets = trajectory('2026-12-21', '2027-01-18');
		const hasCheckpoint = targets.some((t) =>
			t.appliedRules.some((r) => r.explanation.includes('Checkpoint'))
		);
		expect(hasCheckpoint).toBe(true);
	});

	it('returns an error when goal day is before start day', () => {
		const result = computeTrajectory(demonstrated, required, '2027-01-18', '2026-12-21', 'UTC');
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Goal day must be after the start day');
	});

	it('returns an error on invalid calendar days', () => {
		const result = computeTrajectory(demonstrated, required, 'not-a-date', '2027-01-18', 'UTC');
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Invalid calendar day');
	});

	it('returns an error on an invalid timezone instead of throwing', () => {
		const result = computeTrajectory(demonstrated, required, '2026-12-21', '2027-01-18', '');
		expect(result.ok).toBe(false);
	});

	it('is deterministic across calls', () => {
		const a = trajectory('2026-12-21', '2027-01-18');
		const b = trajectory('2026-12-21', '2027-01-18');
		expect(a).toEqual(b);
	});
});
