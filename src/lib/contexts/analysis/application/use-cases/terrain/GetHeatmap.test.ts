// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { fixedClock } from '$lib/shared-kernel/types';
import { memoryTrackRepository, type Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapRepository } from '../../../domain/ports';
import type { HeatmapResult, HeatmapSelection } from '../../../domain/terrain/heatmap';
import type { HeatmapCompute } from './GetHeatmap';
import { GetHeatmap, RebuildHeatmap } from './GetHeatmap';

const ride = (id: string, points: number, sport = 'ride'): Track => ({
	id,
	sport,
	startedAt: 0,
	status: 'saved',
	segments: [
		{
			points: Array.from({ length: points }, (_, i) => ({
				lat: i * 0.0001,
				lng: 0,
				at: i * 1000,
				elevation: null,
				accuracy: null,
				speedMps: null,
				paused: false,
				grade: null
			}))
		}
	]
});

const selection: HeatmapSelection = { sport: 'ride', resolution: 0.02 };

const result = (total: number, capped = false): HeatmapResult => ({
	total,
	capped,
	cells:
		total > 0
			? [
					{
						gridKey: '0:0',
						count: total,
						avgSpeed: null,
						bounds: { south: 0, west: 0, north: 0.02, east: 0.02 }
					}
				]
			: []
});

/** Fix count of a track fixture, so canned results match what the worker would count. */
const fixCount = (tracks: readonly Track[]) =>
	tracks.reduce((sum, track) => sum + track.segments.reduce((n, s) => n + s.points.length, 0), 0);

/** Compute spy that returns canned results and records the tracks it was handed. */
function spyCompute(
	reply: (tracks: readonly Track[]) => Result<HeatmapResult> = (tracks) =>
		ok(result(fixCount(tracks)))
): HeatmapCompute & { calls: readonly (readonly Track[])[] } {
	const calls: Track[][] = [];
	const compute: HeatmapCompute = async (input) => {
		calls.push([...input.tracks]);
		return reply(input.tracks);
	};
	return Object.assign(compute, { calls });
}

function useCase(tracks: readonly Track[], compute: HeatmapCompute) {
	return GetHeatmap({
		readTracks: async () => memoryTrackRepository(tracks).list(),
		cache: memoryHeatmapRepository(),
		compute,
		clock: fixedClock(1234)
	});
}

describe('GetHeatmap', () => {
	it('aggregates uncached selections in the worker and stores them with the input hash', async () => {
		const compute = spyCompute();
		const heatmap = useCase([ride('a', 3)], compute);
		const first = await heatmap(selection);
		expect(first).toMatchObject({
			ok: true,
			value: {
				cells: [{ gridKey: '0:0', count: 3 }],
				totalPoints: 3,
				capped: false,
				cached: false
			}
		});
		// The same input is served from the cache without starting the worker again.
		const second = await heatmap(selection);
		expect(second).toMatchObject({ ok: true, value: { cached: true, totalPoints: 3 } });
		expect(compute.calls).toHaveLength(1);
	});

	it('filters to the selection sport before hashing, so other sports never recompute it', async () => {
		const compute = spyCompute();
		const heatmap = useCase([ride('a', 2), ride('b', 5, 'run')], compute);
		const cells = await heatmap(selection);
		expect(cells).toMatchObject({ ok: true, value: { totalPoints: 2 } });
		expect(compute.calls[0].map((track) => track.id)).toEqual(['a']);
		// Saving a run track changes only run inputs: the ride cache entry stays valid.
		const again = await heatmap(selection);
		expect(again).toMatchObject({ ok: true, value: { cached: true } });
	});

	it('recomputes when the hashed input changes: a new or longer track is a cache miss', async () => {
		const compute = spyCompute();
		const cache = memoryHeatmapRepository();
		let tracks: Track[] = [ride('a', 2)];
		const heatmap = GetHeatmap({
			readTracks: async () => memoryTrackRepository(tracks).list(),
			cache,
			compute,
			clock: fixedClock(1)
		});
		await heatmap(selection);
		tracks = [ride('a', 2), ride('b', 4)];
		const rebuilt = await heatmap(selection);
		expect(rebuilt).toMatchObject({ ok: true, value: { cached: false, totalPoints: 6 } });
		expect(compute.calls).toHaveLength(2);
		// The superseded entry is gone: one live row for the selection.
		expect(cache.rows()).toHaveLength(1);
	});

	it('returns an honest empty heatmap for an empty track set, and caches it', async () => {
		const compute = spyCompute();
		const heatmap = useCase([], compute);
		const first = await heatmap(selection);
		expect(first).toEqual({
			ok: true,
			value: {
				sport: 'ride',
				resolution: 0.02,
				cells: [],
				totalPoints: 0,
				capped: false,
				cached: false
			}
		});
		expect(await heatmap(selection)).toMatchObject({ ok: true, value: { cached: true } });
		expect(compute.calls).toHaveLength(1);
	});

	it('propagates worker rejections and failures without caching anything', async () => {
		const cache = memoryHeatmapRepository();
		const rejected = GetHeatmap({
			readTracks: async () => [ride('a', 2)],
			cache,
			compute: async () => err('This sport does not support GPS.'),
			clock: fixedClock(1)
		});
		expect(await rejected({ sport: 'swim', resolution: 0.02 })).toEqual({
			ok: false,
			error: 'This sport does not support GPS.'
		});
		const failed = GetHeatmap({
			readTracks: async () => {
				throw Error('storage down');
			},
			cache,
			compute: spyCompute(),
			clock: fixedClock(1)
		});
		expect(await failed(selection)).toMatchObject({ ok: false, error: /storage down/ });
		const thrown = GetHeatmap({
			readTracks: async () => [ride('a', 2)],
			cache,
			compute: async () => {
				throw Error('worker exploded');
			},
			clock: fixedClock(1)
		});
		expect(await thrown(selection)).toMatchObject({ ok: false, error: /worker exploded/ });
		expect(cache.rows()).toHaveLength(0);
	});

	it('reports an unreadable cache instead of pretending to rebuild', async () => {
		const heatmap = GetHeatmap({
			readTracks: async () => [ride('a', 2)],
			cache: {
				...memoryHeatmapRepository(),
				get: async () => {
					throw Error('cache down');
				}
			},
			compute: spyCompute(),
			clock: fixedClock(1)
		});
		expect(await heatmap(selection)).toEqual({
			ok: false,
			error: 'Cannot read the cached heatmap: Error: cache down'
		});
	});

	it('reports a capped aggregation instead of presenting it as complete', async () => {
		const compute = spyCompute(() => ok(result(200_000, true)));
		const heatmap = useCase([ride('a', 200_010)], compute);
		expect(await heatmap(selection)).toMatchObject({
			ok: true,
			value: { capped: true, totalPoints: 200_000 }
		});
	});
});

describe('RebuildHeatmap', () => {
	it('drops the cached selections and recomputes even an unchanged input', async () => {
		const compute = spyCompute();
		const cache = memoryHeatmapRepository();
		const build = GetHeatmap({
			readTracks: async () => memoryTrackRepository([ride('a', 2)]).list(),
			cache,
			compute,
			clock: fixedClock(1)
		});
		await build(selection);
		expect(cache.rows()).toHaveLength(1);
		const rebuild = RebuildHeatmap({ cache, build });
		// The clear runs before the rebuild; the fresh build reports itself uncached.
		expect(await rebuild(selection)).toMatchObject({
			ok: true,
			value: { cached: false, totalPoints: 2 }
		});
		expect(compute.calls).toHaveLength(2);
	});
});
