// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	bandLengthFor,
	PROFILE_POINT_BUDGET,
	readClimbBandProfile,
	readTrackProfile
} from './track-profile';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { StoredClimb } from '../../domain/terrain/rows';

const M_PER_DEGREE = (Math.PI * 6_371_000) / 180;

const trackOf = (points: { elevation: number | null; at?: number }[], id = 't'): Track => ({
	id,
	sport: 'ride',
	startedAt: 0,
	status: 'saved',
	segments: [
		{
			points: points.map((point, index) => ({
				lat: (index * 10) / M_PER_DEGREE,
				lng: 0,
				at: point.at ?? index * 1000,
				elevation: point.elevation,
				accuracy: null,
				speedMps: null,
				paused: false,
				grade: null
			}))
		}
	]
});

const climbRow = (startIdx: number, endIdx: number): StoredClimb => ({
	id: `t:${startIdx}-${endIdx}`,
	trackId: 't',
	startIdx,
	endIdx,
	startM: 0,
	endM: 0,
	lengthM: 500,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.18,
	category: 'Cat 3',
	polyline: []
});

it('maps the profile metres and the stored climb indexes onto the same scale', () => {
	const track = trackOf([{ elevation: 100 }, { elevation: 106 }, { elevation: 112 }]);
	const profile = readTrackProfile(track, [climbRow(1, 2)]);
	expect(profile.runs).toHaveLength(1);
	expect(profile.totalM).toBeCloseTo(20, 5);
	expect(profile.runs[0].ele).toEqual([100, 106, 112]);
	expect(profile.runs[0].distM[1]).toBeCloseTo(10, 5);
	// The climb starts at the second fix: ten metres in, twenty metres out.
	expect(profile.climbs[0]).toMatchObject({ startM: 10, endM: 20, category: 'Cat 3' });
});

it('splits runs at missing altitude and never bridges a gap with distance', () => {
	const track = trackOf([{ elevation: 100 }, { elevation: null }, { elevation: 104 }]);
	const profile = readTrackProfile(track, []);
	// Two measured runs; the unmeasured fix belongs to neither.
	expect(profile.runs).toHaveLength(2);
	expect(profile.runs[0].ele).toEqual([100]);
	expect(profile.runs[1].ele).toEqual([104]);
	// The gap adds no distance: both fixes sit at their own travelled metres.
	expect(profile.runs[0].distM[0]).toBe(0);
	expect(profile.runs[1].distM[0]).toBeCloseTo(20, 5);
});

it('downsamples long runs to the display budget without losing the ends', () => {
	const track = trackOf(
		Array.from({ length: PROFILE_POINT_BUDGET + 40 }, (_, i) => ({ elevation: i }))
	);
	const profile = readTrackProfile(track, []);
	expect(profile.runs[0].distM.length).toBeLessThanOrEqual(PROFILE_POINT_BUDGET);
	expect(profile.runs[0].distM.length).toBeGreaterThan(PROFILE_POINT_BUDGET - 60);
	expect(profile.runs[0].ele[0]).toBe(0);
});

it('chooses the band length from the climb length', () => {
	expect(bandLengthFor(1999)).toBe(250);
	expect(bandLengthFor(2000)).toBe(500);
	expect(bandLengthFor(8000)).toBe(500);
	expect(bandLengthFor(8001)).toBe(1000);
});

it('draws only the climb with 10% lead-in and run-out, in labelled fixed bands', () => {
	// 0-1000 m flat, 1000-2000 m climb (first 500 m at 4%, then 8%), 2000-3000 m flat; 10 m fixes.
	const elevation = (m: number) =>
		m <= 1000
			? 100
			: m <= 1500
				? 100 + (m - 1000) * 0.04
				: m <= 2000
					? 120 + (m - 1500) * 0.08
					: 160;
	const track = trackOf(Array.from({ length: 301 }, (_, i) => ({ elevation: elevation(i * 10) })));
	const profile = readClimbBandProfile(track, climbRow(100, 200))!;
	expect(profile.lengthM).toBeCloseTo(1000, 3);
	expect(profile.fromM).toBeCloseTo(-100, 3);
	expect(profile.toM).toBeCloseTo(1100, 3);
	expect(Math.min(...profile.runs[0].distM)).toBeGreaterThanOrEqual(-100.001);
	expect(Math.max(...profile.runs[0].distM)).toBeLessThanOrEqual(1100.001);
	expect(profile.bands.map((band) => band.grade)).toEqual([4, 4, 8, 8]);
	expect(profile.bands.map((band) => Math.round(band.endM))).toEqual([250, 500, 750, 1000]);
});

it('folds a short last stretch into the band before it', () => {
	const track = trackOf(Array.from({ length: 109 }, (_, i) => ({ elevation: 100 + i * 0.5 })));
	const profile = readClimbBandProfile(track, climbRow(0, 108))!;
	// 1080 m: 250, 500, 750, then 330 m instead of an 80 m tail.
	expect(profile.bands.map((band) => Math.round(band.endM))).toEqual([250, 500, 750, 1080]);
	expect(profile.bands.every((band) => band.grade === 5)).toBe(true);
});

it('keeps a band without measured altitude null and returns null without any altitude', () => {
	const gappy = Array.from({ length: 101 }, (_, i) => ({
		elevation: i >= 30 && i <= 60 ? null : i
	}));
	const profile = readClimbBandProfile(trackOf(gappy), climbRow(0, 100))!;
	expect(profile.bands.map((band) => band.grade)).toEqual([10, null, null, 10]);
	const flat = trackOf(Array.from({ length: 10 }, () => ({ elevation: null })));
	expect(readClimbBandProfile(flat, climbRow(0, 9))).toBeNull();
});
