// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type {
	ProfileSample,
	WorkoutProfileDto,
	Zone
} from '../../application/queries/workout-profile';
import { cursorHover } from './chart-config';

const sample = (t: number, value: number | null, zone: Zone | null = null): ProfileSample => ({
	t,
	target: { watts: null, percent: value, pace: null, hr: null },
	value,
	zone
});

/** Percent ride profile: a 50 % warmup block then a 100 % main block, both zoned. */
const profile = (samples: ProfileSample[]): WorkoutProfileDto => ({
	id: 'ride',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 120,
	samples,
	segments: [
		{
			start: 0,
			end: 120,
			phase: 'main',
			from: sample(0, 50).target,
			to: sample(0, 50).target,
			fromValue: 50,
			toValue: 100,
			zone: 4
		}
	],
	bands: [
		{ zone: 1, from: 0, to: 55 },
		{ zone: 4, from: 91, to: 106 }
	]
});

const ride = profile([
	...Array.from({ length: 60 }, (_, t) => sample(t, 50, 1)),
	...Array.from({ length: 60 }, (_, i) => sample(60 + i, 100, 4))
]);

describe('cursorHover', () => {
	it('is empty without a cursor time', () => {
		expect(cursorHover(ride, null)).toBe('');
		expect(cursorHover(ride, undefined)).toBe('');
	});

	it('is empty when the profile has no samples', () => {
		expect(cursorHover(profile([]), 30)).toBe('');
	});

	it('reads elapsed time, prescribed target and zone at the cursor', () => {
		expect(cursorHover(ride, 30)).toBe('0:30 · 50% · Z1');
		expect(cursorHover(ride, 90)).toBe('1:30 · 100% · Z4');
	});

	it('picks the nearest sample to the cursor', () => {
		expect(cursorHover(ride, 59)).toBe('0:59 · 50% · Z1');
		expect(cursorHover(ride, 61)).toBe('1:01 · 100% · Z4');
	});

	it('omits the zone when the sample is unzoned', () => {
		const unzoned = profile([sample(0, 50)]);
		expect(cursorHover(unzoned, 0)).toBe('0:00 · 50%');
	});

	it('reads `--` for an unprescribed second instead of inventing a value', () => {
		const coasting = profile([sample(0, null)]);
		expect(cursorHover(coasting, 0)).toBe('0:00 · --');
	});
});
