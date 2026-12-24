// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	accumulate,
	elapsed,
	NO_TOTALS,
	shiftKey,
	stepKey,
	stepTarget,
	zoneOfPercent
} from './cockpit';

describe('elapsed', () => {
	it('formats minutes and seconds below an hour', () => {
		expect(elapsed(0)).toBe('0:00');
		expect(elapsed(59)).toBe('0:59');
		expect(elapsed(61)).toBe('1:01');
		expect(elapsed(3599)).toBe('59:59');
	});
	it('adds hours from one hour on', () => {
		expect(elapsed(3600)).toBe('1:00:00');
		expect(elapsed(3723)).toBe('1:02:03');
	});
	it('never shows negative or fractional time', () => {
		expect(elapsed(-5)).toBe('0:00');
		expect(elapsed(61.9)).toBe('1:01');
	});
});

describe('stepTarget', () => {
	it('steps ERG by 5 W and never below zero', () => {
		expect(stepTarget('erg', 200, 1)).toBe(205);
		expect(stepTarget('erg', 200, -1)).toBe(195);
		expect(stepTarget('erg', 3, -1)).toBe(0);
	});
	it('keeps resistance within 0-100 %', () => {
		expect(stepTarget('resistance', 98, 1)).toBe(100);
		expect(stepTarget('resistance', 2, -1)).toBe(0);
	});
	it('steps slope, speed and incline by half units without drift', () => {
		let slope = 0;
		for (let i = 0; i < 5; i++) slope = stepTarget('slope', slope, 1) ?? NaN;
		expect(slope).toBe(2.5);
		expect(stepTarget('slope', 0, -1)).toBe(-0.5);
		expect(stepTarget('incline', -1, -1)).toBe(-1.5);
		expect(stepTarget('speed', 0.2, -1)).toBe(0);
		expect(stepTarget('speed', 10, 1)).toBe(10.5);
	});
	it('refuses to invent a starting target', () => {
		// An emptied number field binds null.
		expect(stepTarget('erg', null, 1)).toBeNull();
		expect(stepTarget('erg', NaN, 1)).toBeNull();
	});
});

describe('stepKey', () => {
	const key = (key: string, extra: Partial<Parameters<typeof stepKey>[0]> = {}) =>
		stepKey({ key, altKey: false, ctrlKey: false, metaKey: false, target: null, ...extra });

	it('maps minus, plus and equals to steps', () => {
		expect(key('-')).toBe(-1);
		expect(key('+')).toBe(1);
		expect(key('=')).toBe(1);
	});
	it('leaves other keys alone, including arrows and space', () => {
		expect(key('ArrowUp')).toBeNull();
		expect(key(' ')).toBeNull();
		expect(key('a')).toBeNull();
	});
	it('ignores modified keys so browser zoom shortcuts keep working', () => {
		expect(key('+', { ctrlKey: true })).toBeNull();
		expect(key('-', { metaKey: true })).toBeNull();
		expect(key('=', { altKey: true })).toBeNull();
	});
	it('never steps while the rider types in a field', () => {
		expect(key('-', { target: { tagName: 'INPUT' } })).toBeNull();
		expect(key('+', { target: { tagName: 'SELECT' } })).toBeNull();
		expect(key('+', { target: { tagName: 'TEXTAREA' } })).toBeNull();
		expect(key('+', { target: { tagName: 'BUTTON' } })).toBe(1);
	});
});

describe('shiftKey', () => {
	const key = (key: string, extra: Partial<Parameters<typeof shiftKey>[0]> = {}) =>
		shiftKey({ key, altKey: false, ctrlKey: false, metaKey: false, target: null, ...extra });

	it('shifts up on ArrowUp and down on ArrowDown, leaving − and + to difficulty', () => {
		expect(key('ArrowUp')).toBe(1);
		expect(key('ArrowDown')).toBe(-1);
		expect(key('+')).toBeNull();
		expect(key('-')).toBeNull();
	});
	it('never shifts with a modifier or while the rider is in a field', () => {
		expect(key('ArrowUp', { altKey: true })).toBeNull();
		expect(key('ArrowDown', { target: { tagName: 'SELECT' } })).toBeNull();
		expect(key('ArrowUp', { target: { tagName: 'INPUT' } })).toBeNull();
	});
});

describe('ride totals', () => {
	it('adds energy and distance from measured values over ride seconds only', () => {
		let totals = accumulate(NO_TOTALS, { seconds: 1, paused: false, power: 200, speedMps: 10 });
		totals = accumulate(totals, { seconds: 2, paused: false, power: 300, speedMps: null });
		totals = accumulate(totals, { seconds: 3, paused: true, power: 900, speedMps: 50 });
		totals = accumulate(totals, { seconds: 60, paused: false, power: 900, speedMps: 50 });
		expect(totals).toEqual({ seconds: 60, energyJ: 500, distanceM: 10 });
	});
	it('keeps energy unknown without a power reading', () => {
		const totals = accumulate(NO_TOTALS, { seconds: 1, paused: false, power: null });
		expect(totals.energyJ).toBeNull();
	});
});

describe('zoneOfPercent', () => {
	it('names the zone of an intensity in % of threshold', () => {
		expect([
			zoneOfPercent(55),
			zoneOfPercent(120),
			zoneOfPercent(151),
			zoneOfPercent(null)
		]).toEqual([2, 5, 7, null]);
	});
});
