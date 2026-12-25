// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { TrackPoint } from '../model';
import { readTrackGrades } from '../../application/queries/track-grades';
import { segmentGrades } from './track-grade';

/** A fix every second at 3 m/s along the equator. */
const path = (length: number, height: (metres: number) => number | null, step = 3): TrackPoint[] =>
	Array.from({ length }, (_, i) => ({
		at: i * 1000,
		lat: 0,
		lng: (i * step) / 111_195,
		elevation: height(i * step),
		accuracy: null,
		speedMps: step,
		paused: false,
		grade: null
	}));

it('reads the slope of the road through altitude noise', () => {
	const noise = (metres: number) => ((metres * 7919) % 11) / 11 - 0.5;
	const climb = segmentGrades(path(300, (m) => 20 + m * 0.06 + noise(m)));
	expect(climb.every((grade) => grade !== null && Math.abs(grade - 0.06) < 0.03)).toBe(true);
	const middle = climb.slice(50, 250) as number[];
	expect(middle.reduce((sum, grade) => sum + grade, 0) / middle.length).toBeCloseTo(0.06, 2);
	expect(segmentGrades(path(100, () => 20)).every((grade) => grade === 0)).toBe(true);
});

it('says nothing without altitude or with too little path', () => {
	expect(segmentGrades(path(50, () => null)).every((grade) => grade === null)).toBe(true);
	expect(segmentGrades(path(5, (m) => m))).toEqual([null, null, null, null, null]);
	expect(segmentGrades(path(100, () => 5, 0)).every((grade) => grade === null)).toBe(true);
	expect(segmentGrades([])).toEqual([]);
	// One unknown altitude leaves its neighbours measured.
	const gap = segmentGrades(path(60, (m) => (m === 90 ? null : m * 0.1)));
	expect(gap[30]).toBeNull();
	expect(gap[31]).toBeCloseTo(0.1);
});

it('keys the grades of every segment by fix time', () => {
	const later = path(40, (m) => m * 0.05).map((point) => ({ ...point, at: point.at + 100_000 }));
	const grades = readTrackGrades({
		id: 't',
		sport: 'run',
		startedAt: 0,
		status: 'saved',
		segments: [{ points: path(40, () => 10) }, { points: later }]
	});
	expect(grades.get(20_000)).toBeCloseTo(0);
	expect(grades.get(120_000)).toBeCloseTo(0.05);
	expect(grades.has(50_000)).toBe(false);
});
