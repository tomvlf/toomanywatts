// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import { formatClock, formatMetres, formatPace, formatSpan, paceAtPercent, reading } from './units';

it('formats elapsed time as m:ss or h:mm:ss and keeps missing time as --', () => {
	expect(formatClock(0)).toBe('0:00');
	expect(formatClock(59.6)).toBe('1:00');
	expect(formatClock(3612)).toBe('1:00:12');
	expect(formatClock(37334)).toBe('10:22:14');
	expect(formatClock(null)).toBe('--');
	expect(formatClock(undefined)).toBe('--');
	expect(formatClock(Number.NaN)).toBe('--');
	expect(formatClock(-1)).toBe('--');
});

it('labels effort durations in seconds, minutes and hours', () => {
	expect(formatSpan(5)).toBe('5 s');
	expect(formatSpan(60)).toBe('1 min');
	expect(formatSpan(90)).toBe('1 min 30 s');
	expect(formatSpan(1200)).toBe('20 min');
	expect(formatSpan(3600)).toBe('1 h');
	expect(formatSpan(4500)).toBe('1 h 15 min');
});

it('labels distances in metres or kilometres', () => {
	expect(formatMetres(400)).toBe('400 m');
	expect(formatMetres(1000)).toBe('1 km');
	expect(formatMetres(1609)).toBe('1.6 km');
	expect(formatMetres(21097)).toBe('21.1 km');
	expect(formatMetres(42195)).toBe('42.2 km');
});

it('keeps a measured zero distinct from a missing reading', () => {
	expect(reading(0, 'W')).toBe('0 W');
	expect(reading(null, 'W')).toBe('--');
});

describe('other locales', () => {
	afterEach(() => setLocale('en'));

	it('writes Dutch durations with its own hour word and French decimals with a comma', () => {
		setLocale('nl');
		expect(formatSpan(90)).toBe('1 min 30 s');
		expect(formatSpan(3600 + 15 * 60)).toBe('1 u 15 min');
		expect(formatSpan(3600)).toBe('1 u');
		expect(formatMetres(1609)).toBe('1,6 km');
		setLocale('fr');
		expect(formatSpan(3600 + 15 * 60)).toBe('1 h 15 min');
		expect(formatMetres(1609)).toBe('1,6 km');
		expect(formatPace(270)).toBe('4:30 min/km');
	});

	it('keeps English unchanged after switching back', () => {
		setLocale('nl');
		setLocale('en');
		expect(formatSpan(3600 + 15 * 60)).toBe('1 h 15 min');
		expect(formatMetres(1609)).toBe('1.6 km');
	});
});

it('makes a harder share of the threshold a faster pace', () => {
	// 2:00 per 100 m at threshold is 1:40 at 120% and 2:30 at 80%.
	expect(formatPace(paceAtPercent(1200, 120), 100)).toContain('1:40');
	expect(formatPace(paceAtPercent(1200, 80), 100)).toContain('2:30');
});
