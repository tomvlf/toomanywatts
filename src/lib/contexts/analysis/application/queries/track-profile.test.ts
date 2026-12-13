// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { PROFILE_POINT_BUDGET, readTrackProfile } from './track-profile';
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
	const track = trackOf([
		{ elevation: 100 },
		{ elevation: null },
		{ elevation: 104 }
	]);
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
	const track = trackOf(Array.from({ length: PROFILE_POINT_BUDGET + 40 }, (_, i) => ({ elevation: i })));
	const profile = readTrackProfile(track, []);
	expect(profile.runs[0].distM.length).toBeLessThanOrEqual(PROFILE_POINT_BUDGET);
	expect(profile.runs[0].distM.length).toBeGreaterThan(PROFILE_POINT_BUDGET - 60);
	expect(profile.runs[0].ele[0]).toBe(0);
});
