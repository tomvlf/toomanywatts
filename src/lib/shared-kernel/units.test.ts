// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { formatClock, formatMetres, formatSpan, reading } from './units';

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
