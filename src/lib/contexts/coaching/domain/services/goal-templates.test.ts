// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GoalRequirements } from '../goal-model';
import {
	GOAL_TEMPLATES,
	GRAN_FONDO_ELEVATION_M,
	GRAN_FONDO_GOAL_SPECIFIC_MINUTES,
	GRAN_FONDO_INTENSITY_MINUTES,
	GRAN_FONDO_LONGEST_SESSION_MINUTES,
	GRAN_FONDO_TEMPLATE,
	GRAN_FONDO_WEEKLY_MINUTES,
	matchGoalTemplate
} from './goal-templates';

const rideComplete: GoalRequirements = {
	sport: 'ride',
	intent: 'complete',
	targetDurationMinutes: null,
	targetDistanceM: null,
	targetElevationM: null,
	surface: null,
	terrain: null
};

describe('GRAN_FONDO_TEMPLATE', () => {
	it('carries the owner-approved constants', () => {
		expect(GRAN_FONDO_TEMPLATE.required.weeklyMinutes).toBe(GRAN_FONDO_WEEKLY_MINUTES);
		expect(GRAN_FONDO_TEMPLATE.required.longestSessionMinutes).toBe(
			GRAN_FONDO_LONGEST_SESSION_MINUTES
		);
		expect(GRAN_FONDO_TEMPLATE.required.goalSpecificMinutes).toBe(
			GRAN_FONDO_GOAL_SPECIFIC_MINUTES
		);
		expect(GRAN_FONDO_TEMPLATE.required.elevationM).toBe(GRAN_FONDO_ELEVATION_M);
		expect(GRAN_FONDO_TEMPLATE.required.intensityMinutes).toBe(GRAN_FONDO_INTENSITY_MINUTES);
		expect(GOAL_TEMPLATES).toContain(GRAN_FONDO_TEMPLATE);
	});
});

describe('matchGoalTemplate', () => {
	it('matches a ride complete goal to the Gran Fondo template', () => {
		const matched = matchGoalTemplate(rideComplete);
		expect(matched.ok).toBe(true);
		if (matched.ok) expect(matched.value.id).toBe('gran-fondo');
	});

	it('matches regardless of surface, terrain or target fields', () => {
		const matched = matchGoalTemplate({
			...rideComplete,
			surface: 'gravel',
			terrain: 'mountain',
			targetElevationM: 2000
		});
		expect(matched.ok).toBe(true);
	});

	it('returns goal-template-unavailable for an unmatched sport', () => {
		const matched = matchGoalTemplate({ ...rideComplete, sport: 'run' });
		expect(matched.ok).toBe(false);
		if (!matched.ok) expect(matched.error).toContain('goal-template-unavailable');
	});

	it('returns goal-template-unavailable for an unmatched intent', () => {
		const matched = matchGoalTemplate({ ...rideComplete, intent: 'perform' });
		expect(matched.ok).toBe(false);
		if (!matched.ok) expect(matched.error).toContain('goal-template-unavailable');
	});
});
