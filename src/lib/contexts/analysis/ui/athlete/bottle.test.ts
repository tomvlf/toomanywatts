// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { PmcPoint } from '../../application/queries/progress';
import {
	BOTTLE_BODY,
	bottleFill,
	bottleParts,
	bottleSize,
	fittestEnd,
	forestScene,
	formShare,
	formStatus,
	monthEnds,
	shelfIndex,
	showNumber,
	trackScene,
	whenLabel
} from './bottle';

const DAY = 86_400_000;
const day = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY);
const point = (iso: string, ctl: number | null, tsb: number | null): PmcPoint => ({
	day: day(iso),
	load: 0,
	ctl,
	atl: ctl === null || tsb === null ? null : ctl - tsb,
	tsb
});
/** Consecutive days from `from` to `to`, both inclusive, with constant values. */
function series(from: string, to: string, ctl = 50, tsb = 10): PmcPoint[] {
	const days: PmcPoint[] = [];
	for (let d = day(from); d <= day(to); d++) {
		days.push({ day: d, load: 0, ctl, atl: ctl - tsb, tsb });
	}
	return days;
}
const iso = (d: PmcPoint) => new Date(d.day * DAY).toISOString().slice(0, 10);
const monthName = (d: number) =>
	new Date(d * DAY).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

describe('monthEnds', () => {
	it('picks the last day of each month plus today, oldest first', () => {
		const today = day('2026-03-10');
		const ends = monthEnds(series('2026-01-15', '2026-03-10'), today);
		expect(ends.map(iso)).toEqual(['2026-01-31', '2026-02-28', '2026-03-10']);
	});

	it('keeps at most twelve, dropping the oldest, with today last', () => {
		const today = day('2027-06-15');
		const ends = monthEnds(series('2025-01-01', '2027-06-15'), today);
		expect(ends).toHaveLength(12);
		expect(iso(ends[0]!)).toBe('2026-07-31');
		expect(iso(ends.at(-1)!)).toBe('2027-06-15');
	});

	it('counts a month end that is today once', () => {
		const today = day('2026-01-31');
		const ends = monthEnds(series('2026-01-01', '2026-01-31'), today);
		expect(ends.map(iso)).toEqual(['2026-01-31']);
	});

	it('leaves out days after today, from an activity with a wrong date', () => {
		const ends = monthEnds(series('2026-01-15', '2028-05-10'), day('2026-02-10'));
		expect(ends.map(iso)).toEqual(['2026-01-31', '2026-02-10']);
	});

	it('is empty without days', () => {
		expect(monthEnds([], day('2026-01-01'))).toEqual([]);
	});
});

describe('shelfIndex', () => {
	it('picks the bottle under the pointer over its whole width', () => {
		expect(shelfIndex(0, 1200, 12)).toBe(0);
		expect(shelfIndex(99, 1200, 12)).toBe(0);
		expect(shelfIndex(101, 1200, 12)).toBe(1);
		expect(shelfIndex(1101, 1200, 12)).toBe(11);
	});

	it('stays on the shelf beyond its ends and without a measured width', () => {
		expect(shelfIndex(-40, 1200, 12)).toBe(0);
		expect(shelfIndex(1300, 1200, 12)).toBe(11);
		expect(shelfIndex(10, 0, 12)).toBe(0);
	});
});

describe('formShare and formStatus', () => {
	it('reads form as a share of fitness', () => {
		expect(formShare(point('2026-01-01', 50, -10))).toBe(-20);
	});

	it('is null without a point, without values, or with no fitness', () => {
		expect(formShare(null)).toBeNull();
		expect(formShare(point('2026-01-01', null, null))).toBeNull();
		expect(formShare(point('2026-01-01', 0, 5))).toBeNull();
	});

	it('names the bands at their boundaries', () => {
		const at = (share: number) => formStatus(point('2026-01-01', 100, share)).word;
		expect(at(-30.0001)).toBe('Very tired');
		expect(at(-30)).toBe('Training well');
		expect(at(-10)).toBe('In balance');
		expect(at(5)).toBe('Fresh');
		expect(at(20)).toBe('Very fresh');
		expect(at(0)).toBe('In balance');
	});

	it('gives no verdict on too little fitness, such as a first ride', () => {
		expect(formStatus(point('2026-01-01', 1.4, -7)).word).toBe('Little load');
		expect(formStatus(point('2026-01-01', 5, -2)).word).toBe('Very tired');
	});

	it('has an honest empty state without a day or an estimate', () => {
		expect(formStatus(null)).toEqual({
			word: 'No load yet',
			line: 'Record or import an activity to start'
		});
		expect(formStatus(point('2026-01-01', null, null)).word).toBe('--');
	});
});

