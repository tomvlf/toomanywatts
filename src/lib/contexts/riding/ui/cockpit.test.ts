// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { elapsed, stepKey, stepSize, stepTarget } from './cockpit';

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
		expect(stepTarget('erg', undefined, 1)).toBeNull();
		expect(stepTarget('erg', NaN, 1)).toBeNull();
	});
	it('exposes the step size for the visible label', () => {
		expect(stepSize('erg')).toBe(5);
		expect(stepSize('slope')).toBe(0.5);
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
