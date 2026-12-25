// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ClimbCatalogEntry } from '$lib/formats/climb-catalog';
import {
	memoryTrackRepository,
	memoryTrackStarts,
	type Track,
	type TrackRepository
} from '$lib/contexts/outdoor/domain/ports';
import { MemoryRecordingRepository } from '../../domain/memory';
import { memoryNamedClimbAttemptRepository, memoryNamedClimbCatalog } from '../../domain/ports';
import type { StoredNamedClimbAttempt } from '../../domain/terrain/namedRows';
import { getNamedClimb, getNamedClimbs } from './named-climbs';

const entry: ClimbCatalogEntry = {
	id: 'osm:test',
	name: 'Test climb',
	aliases: ['Test hill'],
	variant: 'North',
	country: 'BE',
	checkpoints: [
		{ lat: 50.77, lng: 3.88 },
		{ lat: 50.78, lng: 3.89 }
	],
	lengthM: 1000,
	published: { gainM: 90, avgGrade: 9, maxGrade: 20 },
	source: 'osm',
	licence: 'ODbL-1.0'
};

const ridden = (id: string, startedAt: number): Track => ({
	id,
	sport: 'ride',
	startedAt,
	status: 'saved',
	segments: []
});

const track = ridden('track-1', 50_000);
/** Only the second ride still has its recording. */
const recordings = new MemoryRecordingRepository([{ id: 'ride-2', trackId: 'track-2' }]);

/** Indexed start times for every given track, and the full reader behind them. */
const tracksOf = (tracks: readonly Track[]) => ({
	tracks: memoryTrackRepository(tracks),
	trackStarts: memoryTrackStarts(tracks)
});

/** A full-track reader that counts its reads, to show which dates needed one. */
function countingTracks(tracks: readonly Track[]) {
	const inner = memoryTrackRepository(tracks);
	const read: string[] = [];
	const counted: TrackRepository = {
		...inner,
		async get(id) {
			read.push(id);
			return inner.get(id);
		}
	};
	return { counted, read };
}

const pass = (id: string, trackId: string): StoredNamedClimbAttempt => ({
	id,
	trackId,
	namedClimbId: 'osm:test',
	name: 'Test climb',
	aliases: [],
	variant: 'North',
	country: 'BE',
	licence: 'ODbL-1.0',
	startIdx: 0,
	endIdx: 100,
	distanceM: 1000,
	riseM: 90,
	elapsedMs: 300_000,
	coverage: 1
});

