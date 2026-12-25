// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { gradeColor } from '../palette';
import { gradesOf, hillShapes, outlineOf, roadShape } from './hill';

/** 60 pieces over 1.2 km: flat, then 10%. */
const heights = Int16Array.from({ length: 61 }, (_, i) => 500 + Math.max(0, i - 30) * 20);

it('reads the grade of each piece from heights in decimetres', () => {
	const grades = gradesOf(heights, 1200);
	expect(grades).toHaveLength(60);
	expect(grades[0]).toBe(0);
	expect(grades[59]).toBeCloseTo(10);
});

it('draws one shape per stretch of the same steepness, up to the right edge', () => {
	const shapes = hillShapes(heights, 1200, 64, 40);
	expect(shapes.map(({ color }) => color)).toEqual([gradeColor(0), gradeColor(10)]);
	expect(shapes[1].path).toContain('L64 40');
	const points = outlineOf(heights, 64, 40, 6);
	expect(points[0]).toEqual([0, 34]);
	expect(points[60]).toEqual([64, 2]);
	// A dip below the foot stays inside the box, and a flat road has a shape too.
	expect(outlineOf([10, 0, 20], 10, 10, 2).every(([, y]) => y >= 2 && y <= 8)).toBe(true);
	expect(outlineOf([5, 5, 5], 10, 10, 2).map(([, y]) => y)).toEqual([8, 8, 8]);
});

it('fits a road seen from above in its box', () => {
	const { path, top } = roadShape(Float64Array.from([0.5, 0.5, 0.501, 0.499]), 64, 40);
	expect(path).toBe('M17 35L47 5');
	expect(top).toEqual([47, 5]);
});
