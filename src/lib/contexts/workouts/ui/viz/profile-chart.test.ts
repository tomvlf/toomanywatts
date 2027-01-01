// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type {
	ProfileSample,
	WorkoutProfileDto,
	Zone
} from '../../application/queries/workout-profile';
import { formatValue, nearestSample } from './profile-chart';

const sample = (t: number, value: number | null, zone: Zone | null = null): ProfileSample => ({
	t,
	target: { watts: null, percent: value, pace: null, hr: null },
	value,
	zone
});

/** Percent ride profile: 300 prescribed seconds, warmup at 50% then 100% blocks. */
const ride: WorkoutProfileDto = {
	id: 'ride',
	sport: 'ride',
	sportLabel: 'Ride',
	axis: 'percent',
	seconds: 300,
	samples: [
		...Array.from({ length: 120 }, (_, t) => sample(t, 50, 1)),
		...Array.from({ length: 180 }, (_, i) => sample(120 + i, 100, 4))
	],
	segments: [
		{
			start: 0,
			end: 120,
			phase: 'main',
			from: sample(0, 50).target,
			to: sample(0, 50).target,
			fromValue: 50,
			toValue: 50,
			zone: 1
		},
		{
			start: 120,
			end: 300,
			phase: 'main',
			from: sample(0, 100).target,
			to: sample(0, 100).target,
			fromValue: 100,
			toValue: 100,
			zone: 4
		}
	],
	bands: [
		{ zone: 1, from: 0, to: 55 },
		{ zone: 2, from: 55, to: 76 },
		{ zone: 3, from: 76, to: 91 },
		{ zone: 4, from: 91, to: 106 },
		{ zone: 5, from: 106, to: 121 },
		{ zone: 6, from: 121, to: 151 },
		{ zone: 7, from: 151, to: null }
	]
};

it('formats values per axis', () => {
	expect(formatValue(ride, 100)).toBe('100%');
	const paceRun = { ...ride, axis: 'pace' as const, sport: 'run' };
	expect(formatValue(paceRun, 270)).toBe('4:30 min/km');
	expect(formatValue({ ...paceRun, sport: 'swim' }, 600)).toBe('1:00 /100 m');
	const wattsRide = { ...ride, axis: 'watts' as const };
	expect(formatValue(wattsRide, 187.5)).toBe('188 W');
	const hrRun = { ...ride, axis: 'hr' as const };
	expect(formatValue(hrRun, 160)).toBe('160 bpm');
});

it('finds the nearest prescribed second for the hover readout', () => {
	const found = nearestSample(ride, 125);
	expect(found).toMatchObject({ t: 125, value: 100, zone: 4 });
	expect(nearestSample(ride, 0)).toMatchObject({ t: 0, value: 50, zone: 1 });
	const gap = { ...ride, samples: [sample(0, null), sample(10, 60)] };
	// Equidistant seconds read the earlier one.
	expect(nearestSample(gap, 5)).toMatchObject({ t: 0 });
	expect(nearestSample({ ...ride, samples: [] }, 5)).toBeNull();
});
