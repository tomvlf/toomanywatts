// SPDX-License-Identifier: Apache-2.0
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { GOALS } from '$lib/ui/art/goals.js';
import { ROAD } from '$lib/ui/art/road.js';
import { WATERGOALS } from '$lib/ui/art/water-goals.js';
import { goalPlace, measureRoad, roadFrame, spot, type RoadSeason } from './road';
import { stoneStop } from './stones';

const size = measureRoad(390, 735, 105, 90, false);
const season: RoadSeason = {
	minutes: [235, 255, 265, 195, 295, 320, 345, 235, 370, 395, 410, 290, 430, 455, 460, 325, 135],
	current: 6,
	now: 7,
	started: true
};
const landFor = (own: RoadSeason, water = false) =>
	ROAD.land({
		size,
		spot: (place, at) => spot(size, place, at),
		goal: goalPlace(own),
		weeks: own.minutes,
		current: own.current,
		now: own.now,
		started: own.started,
		look: water ? WATERGOALS.open3 : GOALS.trail
	});
/** The drawing on a page, with the bike at each of these places after another. */
function drawn(own: RoadSeason, ...places: number[]) {
	const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	const land = landFor(own);
	svg.innerHTML = land.art;
	for (const at of places) land.move(svg, at);
	return svg;
}

/**
 * Everything an eye can see: each visible element with its attributes, hidden subtrees left out.
 * The drawings number their ids per page (`sun12`, `cut4`); those numbers do not matter, and neither
 * does an attribute a hidden element keeps from an earlier place.
 */
function seen(svg: SVGElement): string {
	const out: string[] = [];
	const walk = (el: Element, hidden: boolean) => {
		const nowHidden = hidden || el.getAttribute('display') === 'none';
		if (!nowHidden) {
			const attrs = [...el.attributes]
				.filter((a) => !(a.name === 'display' && a.value === 'inline'))
				.map((a) => {
					const value =
						a.name === 'id'
							? a.value.replace(/\d+$/, '')
							: a.value.replace(/url\(#([a-z]+)\d+\)/g, 'url(#$1)');
					return `${a.name}=${value}`;
				})
				.sort()
				.join(' ');
			out.push(`${el.tagName} ${attrs}`);
		}
		for (const child of el.children) walk(child, nowHidden);
	};
	walk(svg, false);
	return out.join('\n');
}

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

describe('the land', () => {
	it('shows a green stone behind you, a red one ahead, and none under the bike', () => {
		const svg = drawn(season, 7);
		const shown = (week: number) =>
			svg.querySelector(`[data-week="${week}"]`)!.getAttribute('display') !== 'none';
		expect([shown(5), shown(6), shown(7)]).toEqual([true, false, true]);
		expect(svg.querySelector('[data-week="5"]')!.innerHTML).not.toBe(
			svg.querySelector('[data-week="7"]')!.innerHTML
		);
	});

	it('draws the same place the same way, however you came there', () => {
		expect(seen(drawn(season, 7, 18, 1, 9))).toBe(seen(drawn(season, 9)));
	});

	it('moves both alternating halves of water to the same place as a whole move', () => {
		const whole = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		const split = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		const land = landFor(season, true);
		whole.innerHTML = land.art;
		split.innerHTML = land.art;
		land.move(whole, 9);
		land.move(split, 7, 0);
		land.move(split, 18, 1);
		land.move(split, 9, 0);
		land.move(split, 9, 1);
		expect(seen(split)).toBe(seen(whole));
	});

	it.each<[string, RoadSeason, number]>([
		['before the start', { minutes: [100, 200], current: null, now: 1, started: false }, 1],
		['at the end', { minutes: [100, 200], current: null, now: 3, started: true }, 3],
		['with one week', { minutes: [100], current: 0, now: 1, started: true }, 1],
		['with empty weeks', { minutes: [0, 0, 0], current: 1, now: 2, started: true }, 2],
		[
			'with 60 weeks',
			{ minutes: Array<number>(60).fill(300), current: 30, now: 31, started: true },
			31
		]
	])('works %s', (_, own, at) => {
		const { innerHTML } = drawn(own, at);
		expect(innerHTML).not.toMatch(/NaN|Infinity|undefined/);
	});
});
