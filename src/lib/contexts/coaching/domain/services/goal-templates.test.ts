// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	CENTURY_TEMPLATE,
	GOAL_TEMPLATES,
	GRAN_FONDO_ELEVATION_M,
	GRAN_FONDO_GOAL_SPECIFIC_MINUTES,
	GRAN_FONDO_INTENSITY_MINUTES,
	GRAN_FONDO_LONGEST_SESSION_MINUTES,
	GRAN_FONDO_PERFORM_TEMPLATE,
	GRAN_FONDO_TEMPLATE,
	GRAN_FONDO_WEEKLY_MINUTES,
	HALF_MARATHON_TEMPLATE,
	HOLIDAY_RIDES_TEMPLATE,
	MARATHON_TEMPLATE,
	MOUNTAIN_STAGE_5_TEMPLATE,
	TRAIL_STAGE_5_TEMPLATE,
	getGoalTemplate
} from './goal-templates';

describe('goal template registry', () => {
	it('holds the eight owner-approved templates with unique ids', () => {
		expect(GOAL_TEMPLATES.map((t) => t.id)).toEqual([
			'gran-fondo',
			'gran-fondo-perform',
			'century',
			'holiday-rides',
			'half-marathon',
			'marathon',
			'mountain-stage-5',
			'trail-stage-5'
		]);
	});

	it('carries the owner-approved gran-fondo constants (version 2)', () => {
		expect(GRAN_FONDO_TEMPLATE.version).toBe(2);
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

	it('locks the approved numbers of every template', () => {
		const required = (template: (typeof GOAL_TEMPLATES)[number]) => template.required;
		expect(required(GRAN_FONDO_TEMPLATE)).toMatchObject({
			weeklyMinutes: 540,
			longestSessionMinutes: 240,
			goalSpecificMinutes: 120,
			elevationM: 1500,
			intensityMinutes: 108
		});
		expect(required(GRAN_FONDO_PERFORM_TEMPLATE)).toMatchObject({
			weeklyMinutes: 660,
			longestSessionMinutes: 300,
			goalSpecificMinutes: 180,
			elevationM: 1500,
			intensityMinutes: 132
		});
		expect(required(CENTURY_TEMPLATE)).toMatchObject({
			weeklyMinutes: 540,
			longestSessionMinutes: 240,
			goalSpecificMinutes: 60,
			elevationM: 600,
			intensityMinutes: 108
		});
		expect(required(HOLIDAY_RIDES_TEMPLATE)).toMatchObject({
			weeklyMinutes: 180,
			longestSessionMinutes: 120,
			goalSpecificMinutes: 30,
			elevationM: 300,
			intensityMinutes: 36
		});
		expect(required(HALF_MARATHON_TEMPLATE)).toMatchObject({
			weeklyMinutes: 240,
			longestSessionMinutes: 110,
			goalSpecificMinutes: 45,
			elevationM: 300,
			intensityMinutes: 48
		});
		expect(required(MARATHON_TEMPLATE)).toMatchObject({
			weeklyMinutes: 360,
			longestSessionMinutes: 180,
			goalSpecificMinutes: 60,
			elevationM: 600,
			intensityMinutes: 72
		});
		expect(required(MOUNTAIN_STAGE_5_TEMPLATE)).toMatchObject({
			weeklyMinutes: 720,
			longestSessionMinutes: 300,
			goalSpecificMinutes: 240,
			elevationM: 3000,
			intensityMinutes: 144
		});
		expect(required(TRAIL_STAGE_5_TEMPLATE)).toMatchObject({
			weeklyMinutes: 360,
			longestSessionMinutes: 150,
			goalSpecificMinutes: 90,
			elevationM: 2000,
			intensityMinutes: 72
		});
	});

	it('marks single-day templates with stages 1 and stage races with 5 stages', () => {
		for (const template of GOAL_TEMPLATES) {
			const expected = template.id.endsWith('stage-5') ? 5 : 1;
			expect(template.stages, template.id).toBe(expected);
		}
	});

	it('derives sport from the template, never from the goal form', () => {
		expect(GRAN_FONDO_TEMPLATE.sport).toBe('ride');
		expect(HALF_MARATHON_TEMPLATE.sport).toBe('run');
		expect(MARATHON_TEMPLATE.sport).toBe('run');
	});
});

describe('getGoalTemplate', () => {
	it.each(GOAL_TEMPLATES.map((t) => t.id))('returns the approved template for id %s', (id) => {
		const found = getGoalTemplate(id);
		expect(found.ok).toBe(true);
		if (found.ok) expect(found.value.id).toBe(id);
	});

	it('returns goal-template-unavailable for an unknown id', () => {
		const found = getGoalTemplate('ironman');
		expect(found.ok).toBe(false);
		if (!found.ok) expect(found.error).toContain('goal-template-unavailable');
	});
});
