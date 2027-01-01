// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { GRADE_CLASSES, categoryColor, clock, gradeColor, km, metres, percent } from './palette';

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

/** How bright a color is, as WCAG counts it. */
const luminance = (hex: string) =>
	[1, 3, 5]
		.map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
		.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
		.reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);

describe('categoryColor', () => {
	it('carries white text that is easy to read', () => {
		const categories = ['HC', 'Cat 1', 'Cat 2', 'Cat 3', 'Cat 4', null] as const;
		for (const category of categories)
			expect(1.05 / (luminance(categoryColor(category)) + 0.05)).toBeGreaterThan(4.5);
		expect(new Set(categories.map(categoryColor)).size).toBe(categories.length);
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
		expect(clock(90_000)).toBe('1:30');
		expect(clock(0)).toBe('0:00');
		expect(clock(59_500)).toBe('1:00');
	});
});
