// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { DayTotals } from '../../application/queries/activity-calendar';
import {
	HEAT_COLORS,
	METRICS,
	cellValue,
	describeTotals,
	formatLoad,
	formatMinutes,
	heatInk,
	legend,
	longDate
} from './heat';

const totals = (extra: Partial<Omit<DayTotals, 'day'>> = {}): Omit<DayTotals, 'day'> => ({
	activities: 2,
	minutes: 95,
	minutesMissing: 0,
	tss: 82.4,
	tssMissing: 0,
	...extra
});

describe('formatMinutes', () => {
	it('reads `--` when nothing was measured (AGENTS.md rule 4)', () => {
		expect(formatMinutes(null)).toBe('--');
		expect(formatMinutes(undefined)).toBe('--');
		expect(formatMinutes(NaN)).toBe('--');
		expect(formatMinutes(Infinity)).toBe('--');
	});

	it('formats hours and minutes, rounded to whole minutes', () => {
		expect(formatMinutes(95)).toBe('1:35');
		expect(formatMinutes(5)).toBe('0:05');
		expect(formatMinutes(0)).toBe('0:00');
		expect(formatMinutes(94.6)).toBe('1:35');
	});
});

describe('formatLoad', () => {
	it('reads `--` when no load was computed', () => {
		expect(formatLoad(null)).toBe('--');
		expect(formatLoad(undefined)).toBe('--');
		expect(formatLoad(NaN)).toBe('--');
	});

	it('rounds to whole points', () => {
		expect(formatLoad(82.4)).toBe('82');
		expect(formatLoad(82.5)).toBe('83');
	});
});

describe('heatInk', () => {
	it('picks the readable ink per level', () => {
		expect(heatInk(0)).toBe('var(--color-heat-ink-low)');
		expect(heatInk('unknown')).toBe('var(--color-heat-ink-low)');
		expect(heatInk(1)).toBe('var(--color-heat-ink-mid)');
		expect(heatInk(2)).toBe('var(--color-heat-ink-high)');
		expect(heatInk(4)).toBe('var(--color-heat-ink-high)');
	});
});

describe('HEAT_COLORS and METRICS', () => {
	it('names a token for every filled level and a label per metric', () => {
		expect(Object.keys(HEAT_COLORS).map(Number).sort()).toEqual([0, 1, 2, 3, 4]);
		expect(METRICS.load).toEqual({ label: 'Load', unit: 'TSS' });
		expect(METRICS.time).toEqual({ label: 'Time', unit: 'min' });
		expect(METRICS.count).toEqual({ label: 'Activities', unit: '' });
	});
});

describe('cellValue', () => {
	it('is empty for a day without activity', () => {
		expect(cellValue(undefined, 'load')).toBe('');
		expect(cellValue(totals({ activities: 0 }), 'time')).toBe('');
	});

	it('formats the requested metric', () => {
		expect(cellValue(totals(), 'count')).toBe('2');
		expect(cellValue(totals(), 'load')).toBe('82');
		expect(cellValue(totals(), 'time')).toBe('1:35');
	});

	it('reads `--` for an unmeasured metric of an active day', () => {
		expect(cellValue(totals({ tss: null }), 'load')).toBe('--');
		expect(cellValue(totals({ minutes: null }), 'time')).toBe('--');
	});
});

describe('describeTotals', () => {
	it('says so when the day has no activities', () => {
		expect(describeTotals(undefined)).toBe('No activities');
		expect(describeTotals(totals({ activities: 0 }))).toBe('No activities');
	});

	it('names partial sums honestly', () => {
		expect(describeTotals(totals())).toBe(
			'2 activities, time 1:35, load 82'
		);
		expect(describeTotals(totals({ activities: 1 }))).toBe('1 activity, time 1:35, load 82');
		expect(describeTotals(totals({ minutesMissing: 1 })).includes('(1 without time)')).toBe(true);
		expect(describeTotals(totals({ tssMissing: 2 })).includes('(2 without load)')).toBe(true);
	});

	it('does not claim a missing note when the sum itself is unknown', () => {
		const text = describeTotals(totals({ minutes: null, minutesMissing: 2 }));
		expect(text).toBe('2 activities, time --, load 82');
	});
});

describe('legend', () => {
	it('labels the fixed bounds of the count metric', () => {
		expect(legend('count').map((entry) => entry.label)).toEqual([
			'None',
			'1',
			'2',
			'3',
			'4 or more',
			'Not measured'
		]);
	});

	it('formats time bounds as clock times without a unit suffix', () => {
		expect(legend('time').map((entry) => entry.label)).toEqual([
			'None',
			'Under 0:30',
			'0:30-1:00',
			'1:00-1:30',
			'1:30 or more',
			'Not measured'
		]);
	});

	it('suffixes load bounds with the unit', () => {
		expect(legend('load').map((entry) => entry.label)).toEqual([
			'None',
			'Under 50 TSS',
			'50-100 TSS',
			'100-150 TSS',
			'150 TSS or more',
			'Not measured'
		]);
	});

	it('ends every legend with the unmeasured level', () => {
		for (const metric of ['load', 'time', 'count'] as const) {
			const entries = legend(metric);
			expect(entries.at(-1)).toEqual({ level: 'unknown', label: 'Not measured' });
			expect(entries[0]).toEqual({ level: 0, label: 'None' });
		}
	});
});

describe('longDate', () => {
	it('reads the day at local noon so the zone cannot shift it', () => {
		const expected = new Date('2026-03-05T12:00:00').toLocaleDateString(undefined, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		});
		expect(longDate('2026-03-05')).toBe(expected);
	});

	it('honours option overrides', () => {
		const expected = new Date('2026-03-05T12:00:00').toLocaleDateString(undefined, {
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			year: '2-digit'
		});
		expect(longDate('2026-03-05', { year: '2-digit' })).toBe(expected);
	});
});
