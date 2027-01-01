// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	CENTURY_TEMPLATE,
	GOAL_TEMPLATES,
	GRAN_FONDO_INTENSITY_MINUTES,
	GRAN_FONDO_LONGEST_SESSION_MINUTES,
	GRAN_FONDO_PERFORM_TEMPLATE,
	GRAN_FONDO_TEMPLATE,
	GRAN_FONDO_WEEKLY_MINUTES,
	HALF_MARATHON_TEMPLATE,
	HOLIDAY_RIDES_TEMPLATE,
	MARATHON_TEMPLATE,
	MOUNTAIN_STAGE_5_TEMPLATE,
	OPEN_WATER_3_TEMPLATE,
	OPEN_WATER_5_TEMPLATE,
	HEAD_RACE_TEMPLATE,
	ROW_2000_TEMPLATE,
	ROW_HALF_TEMPLATE,
	SWIM_1500_TEMPLATE,
	TRAIL_STAGE_5_TEMPLATE,
	getGoalTemplate
} from './goal-templates';

describe('goal template registry', () => {
	it('holds the fourteen templates with unique ids', () => {
		expect(GOAL_TEMPLATES.map((t) => t.id)).toEqual([
			'gran-fondo',
			'gran-fondo-perform',
			'century',
			'holiday-rides',
			'half-marathon',
			'marathon',
			'swim-1500',
			'open-water-3',
			'open-water-5',
			'row-2000',
			'head-race',
			'row-half',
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
		expect(GRAN_FONDO_TEMPLATE.required.intensityMinutes).toBe(GRAN_FONDO_INTENSITY_MINUTES);
		expect(GOAL_TEMPLATES).toContain(GRAN_FONDO_TEMPLATE);
	});

	it('locks the approved numbers of every template', () => {
		const required = (template: (typeof GOAL_TEMPLATES)[number]) => template.required;
		expect(required(GRAN_FONDO_TEMPLATE)).toMatchObject({
			weeklyMinutes: 540,
			longestSessionMinutes: 240,
			intensityMinutes: 108
		});
		expect(required(GRAN_FONDO_PERFORM_TEMPLATE)).toMatchObject({
			weeklyMinutes: 660,
			longestSessionMinutes: 300,
			intensityMinutes: 132
		});
		expect(required(CENTURY_TEMPLATE)).toMatchObject({
			weeklyMinutes: 540,
			longestSessionMinutes: 240,
			intensityMinutes: 108
		});
		expect(required(HOLIDAY_RIDES_TEMPLATE)).toMatchObject({
			weeklyMinutes: 180,
			longestSessionMinutes: 120,
			intensityMinutes: 36
		});
		expect(required(HALF_MARATHON_TEMPLATE)).toMatchObject({
			weeklyMinutes: 240,
			longestSessionMinutes: 110,
			intensityMinutes: 48
		});
		expect(required(MARATHON_TEMPLATE)).toMatchObject({
			weeklyMinutes: 360,
			longestSessionMinutes: 180,
			intensityMinutes: 72
		});
		expect(required(SWIM_1500_TEMPLATE)).toMatchObject({
			weeklyMinutes: 150,
			longestSessionMinutes: 60,
			intensityMinutes: 30
		});
		expect(required(OPEN_WATER_3_TEMPLATE)).toMatchObject({
			weeklyMinutes: 180,
			longestSessionMinutes: 75,
			intensityMinutes: 36
		});
		expect(required(OPEN_WATER_5_TEMPLATE)).toMatchObject({
			weeklyMinutes: 240,
			longestSessionMinutes: 105,
			intensityMinutes: 48
		});
		expect(required(ROW_2000_TEMPLATE)).toMatchObject({
			weeklyMinutes: 240,
			longestSessionMinutes: 70,
			intensityMinutes: 48
		});
		expect(required(HEAD_RACE_TEMPLATE)).toMatchObject({
			weeklyMinutes: 240,
			longestSessionMinutes: 75,
			intensityMinutes: 48
		});
		expect(required(ROW_HALF_TEMPLATE)).toMatchObject({
			weeklyMinutes: 270,
			longestSessionMinutes: 100,
			intensityMinutes: 54
		});
		expect(required(MOUNTAIN_STAGE_5_TEMPLATE)).toMatchObject({
			weeklyMinutes: 720,
			longestSessionMinutes: 300,
			intensityMinutes: 144
		});
		expect(required(TRAIL_STAGE_5_TEMPLATE)).toMatchObject({
			weeklyMinutes: 360,
			longestSessionMinutes: 150,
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
		expect(SWIM_1500_TEMPLATE.sport).toBe('swim');
		expect(OPEN_WATER_3_TEMPLATE.sport).toBe('swim');
		expect(OPEN_WATER_5_TEMPLATE.sport).toBe('swim');
		for (const row of [ROW_2000_TEMPLATE, HEAD_RACE_TEMPLATE, ROW_HALF_TEMPLATE])
			expect(row.sport).toBe('row');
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
