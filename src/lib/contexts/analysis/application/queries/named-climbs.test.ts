// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ClimbCatalogEntry } from '$lib/formats/climb-catalog';
import { memoryTrackRepository, type Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryNamedClimbAttemptRepository, memoryNamedClimbCatalog } from '../../domain/ports';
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

const track: Track = {
	id: 'track-1',
	sport: 'ride',
	startedAt: 50_000,
	status: 'saved',
	segments: []
};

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
			tracks: memoryTrackRepository([track])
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

	it('reports an unridden catalog climb and returns a detail without invented attempts', async () => {
		const deps = {
			catalog: memoryNamedClimbCatalog([entry]),
			attempts: memoryNamedClimbAttemptRepository(),
			tracks: memoryTrackRepository([])
		};
		expect(await getNamedClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ timesRidden: 0, bestTimeMs: null, lastRiddenMs: null }]
		});
		expect(await getNamedClimb(deps)('osm:test')).toMatchObject({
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
				tracks: memoryTrackRepository([])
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
			tracks: memoryTrackRepository([track])
		};
		expect(await getNamedClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ timesRidden: 2, bestTimeMs: 300_000 }]
		});
		const detail = await getNamedClimb(deps)('osm:test');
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
			tracks: memoryTrackRepository([])
		});
		const result = await query();
		expect(result.ok && result.value.map(({ name, own }) => ({ name, own }))).toEqual([
			{ name: 'Kerkhofstraat', own: true },
			{ name: 'Test climb', own: false }
		]);
	});
});
