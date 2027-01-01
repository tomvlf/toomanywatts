// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { type TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { memoryTrackStarts } from '$lib/contexts/outdoor/domain/memory';
import { err } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../../domain/memory';
import { ALL_SPORTS } from '../../../domain/terrain/heatmap';
import { mercator } from '../../../domain/terrain/mercator';
import { spotAt } from '../../../domain/terrain/roads-nearby';
import { memoryRoadSearch } from '../../../domain/terrain/memory';
import { FindActivitiesOnRoad } from './FindActivitiesOnRoad';

/** A stored line as "lat,lng lat,lng": enough of an encoding for a test. */
const line = (lng: number) => `50.8,${lng} 50.82,${lng}`;
const track = (id: string, lng = 3.6, sport = 'ride'): TrackLines => ({
	id,
	sport,
	fixes: 6000,
	segments: [line(lng)]
});
const search = () =>
	memoryRoadSearch(({ segments }) =>
		segments.map((segment) => segment.split(' ').flatMap((point) => point.split(',').map(Number)))
	);
const spot = spotAt(...mercator(50.81, 3.6), 0);

function setup(tracks: readonly TrackLines[]) {
	const readTracks = vi.fn(async () => tracks);
	const starts = Object.entries({ t1: 1_000, t2: 3_000, lone: 2_000 });
	const road = FindActivitiesOnRoad({
		readTracks,
		trackStarts: memoryTrackStarts(
			starts.map(([id, startedAt]) => ({
				id,
				sport: 'ride',
				startedAt,
				status: 'saved' as const,
				segments: []
			}))
		),
		recordings: new MemoryRecordingRepository([
			{ id: 'r1', trackId: 't1', recordedAt: 1_000, name: 'Commute' },
			{ id: 'r2', trackId: 't2', recordedAt: 3_000 },
			{ id: 'r3', trackId: 'elsewhere', recordedAt: 4_000 }
		]),
		search: search()
	});
	return { road, readTracks };
}

describe('FindActivitiesOnRoad', () => {
	it('names the activities on the road newest first, and a track without one', async () => {
		const { road } = setup([
			track('t1'),
			track('t2'),
			track('lone'),
			track('undated', 3.6, 'run'),
			track('elsewhere', 3.7)
		]);
		const found = await road.find(ALL_SPORTS, spot);
		expect(
			found.ok && found.value.map(({ id, page, name, sport }) => [id, page, name, sport])
		).toEqual([
			['r2', 'activity', null, 'ride'],
			['lone', 'track', null, 'ride'],
			['r1', 'activity', 'Commute', 'ride'],
			['undated', 'track', null, 'run']
		]);
		expect(found.ok && found.value[0].distanceM).toBeNull();
	});

	it('reads the lines once, also for two quick taps, until it is closed', async () => {
		const { road, readTracks } = setup([track('t1'), track('t2')]);
		const both = await Promise.all([road.find('ride', spot), road.find('ride', spot)]);
		expect(both.map((found) => found.ok && found.value.length)).toEqual([2, 2]);
		expect(readTracks).toHaveBeenCalledTimes(1);
		road.close();
		await road.find('ride', spot);
		expect(readTracks).toHaveBeenCalledTimes(2);
	});

	it('still answers a tap when new roads close it midway, and then reads them', async () => {
		const { road, readTracks } = setup([track('t1')]);
		readTracks.mockImplementationOnce(async () => {
			road.close();
			return [track('t1')];
		});
		const found = await road.find('ride', spot);
		expect(found.ok && found.value.map(({ id }) => id)).toEqual(['r1']);
		await road.find('ride', spot);
		expect(readTracks).toHaveBeenCalledTimes(2);
	});

	it('says why the tracks cannot be read, and reads them again on the next tap', async () => {
		const { road, readTracks } = setup([track('t1')]);
		readTracks.mockRejectedValueOnce(Error('locked'));
		expect(await road.find('ride', spot)).toEqual(
			err('Cannot read the saved tracks: Error: locked')
		);
		const again = await road.find('ride', spot);
		expect(again.ok && again.value.map(({ id }) => id)).toEqual(['r1']);
	});
});
