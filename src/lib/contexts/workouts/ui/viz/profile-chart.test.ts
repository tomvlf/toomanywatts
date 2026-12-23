// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type {
	ProfileSample,
	WorkoutProfileDto,
	Zone
} from '../../application/queries/workout-profile';
import {
	axisRange,
	axisUnit,
	bandEdges,
	formatClock,
	formatTick,
	formatValue,
	hoverText,
	nearestSample,
	targetSeries
} from './profile-chart';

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

const longProfile = (seconds: number, value: number | null): WorkoutProfileDto => ({
	...ride,
	seconds,
	samples: Array.from({ length: seconds }, (_, t) => sample(t, value, value === null ? null : 4))
});

it('holds the last target to the full duration so the final block visibly ends', () => {
	const series = targetSeries(ride);
	expect(series.capped).toBe(false);
	expect(series.t.at(-1)).toBe(300);
	expect(series.value.at(-1)).toBe(100);
	expect(series.t).toHaveLength(301);
});

it('downsamples long workouts with LTTB and always reaches the end', () => {
	const series = targetSeries(longProfile(5000, 80), 500);
	expect(series.capped).toBe(true);
	expect(series.t.length).toBeLessThanOrEqual(501);
	expect(series.t.at(-1)).toBe(5000);
	// The cap never invents values: every point is an original sampled second.
	for (const t of series.t) expect(t % 1).toBe(0);
});

it('falls back to a uniform stride when there is no shape to preserve', () => {
	const series = targetSeries(longProfile(4000, null), 500);
	expect(series.capped).toBe(true);
	expect(series.t.length).toBeLessThanOrEqual(501);
	expect(series.t.at(-1)).toBe(4000);
	expect(series.value.every((value) => value === null)).toBe(true);
});

it('formats clocks, values and ticks per axis', () => {
	expect(formatClock(65)).toBe('1:05');
	expect(formatClock(3725)).toBe('1:02:05');
	expect(formatClock(null)).toBe('--');
	expect(formatValue(ride, 100)).toBe('100%');
	expect(formatTick(ride, 100)).toBe('100');
	const paceRun = { ...ride, axis: 'pace' as const, sport: 'run' };
	expect(formatValue(paceRun, 270)).toBe('4:30 min/km');
	expect(formatTick(paceRun, 270)).toBe('4:30');
	expect(formatTick(paceRun, null)).toBe('');
	const wattsRide = { ...ride, axis: 'watts' as const };
	expect(formatValue(wattsRide, 187.5)).toBe('188 W');
	const hrRun = { ...ride, axis: 'hr' as const };
	expect(formatValue(hrRun, 160)).toBe('160 bpm');
});

it('labels the axis unit per sport and resolves the fixed y range', () => {
	expect(axisUnit(ride)).toBe('% FTP');
	expect(axisUnit({ ...ride, sport: 'run' })).toBe('% threshold');
	expect(axisUnit({ ...ride, axis: 'watts' })).toBe('W');
	expect(axisUnit({ ...ride, axis: 'pace', sport: 'run' })).toBe('min/km');
	expect(axisUnit({ ...ride, axis: 'hr' })).toBe('bpm');
	// Percent rides leave headroom above the Z7 floor; the range top matches the band edge.
	const range = axisRange(ride);
	expect(range[0]).toBe(0);
	expect(range[1]).toBeCloseTo(151 * 1.15, 6);
	expect(bandEdges(ride).at(-1)).toBeCloseTo(151 * 1.15, 6);
	// Paces invert: the slowest pace sits at the bottom, the fastest on top.
	const pace = {
		...ride,
		axis: 'pace' as const,
		bands: [],
		samples: [sample(0, 240), sample(1, 300)]
	};
	const paceRange = axisRange(pace);
	expect(paceRange[0]).toBeCloseTo(324, 6);
	expect(paceRange[1]).toBeCloseTo(220.8, 6);
	// Empty profiles keep a sane, honest range instead of NaN; bands still place the top.
	const empty = axisRange({ ...ride, samples: [] });
	expect(empty[0]).toBe(0);
	expect(empty[1]).toBeCloseTo(151 * 1.15, 6);
	expect(axisRange({ ...pace, samples: [] })).toEqual([600, 240]);
	// Pace and HR axes cannot express threshold-relative bands.
	expect(bandEdges(pace)).toEqual([]);
});

it('finds the nearest prescribed second for the hover readout', () => {
	const found = nearestSample(ride, 125);
	expect(found).toMatchObject({ t: 125, value: 100, zone: 4 });
	expect(nearestSample(ride, 0)).toMatchObject({ t: 0, value: 50, zone: 1 });
	expect(hoverText(ride, found)).toBe('2:05 · 100% · Z4');
	expect(hoverText(ride, null)).toBe('');
	const gap = { ...ride, samples: [sample(0, null), sample(10, 60)] };
	expect(hoverText(gap, nearestSample(gap, 0))).toBe('0:00 · --');
	// Equidistant seconds read the earlier one.
	expect(nearestSample(gap, 5)).toMatchObject({ t: 0 });
	expect(nearestSample({ ...ride, samples: [] }, 5)).toBeNull();
});
