// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { TrackPoint } from '$lib/contexts/outdoor/domain/model';
import { type Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryTrackRepository } from '$lib/contexts/outdoor/domain/memory';
import type { Recording } from '../../domain/model';
import { getActivityRideProfile } from './activity-ride-profile';

/** Metres per degree of latitude on the haversine sphere. */
const M_PER_DEG = (12_742_000 / 2) * (Math.PI / 180);
const fix = (metres: number, elevation: number | null, paused = false): TrackPoint => ({
	lat: 51 + metres / M_PER_DEG,
	lng: 4,
	at: metres * 100,
	elevation,
	accuracy: 5,
	speedMps: 5,
	paused,
	grade: null
});
const track = (...segments: TrackPoint[][]): Track => ({
	id: 'track-1',
	sport: 'ride',
	startedAt: 0,
	status: 'saved',
	segments: segments.map((points) => ({ points }))
});
const recording = { id: 'ride-1', name: 'Sunday loop', recordedAt: 5, trackId: 'track-1' };
const query = (tracks: Track[], stored: Partial<Recording> | null = recording) =>
	getActivityRideProfile({
		recordings: { get: async () => (stored as Recording | null) ?? undefined },
		tracks: memoryTrackRepository(tracks)
	});

it('rides the whole activity with its measured heights', async () => {
	const uphill = Array.from({ length: 11 }, (_, i) => fix(i * 100, 50 + i * 6));
	const result = await query([track(uphill)])('ride-1');
	if (!result.ok) throw new Error(result.error);
	expect(result.value).toMatchObject({ activityId: 'ride-1', name: 'Sunday loop', recordedAt: 5 });
	expect(result.value.lengthM).toBeCloseTo(1000, 0);
	expect(result.value.points).toHaveLength(101);
	expect(result.value.points[50]).toMatchObject({ d: 500, alt: 80, grade: 6 });
});

it('adds no metres for a pause or for a gap between two parts', async () => {
	const wandering = [fix(540, 50, true), fix(480, 50, true), fix(530, 50, true)];
	const result = await query([
		track([fix(0, 50), fix(500, 50), ...wandering, fix(600, 50)], [fix(2000, 50), fix(2400, 50)])
	])('ride-1');
	if (!result.ok) throw new Error(result.error);
	expect(result.value.lengthM).toBeCloseTo(1000, 0);
});

it('says why an activity has no road to ride', async () => {
	const flat = track([fix(0, null), fix(500, null)]);
	expect(await query([flat], null)('ride-1')).toEqual({
		ok: false,
		error: 'This activity is no longer stored.'
	});
	expect(await query([])('ride-1')).toEqual({
		ok: false,
		error: 'This activity has no GPS track to ride.'
	});
	expect(await query([flat])('ride-1')).toEqual({
		ok: false,
		error: 'This activity has no measured elevation to ride.'
	});
});
