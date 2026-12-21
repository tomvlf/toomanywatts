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
	GRAN_FONDO_ELEVATION_M,
	GRAN_FONDO_INTENSITY_MINUTES,
	GRAN_FONDO_GOAL_SPECIFIC_MINUTES
} from './goal-templates';

/** Gran Fondo template fixture matching the owner-approved constants. */
const granFondoTemplate: GoalTemplate = {
	id: 'gran-fondo',
	version: 1,
	name: 'Gran Fondo voltooien',
	sport: 'ride',
	intent: 'complete',
	required: {
		weeklyMinutes: GRAN_FONDO_WEEKLY_MINUTES,
		longestSessionMinutes: GRAN_FONDO_LONGEST_SESSION_MINUTES,
		goalSpecificMinutes: GRAN_FONDO_GOAL_SPECIFIC_MINUTES,
		elevationM: GRAN_FONDO_ELEVATION_M,
		intensityMinutes: GRAN_FONDO_INTENSITY_MINUTES,
		loadByMethod: []
	}
};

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

describe('requiredFromTemplate', () => {
	it('copies the template required vector', () => {
		const required = requiredFromTemplate(granFondoTemplate);
		expect(required.weeklyMinutes).toBe(240);
		expect(required.longestSessionMinutes).toBe(180);
		expect(required.elevationM).toBe(1500);
		expect(required.intensityMinutes).toBe(45);
		expect(required.goalSpecificMinutes).toBe(120);
	});
});

describe('demonstratedFromHistory', () => {
	it('returns empty capacity for no history', () => {
		const demonstrated = demonstratedFromHistory([]);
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
				goalSpecificMinutes: null,
				elevationM: 800,
				intensityMinutes: 20
			}
		];
		const demonstrated = demonstratedFromHistory(history);
		expect(demonstrated.weeklyMinutes).toBe(180);
		expect(demonstrated.longestSessionMinutes).toBe(150);
		expect(demonstrated.elevationM).toBe(800);
		expect(demonstrated.intensityMinutes).toBe(20);
		expect(demonstrated.loadByMethod).toHaveLength(1);
		expect(demonstrated.loadByMethod[0]!.weeklyTss).toBe(100);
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
			weeklyMinutes: 250,
			longestSessionMinutes: 200,
			goalSpecificMinutes: 130,
			elevationM: 1600,
			intensityMinutes: 50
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
			elevationM: 500,
			intensityMinutes: 15
		});
		const projected = makeCapacity({
			weeklyMinutes: 200,
			longestSessionMinutes: 150,
			elevationM: 1000,
			intensityMinutes: 35
		});
		const result = assessGoal(required, demonstrated, projected, 6);
		expect(result.status).toBe('behind');
		expect(result.gaps.length).toBeGreaterThan(0);
		const weekGap = result.gaps.find((g) => g.field === 'weeklyMinutes');
		expect(weekGap).toBeDefined();
		expect(weekGap!.required).toBe(240);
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
		elevationM: 200,
		intensityMinutes: 10
	});
	const required = makeCapacity({
		weeklyMinutes: 240,
		longestSessionMinutes: 180,
		elevationM: 1500,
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
		expect(result.elevationM).toBe(1500);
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

	it('produces weekly targets from start to goal', () => {
		// 28-day horizon = 4 weeks
		const targets = computeTrajectory(demonstrated, required, '2026-12-21', '2027-01-18', 'UTC');
		expect(targets).toHaveLength(4);
		expect(targets[0]!.weekStart).toBe('2026-12-21');
		expect(targets[0]!.progress).toBe(0);
		expect(targets[3]!.progress).toBeGreaterThan(0.7);
	});

	it('marks checkpoint weeks', () => {
		const targets = computeTrajectory(demonstrated, required, '2026-12-21', '2027-01-18', 'UTC');
		const hasCheckpoint = targets.some((t) =>
			t.appliedRules.some((r) => r.explanation.includes('Checkpoint'))
		);
		expect(hasCheckpoint).toBe(true);
	});

	it('throws when goal day is before start day', () => {
		expect(() =>
			computeTrajectory(demonstrated, required, '2027-01-18', '2026-12-21', 'UTC')
		).toThrow();
	});

	it('throws on invalid calendar days', () => {
		expect(() =>
			computeTrajectory(demonstrated, required, 'not-a-date', '2027-01-18', 'UTC')
		).toThrow();
	});

	it('is deterministic across calls', () => {
		const a = computeTrajectory(demonstrated, required, '2026-12-21', '2027-01-18', 'UTC');
		const b = computeTrajectory(demonstrated, required, '2026-12-21', '2027-01-18', 'UTC');
		expect(a).toEqual(b);
	});
});
