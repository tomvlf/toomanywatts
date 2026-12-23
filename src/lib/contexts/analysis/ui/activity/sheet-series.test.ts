// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	bucketAt,
	covered,
	has,
	kmAt,
	mainChannel,
	placeOf,
	secondAt,
	sheetSeries
} from './sheet-series';
import { route, timeline } from './sheet-series.fixture';

describe('sheetSeries', () => {
	it('joins the sensors with the route and rules it in kilometres', () => {
		const series = sheetSeries(timeline(30, { power: Array(30).fill(200) }), route(30));
		expect(series.totalKm).toBe(3);
		expect(series.km?.[10]).toBe(1);
		expect(series.elevation[1]).toBe(110);
		expect(placeOf(series, 100)).toBe('1.0 km');
		expect(secondAt(series, 1)).toBe(100);
		expect(covered(series, { from: 100, to: 200 })).toEqual({ metres: 1000, climbed: 100 });
	});

	it('prefers a recorded speed and falls back to the one the GPS covered', () => {
		const recorded = Array.from({ length: 5 }, () => 30);
		expect(sheetSeries(timeline(5, { speed: recorded }), route(5)).speed).toBe(recorded);
		expect(sheetSeries(timeline(5), route(5)).speed[0]).toBe(36);
	});

	it('reads the clock and leaves the GPS channels empty without a route', () => {
		const series = sheetSeries(timeline(5, { hr: Array(5).fill(140) }), null);
		expect(series.km).toBeNull();
		expect(series.elevation.every((value) => value === null)).toBe(true);
		expect([placeOf(series, 40), kmAt(series, 40), secondAt(series, 1)]).toEqual(['0:40', 0, 0]);
		expect(covered(series, { from: 0, to: 20 })).toEqual({ metres: null, climbed: null });
	});

	it('does not count a track that went nowhere as a route', () => {
		const still = route(5);
		const parked = {
			...still,
			progress: { ...still.progress, metres: still.progress.metres.map(() => 0) }
		};
		expect(sheetSeries(timeline(5), parked).route).toBeNull();
	});
});

it('leads with power, else speed, else heart rate', () => {
	const hr = Array(5).fill(140);
	const lead = (line: ReturnType<typeof timeline>) => mainChannel(sheetSeries(line, null));
	expect(lead(timeline(5, { power: Array(5).fill(1), hr }))).toBe('power');
	expect(lead(timeline(5, { speed: Array(5).fill(1), hr }))).toBe('speed');
	expect(lead(timeline(5, { hr }))).toBe('hr');
	expect(has(sheetSeries(timeline(5, { hr }), null), 'power')).toBe(false);
});

it('keeps a moment inside the buckets', () => {
	const series = sheetSeries(timeline(5), null);
	expect([-10, 0, 19, 999].map((second) => bucketAt(series, second))).toEqual([0, 0, 1, 4]);
});