describe('bottle size and fill', () => {
	it('scales height by fitness against the fittest end', () => {
		const ends = [point('2026-01-31', 40, 0), point('2026-02-28', 80, 0)];
		expect(fittestEnd(ends)).toBe(80);
		expect(bottleSize(ends[0]!, 80)).toBe(0.5);
		expect(bottleSize(ends[1]!, 80)).toBe(1);
	});

	it('keeps a neutral height without an estimate', () => {
		expect(bottleSize(null, 80)).toBe(0.62);
		expect(bottleSize(point('2026-01-01', null, null), 80)).toBe(0.62);
		expect(bottleSize(point('2026-01-01', 50, 0), 0)).toBe(0.62);
	});

	it('fills from 5% when worn out to 96% when rested', () => {
		expect(bottleFill(point('2026-01-01', 100, -100))).toBe(0.05);
		expect(bottleFill(point('2026-01-01', 100, 100))).toBe(0.96);
		expect(bottleFill(point('2026-01-01', 100, 0))).toBeCloseTo(0.5);
		expect(bottleFill(null)).toBe(0);
		expect(bottleFill(point('2026-01-01', null, null))).toBe(0);
	});
});

describe('whenLabel and showNumber', () => {
	it('names today, a month end, or the page without data', () => {
		const today = day('2026-03-10');
		expect(whenLabel(point('2026-03-10', 50, 0), today, monthName)).toBe('Today');
		expect(whenLabel(point('2026-02-28', 50, 0), today, monthName)).toBe('End of February');
		expect(whenLabel(null, today, monthName)).toBe('Athlete');
	});

	it('shows -- for missing values and a true minus sign', () => {
		expect(showNumber(null)).toBe('--');
		expect(showNumber(undefined)).toBe('--');
		expect(showNumber(NaN)).toBe('--');
		expect(showNumber(46.5)).toBe('47');
		expect(showNumber(-11.3)).toBe('−11');
	});
});

describe('bottleParts', () => {
	it('draws the glass, the drink up to the fill line, and the cap', () => {
		const parts = bottleParts(0.5, false);
		expect(parts[0]).toMatchObject({ role: 'glass', d: BOTTLE_BODY, clipped: false });
		const drink = parts.find((p) => p.role === 'drink')!;
		expect(drink.clipped).toBe(true);
		// Half full: the surface sits at 230 - 0.5 * 178 = 141.
		expect(drink.d).toContain('M10 141');
		expect(parts.at(-1)).toMatchObject({ role: 'drink', clipped: false });
		expect(parts.at(-2)).toMatchObject({ role: 'cap-soft' });
		expect(parts.at(-3)).toMatchObject({ role: 'cap' });
	});

	it('empties and fills at the extremes', () => {
		expect(bottleParts(0, false).find((p) => p.role === 'drink')!.d).toContain('M10 230');
		expect(bottleParts(1, false).find((p) => p.role === 'drink')!.d).toContain('M10 52');
	});

	it('adds the surface tilt and three measure ticks only when waving', () => {
		const still = bottleParts(0.5, false);
		const wave = bottleParts(0.5, true);
		expect(still.filter((p) => p.role === 'tick')).toHaveLength(0);
		expect(wave.filter((p) => p.role === 'tick')).toHaveLength(3);
		expect(wave.find((p) => p.role === 'drink')!.d).toContain('M10 146');
	});
});

describe('scenes', () => {
	it('paints the forest in order: hill, far pines, ground, road, markings, near pines', () => {
		const parts = forestScene(360, 300);
		expect(parts[0]!.role).toBe('hill');
		expect(parts[1]!.role).toBe('trunk');
		expect(parts[2]!.role).toBe('far');
		const roles = parts.map((p) => p.role);
		expect(roles.indexOf('ground')).toBeGreaterThan(roles.lastIndexOf('far'));
		expect(roles.indexOf('road')).toBeGreaterThan(roles.indexOf('ground'));
		expect(roles.indexOf('marking')).toBeGreaterThan(roles.indexOf('road'));
		expect(roles.indexOf('near')).toBeGreaterThan(roles.indexOf('marking'));
		// Seventeen far pines and five near ones, each with a trunk.
		expect(roles.filter((r) => r === 'far')).toHaveLength(17);
		expect(roles.filter((r) => r === 'near')).toHaveLength(5);
		expect(roles.filter((r) => r === 'trunk')).toHaveLength(22);
		for (const part of parts) expect(part.d).toMatch(/^M/);
	});

	it('widens the road towards the viewer', () => {
		const road = forestScene(360, 300).find((p) => p.role === 'road')!;
		const xs = [...road.d.matchAll(/([\d.]+) ([\d.]+)/g)].map((m) => Number(m[1]));
		const span = (list: number[]) => Math.max(...list) - Math.min(...list);
		expect(span(xs.slice(-10))).toBeGreaterThan(span(xs.slice(0, 10)));
	});

	it('paints the track in order: sky, ground, track, lanes', () => {
		const parts = trackScene(360, 300);
		expect(parts.map((p) => p.role)).toEqual(['sky', 'ground', 'track', 'lane']);
		for (const part of parts) expect(part.d).toMatch(/^M/);
	});

	it('is deterministic for the same box', () => {
		expect(forestScene(360, 300)).toEqual(forestScene(360, 300));
		expect(trackScene(360, 300)).toEqual(trackScene(360, 300));
	});
});
