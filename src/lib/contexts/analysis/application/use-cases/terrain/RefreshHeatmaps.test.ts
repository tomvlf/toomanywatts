// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { decodePolyline, encodePolyline } from '$lib/formats/polyline';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapLineRepository } from '../../../domain/ports';
import { ALL_SPORTS, buildHeatmapLineIndex } from '../../../domain/terrain/heatmap-lines';
import {
	GetHeatmapLines,
	RebuildHeatmapLines,
	ShowHeatmapLines,
	type HeatmapLinesCompute
} from './GetHeatmapLines';
import { RefreshHeatmaps } from './RefreshHeatmaps';

const track = (id: string, points: number, sport = 'ride'): TrackLines => ({
	id,
	sport,
	fixes: points,
	segments: [
		encodePolyline(
			Array.from({ length: points }, (_, i) => ({ lat: 50.85, lng: 4.35 + i * 0.000114 }))
		)
	]
});

/** The pure builder stands in for the worker; reads, builds and the lines it got are kept. */
function setup(initial: TrackLines[]) {
	let tracks = initial;
	let reads = 0;
	let builds = 0;
	const given: (readonly TrackLines[])[] = [];
	const compute: HeatmapLinesCompute = async ({ sport, tracks }) => {
		builds++;
		given.push(tracks);
		return buildHeatmapLineIndex(
			{ sport },
			tracks.flatMap((t) =>
				t.segments.map((line) => {
					const points = decodePolyline(line);
					if (!points.ok) throw Error(points.error);
					return points.value.flatMap((p) => [p.lat, p.lng]);
				})
			)
		);
	};
	const cache = memoryHeatmapLineRepository();
	const readTracks = async () => {
		reads++;
		return tracks;
	};
	const clock = fixedClock(1);
	const build = GetHeatmapLines({ readTracks, cache, compute, clock });
	return {
		refresh: RefreshHeatmaps({ readTracks, cache, compute, clock }),
		show: ShowHeatmapLines({ cache, build }),
		rebuild: RebuildHeatmapLines({ cache, build }),
		cache,
		reads: () => reads,
		builds: () => builds,
		given,
		setTracks: (next: TrackLines[]) => (tracks = next)
	};
}

describe('RefreshHeatmaps', () => {
	it('reads the tracks once and builds one index per GPS sport plus all sports, then nothing unchanged', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'swim')]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 3 }));
		expect(s.reads()).toBe(1);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 0 }));
		expect(s.builds()).toBe(3);
	});

	it('draws every known GPS sport in the all-sports index, but no unknown sport', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'swim')]);
		await s.refresh();
		expect(await s.show(ALL_SPORTS)).toMatchObject({
			ok: true,
			value: { cached: true, index: { sport: ALL_SPORTS, fixes: 30 } }
		});
		expect(await s.show('run')).toMatchObject({ ok: true, value: { index: { fixes: 10 } } });
	});

	it('builds no all-sports index without GPS tracks', async () => {
		const s = setup([track('c', 10, 'swim')]);
		expect(await s.refresh()).toEqual(ok({ sports: 0, built: 0 }));
	});

	it('hands the worker the stored lines as read, undecoded', async () => {
		const ride = track('a', 20);
		const s = setup([ride]);
		await s.refresh();
		// Once for rides, once for the all-sports index.
		expect(s.given).toEqual([[ride], [ride]]);
		expect(s.given[0][0].segments[0]).toBe(ride.segments[0]);
	});

	it('rebuilds only the sport whose tracks changed', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run')]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 10, 'run'), track('d', 5)]);
		// The ride index and the all-sports index that holds it; runs stay cached.
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 2 }));
	});

	it('reports a failed build', async () => {
		const failing = RefreshHeatmaps({
			readTracks: async () => [track('a', 5)],
			cache: memoryHeatmapLineRepository(),
			compute: async () => err('The heatmap worker failed.'),
			clock: fixedClock(1)
		});
		expect(await failing()).toEqual({ ok: false, error: 'The heatmap worker failed.' });
	});
});

describe('ShowHeatmapLines', () => {
	it('serves the refreshed index with its bounds without reading a track', async () => {
		const s = setup([track('a', 20)]);
		await s.refresh();
		const before = s.reads();
		const shown = await s.show('ride');
		if (!shown.ok) throw Error(shown.error);
		expect(shown.value).toMatchObject({ cached: true, index: { fixes: 20 } });
		expect(shown.value.bounds?.west).toBeCloseTo(4.35, 5);
		expect(s.reads()).toBe(before);
	});

	it('serves the last refresh until the next one after the tracks changed', async () => {
		const s = setup([track('a', 20)]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 30)]);
		expect(await s.show('ride')).toMatchObject({ ok: true, value: { index: { fixes: 20 } } });
		await s.refresh();
		expect(await s.show('ride')).toMatchObject({ ok: true, value: { index: { fixes: 50 } } });
	});

	it('builds on the spot when nothing is cached, and an empty history has no bounds', async () => {
		const s = setup([]);
		expect(await s.show('ride')).toMatchObject({
			ok: true,
			value: { cached: false, bounds: null, index: { fixes: 0 } }
		});
	});

	it('rebuild drops the cache and builds again', async () => {
		const s = setup([track('a', 20)]);
		await s.refresh();
		expect(await s.rebuild('ride')).toMatchObject({ ok: true, value: { cached: false } });
		// The refresh built rides and all sports; the rebuild only the chosen one.
		expect(s.builds()).toBe(3);
	});
});
