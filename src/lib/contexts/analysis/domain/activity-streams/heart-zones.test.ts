// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { heartRateZones } from '../zones';
import { heartZoneSeconds } from './heart-zones';

const sample = (at: number, hr: number | null) => ({
	at,
	hr,
	power: null,
	cadence: null,
	speedMps: null,
	grade: null
});

it('counts each second once in the zone of its rounded heart rate', () => {
	const zones = heartRateZones('run', 170)!;
	const top = zones[0].high!;
	const samples = [
		sample(0, top),
		// Rounds up into the next zone, as the shown whole beats do.
		sample(1000, top + 0.6),
		sample(1500, 200),
		sample(2000, null),
		sample(3000, 200)
	];
	expect(heartZoneSeconds(samples, zones)).toEqual([1, 1, 0, 0, 0, 0, 1]);
});

it('is null without a heart rate reading, never seven zeros', () => {
	expect(heartZoneSeconds([sample(0, null)], [{ low: null, high: null }])).toBeNull();
});
