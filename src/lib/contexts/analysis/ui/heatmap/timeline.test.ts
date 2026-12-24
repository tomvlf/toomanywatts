// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	barsOf,
	kilometres,
	monthName,
	monthOf,
	playDelay,
	runsAt,
	timelineOf,
	wordsAt,
	yearsOf
} from './timeline';

const month = (year: number, m: number) => year * 12 + m - 1;
const overview = (first: number | null, gain: number[], undatedKm = 0) => ({
	firstMonth: first,
	months: gain.length,
	gainKm: Float32Array.from(gain),
	undated: { activities: undatedKm ? 1 : 0, km: undatedKm }
});

describe('timelineOf', () => {
	it('runs from the first activity to this month, also when nothing happened lately', () => {
		const line = timelineOf(overview(month(2024, 11), [10, 0, 5]), month(2025, 3))!;
		expect(line).toEqual({
			first: month(2024, 11),
			gain: [10, 0, 5, 0, 0],
			total: [10, 10, 15, 15, 15]
		});
	});

	it('shows a new rider the whole year so far', () => {
		const line = timelineOf(overview(month(2026, 5), [8]), month(2026, 6))!;
		expect(line.first).toBe(month(2026, 1));
		expect(line.gain).toEqual([0, 0, 0, 0, 8, 0]);
	});

	it('counts road without a date in the last total only', () => {
		const line = timelineOf(overview(month(2026, 1), [4, 2], 3), month(2026, 2))!;
		expect(line.gain).toEqual([4, 2]);
		expect(line.total).toEqual([4, 9]);
	});

	it('has none without a single date', () => {
		expect(timelineOf(overview(null, [], 3), month(2026, 2))).toBeNull();
	});
});

it('picks the runs of a month: known before, new in it, and undated ones at the end', () => {
	const map = { firstMonth: month(2026, 2), ends: Uint32Array.of(3, 3, 7), runs: 9 };
	const line = timelineOf(overview(map.firstMonth, [1, 0, 2]), month(2026, 5));
	expect([0, 1, 2, 3, 4].map((i) => runsAt(map, line, i))).toEqual([
		{ known: 0, shown: 0 },
		{ known: 0, shown: 3 },
		{ known: 3, shown: 3 },
		{ known: 3, shown: 7 },
		{ known: 7, shown: 9 }
	]);
	expect(runsAt({ firstMonth: null, ends: Uint32Array.of(), runs: 4 }, null, 0)).toEqual({
		known: 4,
		shown: 4
	});
});

it('draws a bar per month, and per quarter once there are more than sixty', () => {
	const few = barsOf({ first: month(2025, 2), gain: [5, 0, 10], total: [] });
	expect(few).toEqual([
		{ at: 0, months: 1, height: 0.5 },
		{ at: 1, months: 1, height: 0 },
		{ at: 2, months: 1, height: 1 }
	]);
	const many = barsOf({ first: month(2018, 2), gain: Array(72).fill(1), total: [] });
	expect(many[0]).toEqual({ at: 0, months: 2, height: 2 / 3 });
	expect(many[1]).toEqual({ at: 2, months: 3, height: 1 });
	expect(many.reduce((sum, bar) => sum + bar.months, 0)).toBe(72);
	expect(barsOf({ first: 0, gain: [0, 0], total: [] }).map((bar) => bar.height)).toEqual([0, 0]);
});

it('writes the years at their January and drops the older one where they would touch', () => {
	const line = (first: number, months: number) => ({
		first,
		gain: Array(months).fill(0),
		total: []
	});
	expect(yearsOf(line(month(2024, 1), 36), 360)).toEqual([
		{ year: 2024, left: 0 },
		{ year: 2025, left: 120 },
		{ year: 2026, left: 240 }
	]);
	// November 2024: two months in, 2025 leaves no room for 2024.
	expect(yearsOf(line(month(2024, 11), 26), 260).map((mark) => mark.year)).toEqual([2025, 2026]);
	// The last January stays inside the rail.
	expect(yearsOf(line(month(2026, 1), 13), 260)).toEqual([
		{ year: 2026, left: 0 },
		{ year: 2027, left: 220 }
	]);
	expect(yearsOf(line(month(2000, 1), 324), 270).length).toBeLessThanOrEqual(6);
});

it('plays calmly, and never longer than ten seconds', () => {
	expect(playDelay(12)).toBe(260);
	expect(playDelay(100)).toBe(100);
	expect(playDelay(400)).toBe(80);
});

it('puts a month in words, and does not call GPS noise new', () => {
	const line = { first: month(2025, 3), gain: [40.2, 0.3], total: [1812.4, 1812.7] };
	const name = new Date(2025, 2, 1).toLocaleDateString(undefined, {
		month: 'long',
		year: 'numeric'
	});
	expect(wordsAt(line, 0)).toEqual({
		name,
		roads: `${(1812).toLocaleString()} km of roads`,
		isNew: true,
		news: '40 km new',
		spoken: `${name}, ${(1812).toLocaleString()} km of roads, 40 km new`
	});
	expect(wordsAt(line, 1)).toMatchObject({ isNew: false, news: 'Nothing new' });
	expect(kilometres(4.44)).toBe((4.4).toLocaleString());
	expect(monthName(monthOf(new Date(2025, 2, 31)))).toBe(name);
});
