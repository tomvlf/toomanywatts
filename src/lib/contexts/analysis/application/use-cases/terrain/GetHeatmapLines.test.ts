// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, type Result } from '$lib/shared-kernel/types';
import { decodePolyline, encodePolyline } from '$lib/formats/polyline';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapLineRepository } from '../../../domain/ports';
import {
	buildHeatmapLineIndex,
	HEATMAP_LINES_VERSION,
	type HeatmapLineIndex
} from '../../../domain/terrain/heatmap-lines';
import { GetHeatmapLines, type HeatmapLinesCompute } from './GetHeatmapLines';

const ride = (id: string, points: number, sport = 'ride'): TrackLines => ({
	id,
	sport,
	fixes: points,
	segments: [
		encodePolyline(
			Array.from({ length: points }, (_, i) => ({ lat: 50.85, lng: 4.35 + i * 0.000114 }))
		)
	]
});

/** Runs the pure builder in place of the worker, decoding the lines there as the worker does. */
function computeInPlace() {
	const calls: string[][] = [];
	const compute: HeatmapLinesCompute = async ({ sport, tracks }) => {
		calls.push(tracks.map((track) => track.id));
		return buildHeatmapLineIndex(
			{ sport },
			tracks.flatMap((track) =>
				track.segments.map((line) => {
					const points = decodePolyline(line);
					if (!points.ok) throw Error(points.error);
					return points.value.flatMap((p) => [p.lat, p.lng]);
				})
			)
		);
	};
	return { compute, calls };
}

describe('GetHeatmapLines', () => {
	it('builds one sport from its own tracks, caches it, then serves the cache', async () => {
		let tracks = [ride('a', 50), ride('b', 30, 'run')];
		const cache = memoryHeatmapLineRepository();
		const { compute, calls } = computeInPlace();
		const get = GetHeatmapLines({
			readTracks: async () => tracks,
			cache,
			compute,
			clock: fixedClock(7)
		});

		const first = await get('ride');
		if (!first.ok) throw Error(first.error);
		expect(first.value.cached).toBe(false);
		expect(first.value.index.fixes).toBe(50);
		expect(calls).toEqual([['a']]);
		expect(cache.rows()).toMatchObject([
			{
				sport: 'ride',
				version: HEATMAP_LINES_VERSION,
				builtAt: 7,
				id: expect.stringMatching(/^lines:v\d+:ride:/)
			}
		]);

		const second = await get('ride');
		if (!second.ok) throw Error(second.error);
		expect(second.value.cached).toBe(true);
		expect(second.value.index).toEqual(first.value.index);
		expect(calls).toHaveLength(1);

		// A new ride changes the input hash: rebuilt, and the old entry replaced.
		tracks = [...tracks, ride('c', 10)];
		const third = await get('ride');
		if (!third.ok) throw Error(third.error);
		expect(third.value.cached).toBe(false);
		expect(third.value.index.fixes).toBe(60);
		expect(cache.rows()).toHaveLength(1);
	});

	it('hashes the stored fix counts, so an unchanged set never reaches the decoder', async () => {
		const cache = memoryHeatmapLineRepository();
		const { compute, calls } = computeInPlace();
		const get = (tracks: readonly TrackLines[]) =>
			GetHeatmapLines({ readTracks: async () => tracks, cache, compute, clock: fixedClock(1) })(
				'ride'
			);
		await get([ride('a', 20)]);
		// The same IDs and fix counts, with a line nothing could decode: served from the cache.
		const again = await get([{ ...ride('a', 20), segments: ['!!!'] }]);
		expect(again).toMatchObject({ ok: true, value: { cached: true, index: { fixes: 20 } } });
		expect(calls).toHaveLength(1);
	});

	it('returns an honest empty index when the sport has no tracks', async () => {
		const { compute } = computeInPlace();
		const get = GetHeatmapLines({
			readTracks: async () => [],
			cache: memoryHeatmapLineRepository(),
			compute,
			clock: fixedClock(1)
		});
		const result = await get('ride');
		if (!result.ok) throw Error(result.error);
		expect(result.value.index.fixes).toBe(0);
		expect(result.value.index.bands.every((band) => band.buckets.length === 0)).toBe(true);
	});

	it('reports a failed build and caches nothing', async () => {
		const cache = memoryHeatmapLineRepository();
		const failing: HeatmapLinesCompute = async (): Promise<Result<HeatmapLineIndex>> =>
			err('The heatmap worker failed.');
		const get = GetHeatmapLines({
			readTracks: async () => [ride('a', 5)],
			cache,
			compute: failing,
			clock: fixedClock(1)
		});
		expect(await get('ride')).toEqual({ ok: false, error: 'The heatmap worker failed.' });
		expect(cache.rows()).toEqual([]);
	});

	it('reports unreadable tracks instead of drawing an empty map', async () => {
		const { compute } = computeInPlace();
		const get = GetHeatmapLines({
			readTracks: async () => {
				throw new Error('blocked');
			},
			cache: memoryHeatmapLineRepository(),
			compute,
			clock: fixedClock(1)
		});
		expect(await get('ride')).toEqual({
			ok: false,
			error: 'Cannot read the saved tracks: Error: blocked'
		});
	});
});