describe('named-climb projections', () => {
	it('shows ridden counts, best and last ride with published values', async () => {
		const attempts = memoryNamedClimbAttemptRepository([
			{
				id: 'track-1:osm:test:0-100',
				trackId: 'track-1',
				namedClimbId: 'osm:test',
				name: 'Test climb',
				aliases: ['Test hill'],
				variant: 'North',
				country: 'BE',
				licence: 'ODbL-1.0',
				startIdx: 0,
				endIdx: 100,
				distanceM: 1000,
				riseM: 90,
				elapsedMs: 300_000,
				coverage: 1
			}
		]);
		const query = getNamedClimbs({
			catalog: memoryNamedClimbCatalog([entry]),
			attempts,
			...tracksOf([track])
		});
		expect(await query()).toMatchObject({
			ok: true,
			value: [
				{
					id: 'osm:test',
					name: 'Test climb',
					timesRidden: 1,
					bestTimeMs: 300_000,
					lastRiddenMs: 50_000
				}
			]
		});
	});

	it('dates every pass from the start times, reading no track', async () => {
		const tracks = [
			ridden('track-1', 50_000),
			ridden('track-2', 70_000),
			ridden('track-3', 60_000)
		];
		const { counted, read } = countingTracks(tracks);
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository(tracks.map((t) => pass(`${t.id}:p`, t.id))),
			tracks: counted,
			trackStarts: memoryTrackStarts(tracks)
		};
		const detail = await getNamedClimb({ ...deps, recordings })('osm:test');
		expect(detail.ok && detail.value?.attempts.map((a) => a.dateMs)).toEqual([
			70_000, 60_000, 50_000
		]);
		expect(detail.ok && detail.value?.attempts.map((a) => a.activityId)).toEqual([
			'ride-2',
			null,
			null
		]);
		expect(detail.ok && detail.value?.catalog.lastRiddenMs).toBe(70_000);
		expect(await getNamedClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ lastRiddenMs: 70_000 }]
		});
		expect(read).toEqual([]);
	});

	it('reads an unindexed older track whole, and leaves an unknown start null and last', async () => {
		const indexed = ridden('track-1', 50_000);
		const older = ridden('track-old', 40_000);
		const { counted, read } = countingTracks([indexed, older]);
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository([
				pass('gone:p', 'track-gone'),
				pass('old:p', 'track-old'),
				pass('one:p', 'track-1')
			]),
			tracks: counted,
			// The older row has no start time in the index; the deleted one is nowhere.
			trackStarts: memoryTrackStarts([indexed])
		};
		const detail = await getNamedClimb({ ...deps, recordings })('osm:test');
		expect(detail.ok && detail.value?.attempts.map((a) => [a.trackId, a.dateMs])).toEqual([
			['track-1', 50_000],
			['track-old', 40_000],
			['track-gone', null]
		]);
		expect(read.sort()).toEqual(['track-gone', 'track-old']);
	});

	it('keeps the latest known date when the newest pass has none', async () => {
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository([
				pass('gone:p', 'track-gone'),
				pass('one:p', 'track-1')
			]),
			...tracksOf([track])
		};
		const detail = await getNamedClimb({ ...deps, recordings })('osm:test');
		expect(detail.ok && detail.value?.catalog.lastRiddenMs).toBe(50_000);
		const unknown = await getNamedClimb({ ...deps, ...tracksOf([]), recordings })('osm:test');
		expect(unknown.ok && unknown.value?.catalog.lastRiddenMs).toBeNull();
	});

	it('reports unreadable start times instead of undated passes', async () => {
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository([pass('one:p', 'track-1')]),
			tracks: memoryTrackRepository([track]),
			trackStarts: {
				starts: async () => ({ ok: false as const, error: 'Reading the track start times failed.' })
			}
		};
		const failure = { ok: false, error: 'Reading the track start times failed.' };
		expect(await getNamedClimb({ ...deps, recordings })('osm:test')).toEqual(failure);
		expect(await getNamedClimbs(deps)()).toEqual(failure);
	});

	it('reports an unridden catalog climb and returns a detail without invented attempts', async () => {
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository(),
			...tracksOf([])
		};
		expect(await getNamedClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ timesRidden: 0, bestTimeMs: null, lastRiddenMs: null }]
		});
		expect(await getNamedClimb({ ...deps, recordings })('osm:test')).toMatchObject({
			ok: true,
			value: { catalog: { timesRidden: 0 }, attempts: [] }
		});
	});

	it('passes through a catalog unavailable error', async () => {
		const catalog = {
			async forTrack() {
				return { ok: false as const, error: 'Named-climb catalog unavailable offline.' };
			},
			async list() {
				return { ok: false as const, error: 'Named-climb catalog unavailable offline.' };
			}
		};
		expect(
			await getNamedClimbs({
				catalog,
				attempts: memoryNamedClimbAttemptRepository(),
				...tracksOf([])
			})()
		).toEqual({ ok: false, error: 'Named-climb catalog unavailable offline.' });
	});

	it('counts a late join as ridden but never as the best time', async () => {
		const row = {
			trackId: 'track-1',
			namedClimbId: 'osm:test',
			name: 'Test climb',
			aliases: [],
			variant: 'North',
			country: 'BE',
			licence: 'ODbL-1.0' as const,
			riseM: null,
			coverage: 1
		};
		const attempts = memoryNamedClimbAttemptRepository([
			{ ...row, id: 'a', startIdx: 0, endIdx: 100, distanceM: 1000, elapsedMs: 300_000 },
			{
				...row,
				id: 'b',
				startIdx: 200,
				endIdx: 280,
				distanceM: 800,
				elapsedMs: 200_000,
				joinedM: 200
			}
		]);
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts,
			...tracksOf([track])
		};
		expect(await getNamedClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ timesRidden: 2, bestTimeMs: 300_000 }]
		});
		const detail = await getNamedClimb({ ...deps, recordings })('osm:test');
		expect(detail.ok && detail.value?.attempts.map(({ joinedM }) => joinedM).sort()).toEqual([
			0, 200
		]);
	});

	it('marks a climb the athlete named, so its length is not called published', async () => {
		const query = getNamedClimbs({
			catalog: memoryNamedClimbCatalog([
				entry,
				{ ...entry, id: 'athlete:g', name: 'Kerkhofstraat', source: 'athlete', licence: null }
			]),
			attempts: memoryNamedClimbAttemptRepository(),
			...tracksOf([])
		});
		const result = await query();
		expect(result.ok && result.value.map(({ name, own }) => ({ name, own }))).toEqual([
			{ name: 'Kerkhofstraat', own: true },
			{ name: 'Test climb', own: false }
		]);
	});
});
