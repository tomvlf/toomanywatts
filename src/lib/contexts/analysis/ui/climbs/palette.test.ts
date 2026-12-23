// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	GRADE_CLASSES,
	categoryColor,
	clock,
	gradeColor,
	km,
	metres,
	percent
} from './palette';

describe('GRADE_CLASSES', () => {
	it('ascends through six bands ending open-ended', () => {
		expect(GRADE_CLASSES).toHaveLength(6);
		for (let index = 1; index < GRADE_CLASSES.length; index++)
			expect(GRADE_CLASSES[index]!.max).toBeGreaterThan(GRADE_CLASSES[index - 1]!.max);
		expect(GRADE_CLASSES.at(-1)!.max).toBe(Infinity);
	});
});

describe('gradeColor', () => {
	it('takes the first class whose maximum the grade stays below', () => {
		expect(gradeColor(0)).toBe('var(--color-grade-1)');
		expect(gradeColor(2.9)).toBe('var(--color-grade-1)');
		expect(gradeColor(3)).toBe('var(--color-grade-2)');
		expect(gradeColor(9)).toBe('var(--color-grade-4)');
		expect(gradeColor(16)).toBe('var(--color-grade-6)');
		expect(gradeColor(40)).toBe('var(--color-grade-6)');
	});

	it('classes downhill grades by absolute grade', () => {
		expect(gradeColor(-5)).toBe('var(--color-grade-2)');
	});
});

describe('categoryColor', () => {
	it('maps each Strava category and keeps unclassified climbs neutral', () => {
		expect(categoryColor('HC')).toBe('#b5002a');
		expect(categoryColor('Cat 1')).toBe('#ff2a2a');
		expect(categoryColor('Cat 2')).toBe('#ff8a12');
		expect(categoryColor('Cat 3')).toBe('#2fbf3a');
		expect(categoryColor('Cat 4')).toBe('#2f7fd1');
		expect(categoryColor(null)).toBe('#6b7280');
	});
});

describe('value formatting', () => {
	it('kilometres with one decimal', () => {
		expect(km(5270)).toBe('5.3 km');
		expect(km(0)).toBe('0.0 km');
	});

	it('metres rounded to whole units', () => {
		expect(metres(123.6)).toBe('124 m');
		expect(metres(123.4)).toBe('123 m');
	});

	it('percent with one decimal', () => {
		expect(percent(7.24)).toBe('7.2%');
		expect(percent(7.26)).toBe('7.3%');
	});

	it('elapsed time as minutes and seconds', () => {
		expect(clock(90_000)).toBe('1:30 min');
		expect(clock(0)).toBe('0:00 min');
		expect(clock(59_500)).toBe('1:00 min');
	});
});
