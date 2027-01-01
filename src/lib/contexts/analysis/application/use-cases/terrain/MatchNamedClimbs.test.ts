// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { ClimbCatalogEntry } from '$lib/formats/climb-catalog';
import { memoryNamedClimbAttemptRepository, memoryNamedClimbCatalog } from '../../../domain/memory';
import { MatchNamedClimbs } from './MatchNamedClimbs';

const entry: ClimbCatalogEntry = {
	id: 'osm:test',
	name: 'Test climb',
	aliases: ['Test hill'],
	variant: 'North',
	country: 'BE',
	checkpoints: [
		{ lat: 51, lng: 4 },
		{ lat: 51.001, lng: 4 }
	],
	lengthM: 111,
	source: 'osm',
	licence: 'ODbL-1.0'
};

const track: Track = {
	id: 'track-1',
	sport: 'ride',
	startedAt: 1000,
	status: 'saved',
	segments: [
		{
			points: [
				{
					lat: 51,
					lng: 4,
					at: 1000,
					elevation: 100,
					accuracy: 5,
					speedMps: null,
					paused: false,
					grade: null
				},
				{
					lat: 51.001,
					lng: 4,
					at: 3000,
					elevation: 110,
					accuracy: 5,
					speedMps: null,
					paused: false,
					grade: null
				}
			]
		}
	]
};

describe('MatchNamedClimbs', () => {
	it('replaces one track with null-safe catalog attempts', async () => {
		const attempts = memoryNamedClimbAttemptRepository();
		const run = MatchNamedClimbs({
			readTrack: async () => track,
			catalog: memoryNamedClimbCatalog([entry]),
			attempts,
			compute: async (points) => ({
				ok: true,
				value: [
					{
						namedClimbId: 'osm:test',
						startIdx: 0,
						endIdx: points.length - 1,
						distanceM: 111,
						riseM: 10,
						coverage: 1,
						joinedM: 0
					}
				]
			})
		});
		expect(await run('track-1')).toEqual({ ok: true, value: 'analyzed' });
		expect(attempts.rows()[0]).toMatchObject({
			id: 'track-1:osm:test:0-1',
			name: 'Test climb',
			variant: 'North',
			elapsedMs: 2000,
			riseM: 10
		});
	});

	it('asks the worker for nearby climbs only, and not at all without any', async () => {
		const far = {
			...entry,
			id: 'osm:far',
			checkpoints: entry.checkpoints.map(({ lat }) => ({ lat, lng: 5 }))
		};
		const compute = vi.fn(async () => ({ ok: true as const, value: [] }));
		const run = (catalog: ClimbCatalogEntry[]) =>
			MatchNamedClimbs({
				readTrack: async () => track,
				catalog: memoryNamedClimbCatalog(catalog),
				attempts: memoryNamedClimbAttemptRepository(),
				compute
			})('track-1');
		expect(await run([far])).toEqual({ ok: true, value: 'analyzed' });
		expect(compute).not.toHaveBeenCalled();
		expect(await run([far, entry])).toEqual({ ok: true, value: 'analyzed' });
		expect(compute).toHaveBeenCalledExactlyOnceWith(expect.anything(), [entry]);
	});

	it('clears stale attempts when a track has no catalog box and reports deferred tracks', async () => {
		const attempts = memoryNamedClimbAttemptRepository([
			{
				id: 'old',
				trackId: 'track-1',
				namedClimbId: 'osm:test',
				name: 'Test climb',
				aliases: [],
				variant: null,
				country: 'BE',
				licence: 'ODbL-1.0',
				startIdx: 0,
				endIdx: 1,
				distanceM: 100,
				riseM: null,
				elapsedMs: null,
				coverage: 1
			}
		]);
		const run = MatchNamedClimbs({
			readTrack: async () => ({ ...track, segments: [] }),
			catalog: memoryNamedClimbCatalog([entry]),
			attempts,
			compute: async () => ({ ok: true, value: [] })
		});
		expect(await run('track-1')).toEqual({ ok: true, value: 'analyzed' });
		expect(attempts.rows()).toEqual([]);
	});
});
