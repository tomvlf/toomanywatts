// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { heartRateZones, paceZones, powerZones, zoneTables } from './zones';

const bounds = (zones: ReturnType<typeof paceZones>) =>
	zones?.map((zone) => [zone.id, zone.low, zone.high]);

describe('heart rate zones', () => {
	it('follow Friel’s cycling table from a 170 bpm threshold, without gaps', () => {
		expect(bounds(heartRateZones('ride', 170))).toEqual([
			['1', null, 137],
			['2', 138, 152],
			['3', 153, 159],
			['4', 160, 169],
			['5a', 170, 174],
			['5b', 175, 179],
			['5c', 180, null]
		]);
	});

	it('follow Friel’s running table, which starts zone 2 higher', () => {
		const zones = heartRateZones('run', 180)!;
		expect(zones[0]).toEqual({ id: '1', name: 'Recovery', low: null, high: 152 });
		expect(zones[1]).toMatchObject({ low: 153, high: 161 });
		expect(zones[4]).toMatchObject({ id: '5a', name: 'Super-threshold', low: 180 });
	});

	it('give no zones for a missing or impossible threshold', () => {
		expect(heartRateZones('ride', 0)).toBeNull();
		expect(heartRateZones('run', Number.NaN)).toBeNull();
	});
});

describe('pace zones', () => {
	it('follow Friel’s run pace table from a 4:30 min/km threshold, slowest first', () => {
		expect(bounds(paceZones('run', 270))).toEqual([
			['1', null, 348],
			['2', 348, 308],
			['3', 308, 286],
			['4', 286, 270],
			['5a', 270, 262],
			['5b', 262, 243],
			['5c', 243, null]
		]);
	});

	it('give no zones for a missing or impossible threshold pace', () => {
		expect(paceZones('run', -1)).toBeNull();
		expect(paceZones('run', Number.POSITIVE_INFINITY)).toBeNull();
	});
});

describe('power zones', () => {
	it('follow Coggan’s levels from a 250 W FTP, in whole watts without gaps', () => {
		expect(bounds(powerZones('ride', 250))).toEqual([
			['1', null, 137],
			['2', 138, 189],
			['3', 190, 227],
			['4', 228, 264],
			['5', 265, 302],
			['6', 303, 377],
			['7', 378, null]
		]);
		expect(powerZones('ride', 250)?.[3].name).toBe('Lactate threshold');
	});

	it('give no zones for a missing or impossible FTP', () => {
		expect(powerZones('ride', 0)).toBeNull();
		expect(powerZones('ride', Number.NaN)).toBeNull();
	});
});

describe('zone tables', () => {
	it('exist only for the sports they were written for', () => {
		expect(zoneTables('ride')).toEqual({ heartRate: true, pace: false, power: true });
		expect(zoneTables('run')).toEqual({ heartRate: true, pace: true, power: false });
	});

	it('give a sport registered later no zones instead of another sport’s table', () => {
		expect(zoneTables('row')).toEqual({ heartRate: false, pace: false, power: false });
		expect(heartRateZones('row', 170)).toBeNull();
		expect(paceZones('row', 120)).toBeNull();
		expect(powerZones('row', 250)).toBeNull();
		// Built-in names on the object prototype are not tables.
		expect(heartRateZones('constructor', 170)).toBeNull();
	});
});
