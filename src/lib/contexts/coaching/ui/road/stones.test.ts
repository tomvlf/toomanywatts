// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { measureRoad, roadFrame, type RoadSeason } from './road';
import { stoneStop } from './stones';

const size = measureRoad(390, 735, 105, 90, false);
const season: RoadSeason = {
	minutes: [235, 255, 265, 195, 295, 320, 345, 235, 370, 395, 410, 290, 430, 455, 460, 325, 135],
	current: 6,
	now: 7,
	started: true
};

describe('the button of a week', () => {
	const stops = (at: number) =>
		roadFrame(size, season, at).stops.map((stop) => ({
			...stop,
			...stoneStop(stop, size, season, at, false)
		}));

	it('stays under the bike for the week you are at', () => {
		const frame = roadFrame(size, season, 7);
		const here = frame.stops.find((stop) => stop.here)!;
		expect(stoneStop(here, size, season, 7, false)).toBe(here);
	});

	it('is at least 24 pixels and stands on the page', () => {
		for (let at = 1; at <= 18; at += 0.25)
			for (const stop of stops(at).filter((item) => !item.here)) {
				expect(stop.size).toBeGreaterThanOrEqual(24);
				const left = stop.left ? size.w + stop.x - stop.size : stop.x;
				expect(left).toBeGreaterThan(-stop.size);
				expect(left).toBeLessThan(size.w);
			}
	});

	it('moves the weeks aside for the wider lane of a swim', () => {
		const stop = roadFrame(size, season, 7).stops.find((item) => !item.here)!;
		const road = stoneStop(stop, size, season, 7, false);
		const water = stoneStop(stop, size, season, 7, false, 2.3);
		expect(Math.abs(water.x - road.x)).toBeGreaterThan(0);
	});

	it('puts the words on the other side when your head is there', () => {
		// Week 13 lies to the left of the bike in week 12, and its words would be behind the rider.
		const week = stops(12).find((stop) => stop.index === 12)!;
		expect(week.left).toBe(true);
	});
});
