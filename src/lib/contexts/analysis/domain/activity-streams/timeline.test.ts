// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Observation } from '../model';
import { rangeSummary, splitLength, splits, timeline } from './timeline';

const sample = (
	second: number,
	power: number | null,
	extra: Partial<Observation> = {}
): Observation => ({
	at: 5_000 + second * 1000,
	power,
	hr: null,
	cadence: null,
	speedMps: null,
	grade: null,
	...extra
});

describe('timeline', () => {
	it('averages each bucket and caps the number of buckets', () => {
		const samples = Array.from({ length: 10 }, (_, i) =>
			sample(i, i * 10, { speedMps: 10, grade: 0.05 })
		);
		const line = timeline(samples, undefined, undefined, 5);
		expect(line.bucketSeconds).toBe(2);
		expect(line.x).toEqual([0, 2, 4, 6, 8]);
		expect(line.series.power).toEqual([5, 25, 45, 65, 85]);
		expect(line.series.speed[0]).toBe(36);
		expect(line.series.grade[0]).toBe(5);
		expect(line.channels).toEqual(['power', 'speed', 'grade']);
		expect(line.duration).toBe(10);
	});

	it('leaves a pause and an unmeasured channel as gaps, never zeros', () => {
		const samples = [sample(0, 100), sample(1, null, { hr: 120 }), sample(6, 300)];
		const line = timeline(samples, undefined, undefined, 600);
		expect(line.series.power).toEqual([100, null, null, null, null, null, 300]);
		expect(line.series.hr).toEqual([null, 120, null, null, null, null, null]);
		expect(line.series.cadence.every((value) => value === null)).toBe(true);
		expect(line.channels).toEqual(['power', 'hr']);
	});

	it('carries the prescription and the workout steps on the session clock', () => {
		const samples = [sample(0, 100), sample(1, 100), sample(2, 250), sample(3, 250)];
		const line = timeline(samples, [100, 100, 250, null], [0, 0, 1, 1]);
		expect(line.series.target).toEqual([100, 100, 250, null]);
		expect(line.laps).toEqual([
			{ step: 0, from: 0, to: 2 },
			{ step: 1, from: 2, to: 4 }
		]);
		expect(line.channels).toEqual(['power', 'target']);
	});

	it('is empty without samples', () => {
		expect(timeline([])).toMatchObject({ x: [], channels: [], duration: 0 });
	});
});

describe('splits', () => {
	it('picks the shortest split giving at most 40 rows', () => {
		expect(splitLength(30 * 60)).toBe(60);
		expect(splitLength(3 * 3600)).toBe(300);
		expect(splitLength(10 * 3600)).toBe(900);
	});

	it('averages fixed windows of the session clock and skips windows without samples', () => {
		const samples = [sample(0, 100), sample(1, 200), sample(2, 300), sample(9, 400)];
		const rows = splits(samples, undefined, 2);
		expect(rows.map((row) => [row.from, row.to, row.stats.avgPower, row.stats.seconds])).toEqual([
			[0, 2, 150, 2],
			[2, 4, 300, 1],
			[8, 10, 400, 1]
		]);
		expect(splits([], undefined, 60)).toEqual([]);
	});
});

describe('rangeSummary', () => {
	it('summarizes the samples between two session-clock seconds, in either order', () => {
		const samples = Array.from({ length: 90 }, (_, i) => sample(i, i < 30 ? 100 : 300));
		const range = rangeSummary(samples, undefined, 60, 30);
		expect(range).toMatchObject({ from: 30, to: 60, normalizedPower: 300 });
		expect(range.stats).toMatchObject({ seconds: 30, avgPower: 300, maxPower: 300 });
		const short = rangeSummary(samples, undefined, 0, 10);
		expect(short.normalizedPower).toBeNull();
		expect(short.avgSpeed).toBeNull();
		expect(short.stats.avgPower).toBe(100);
	});

	it('averages speed over the seconds that measured one', () => {
		const samples = [
			sample(0, 100, { speedMps: 5 }),
			sample(1, 100),
			sample(2, 100, { speedMps: 10 })
		];
		expect(rangeSummary(samples, undefined, 0, 3).avgSpeed).toBeCloseTo(27);
	});

	it('carries the first sample time so other streams can join the timeline', () => {
		expect(timeline([sample(3, 100)]).startAt).toBe(8_000);
	});
});
