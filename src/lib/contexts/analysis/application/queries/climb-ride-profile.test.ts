// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { type Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryTrackRepository } from '$lib/contexts/outdoor/domain/memory';
import type { TrackPoint } from '$lib/contexts/outdoor/domain/model';
import { memoryClimbRepository } from '../../domain/memory';
import type { StoredClimb } from '../../domain/terrain/rows';
import { getClimbRideProfile } from './climb-ride-profile';

/** Metres per degree of latitude on the haversine sphere. */
const M_PER_DEG = (12_742_000 / 2) * (Math.PI / 180);
const fix = (metres: number, elevation: number | null): TrackPoint => ({
	lat: 51 + metres / M_PER_DEG,
	lng: 4,
	at: metres * 100,
	elevation,
	accuracy: 5,
	speedMps: 5,
	paused: false,
	grade: null
});
const track = (points: TrackPoint[]): Track => ({
	id: 'track-1',
	sport: 'ride',
	startedAt: 0,
	status: 'saved',
	segments: [{ points }]
});
const climb = (startIdx: number, endIdx: number): StoredClimb => ({
	id: 'track-1:climb',
	trackId: 'track-1',
	startIdx,
	endIdx,
	startM: 0,
	endM: 1000,
	lengthM: 1000,
	gain: 80,
	loss: 0,
	avgGrade: 8,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.5,
	category: 'Cat 4',
	polyline: []
});

// 500 m flat lead-in, then an 8% climb of 1 km, then 500 m flat.
const ride = track([
	fix(0, 50),
	fix(500, 50),
	...Array.from({ length: 10 }, (_, i) => fix(600 + i * 100, 58 + i * 8)),
	fix(2000, 130)
]);

it('rides the climb alone, from its foot to its top, on the 10 m grid', async () => {
	const query = getClimbRideProfile({
		climbs: memoryClimbRepository([climb(1, 11)]),
		tracks: memoryTrackRepository([ride])
	});
	const result = await query('track-1:climb');
	if (!result.ok) throw new Error(result.error);
	expect(result.value.climbId).toBe('track-1:climb');
	expect(result.value.name).toBe('Climb 1');
	expect(result.value.lengthM).toBeCloseTo(1000, 0);
	expect(result.value.points[0]).toMatchObject({ d: 0, alt: 50 });
	expect(result.value.points[50]).toMatchObject({ d: 500, grade: 8 });
	expect(result.value.points.at(-1)?.alt).toBeCloseTo(130, 0);
});

it('refuses an unknown climb, a lost track and a climb without measured altitude', async () => {
	const unknown = getClimbRideProfile({
		climbs: memoryClimbRepository([]),
		tracks: memoryTrackRepository([ride])
	});
	expect(await unknown('x')).toEqual({ ok: false, error: 'This climb is no longer stored.' });

	const lost = getClimbRideProfile({
		climbs: memoryClimbRepository([climb(1, 11)]),
		tracks: memoryTrackRepository([])
	});
	expect(await lost('track-1:climb')).toEqual({
		ok: false,
		error: 'The ride this climb came from is no longer stored.'
	});

	const blind = getClimbRideProfile({
		climbs: memoryClimbRepository([climb(0, 2)]),
		tracks: memoryTrackRepository([track([fix(0, null), fix(500, null), fix(1000, null)])])
	});
	expect(await blind('track-1:climb')).toEqual({
		ok: false,
		error: 'This climb has no measured elevation to ride.'
	});
});
