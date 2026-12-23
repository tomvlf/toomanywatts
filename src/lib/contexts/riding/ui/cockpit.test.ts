// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { elapsed, shiftKey, stepKey, stepSize, stepTarget } from './cockpit';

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
	it('adds energy and distance from measured values over ride seconds only', async () => {
		const { accumulate, NO_TOTALS, kilojoules, kilometres } = await import('./cockpit');
		let totals = accumulate(NO_TOTALS, { seconds: 1, paused: false, power: 200, speedMps: 10 });
		totals = accumulate(totals, { seconds: 2, paused: false, power: 300, speedMps: null });
		totals = accumulate(totals, { seconds: 3, paused: true, power: 900, speedMps: 50 });
		totals = accumulate(totals, { seconds: 60, paused: false, power: 900, speedMps: 50 });
		expect(totals).toEqual({ seconds: 60, energyJ: 500, distanceM: 10 });
		expect([kilojoules(totals.energyJ), kilometres(totals.distanceM)]).toEqual(['1 kJ', '0.01 km']);
	});
	it('keeps energy unknown without a power reading', async () => {
		const { accumulate, NO_TOTALS, kilojoules } = await import('./cockpit');
		const totals = accumulate(NO_TOTALS, { seconds: 1, paused: false, power: null });
		expect(totals.energyJ).toBeNull();
		expect(kilojoules(totals.energyJ)).toBe('--');
	});
});

describe('gap and zone', () => {
	it('places power under, on or over a watt target on a ±30 W window', async () => {
		const { powerGap } = await import('./cockpit');
		expect(powerGap(200, 200)).toEqual({ state: 'on', position: 0, label: '0 W' });
		expect(powerGap(209, 200)?.state).toBe('on');
		expect(powerGap(185, 200)).toEqual({ state: 'under', position: -0.5, label: '-15 W' });
		expect(powerGap(260, 200)).toEqual({ state: 'over', position: 1, label: '+60 W' });
		expect(powerGap(null, 200)).toBeNull();
		expect(powerGap(200, null)).toBeNull();
	});
	it('compares running speed with a target pace in percent', async () => {
		const { paceGap } = await import('./cockpit');
		// 300 s/km is 3.333 m/s; 3.5 m/s is 5% faster.
		expect(paceGap(3.5, 300)).toEqual({ state: 'over', position: 0.5, label: '+5%' });
		expect(paceGap(null, 300)).toBeNull();
	});
	it('names the zone of live power against FTP', async () => {
		const { powerZoneLabel, zoneOfPercent } = await import('./cockpit');
		expect(powerZoneLabel(200, 250)).toBe('Z3 Tempo');
		expect(powerZoneLabel(100, 250)).toBe('Z1 Recovery');
		expect(powerZoneLabel(350, 250)).toBe('Z6 Anaerobic');
		expect(powerZoneLabel(400, 250)).toBe('Z7 Neuromuscular');
		expect(powerZoneLabel(200, null)).toBeNull();
		expect([
			zoneOfPercent(55),
			zoneOfPercent(120),
			zoneOfPercent(151),
			zoneOfPercent(null)
		]).toEqual([2, 5, 7, null]);
	});
	it('places live power on seven equal zone segments, capped at 200% FTP', async () => {
		const { powerZone, zoneBarPosition } = await import('./cockpit');
		expect(powerZone(200, 250)).toBe(3);
		expect(powerZone(200, null)).toBeNull();
		expect(zoneBarPosition(0, 200)).toBe(0);
		// 55% FTP is the floor of Z2, the start of the second segment.
		expect(zoneBarPosition(110, 200)).toBeCloseTo(1 / 7);
		// Halfway through Z3 (76-91%): 83.5% FTP.
		expect(zoneBarPosition(167, 200)).toBeCloseTo(2.5 / 7);
		expect(zoneBarPosition(600, 200)).toBe(1);
		expect(zoneBarPosition(null, 200)).toBeNull();
		expect(zoneBarPosition(200, null)).toBeNull();
		expect(zoneBarPosition(-5, 200)).toBeNull();
	});
});

describe('labels', () => {
	it('shows speed in km/h, or -- when nothing was measured', async () => {
		const { speedLabel } = await import('./cockpit');
		expect(speedLabel(10)).toBe('36.0 km/h');
		expect(speedLabel(null)).toBe('--');
		expect(speedLabel(undefined)).toBe('--');
	});
});
