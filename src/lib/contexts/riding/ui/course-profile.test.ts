// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { courseReadout, distanceText, gradeText, profileLine, thinProfile } from './course-profile';

const points = Array.from({ length: 2001 }, (_, i) => ({ d: i * 10, alt: i / 10, grade: 1 }));

it('thins a long profile to the cap and keeps both ends', () => {
	const thin = thinProfile(points, 500);
	expect(thin).toHaveLength(500);
	expect(thin[0]).toBe(points[0]);
	expect(thin.at(-1)).toBe(points.at(-1));
	expect(thinProfile(points.slice(0, 10), 500)).toHaveLength(10);
});

it('maps distance across the width and altitude up the height', () => {
	const line = profileLine(
		[
			{ d: 0, alt: 0, grade: 10 },
			{ d: 1000, alt: 100, grade: 10 }
		],
		1000,
		200,
		50
	);
	expect(line).toEqual([
		{ x: 0, y: 50 },
		{ x: 200, y: 0 }
	]);
});

it('pads a flat course so it draws as a level line mid-height', () => {
	const line = profileLine(
		[
			{ d: 0, alt: 10, grade: 0 },
			{ d: 100, alt: 10, grade: 0 }
		],
		100,
		100,
		40
	);
	expect(line.map((p) => p.y)).toEqual([20, 20]);
});

it('says distance, grade and what is left in plain units', () => {
	expect(distanceText(640.4)).toBe('640 m');
	expect(distanceText(12_345)).toBe('12.3 km');
	expect(gradeText(-2.46)).toBe('-2.5 %');
	expect(courseReadout({ grade: 4, distanceM: 600, lengthM: 2500, done: false })).toBe(
		'Grade 4.0 % · 600 m of 2.5 km · 1.9 km to go'
	);
	expect(courseReadout({ grade: 0, distanceM: 2500, lengthM: 2500, done: true })).toBe(
		'Course complete · 2.5 km'
	);
});

it('draws nothing without points or a positive length', () => {
	expect(profileLine([], 1000, 200, 100)).toEqual([]);
	expect(profileLine(points, 0, 200, 100)).toEqual([]);
});
