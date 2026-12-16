// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapLineRepository } from '../../../domain/ports';
import { buildHeatmapLineIndex } from '../../../domain/terrain/heatmap-lines';
import {
	GetHeatmapLines,
	RebuildHeatmapLines,
	ShowHeatmapLines,
	type HeatmapLinesCompute
} from './GetHeatmapLines';
import { RefreshHeatmaps } from './RefreshHeatmaps';

const track = (id: string, points: number, sport = 'ride'): Track => ({
	id,
	sport,
	startedAt: 0,
	status: 'saved',
	segments: [
		{
			points: Array.from({ length: points }, (_, i) => ({
				lat: 50.85,
				lng: 4.35 + i * 0.000114,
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

/** The pure builder stands in for the worker; reads and builds are counted. */
function setup(initial: Track[]) {
	let tracks = initial;
	let reads = 0;
	let builds = 0;
	const compute: HeatmapLinesCompute = async ({ sport, tracks }) => {
		builds++;
		return buildHeatmapLineIndex(
			{ sport },
			tracks.flatMap((t) => t.segments.map((s) => s.points.flatMap((p) => [p.lat, p.lng])))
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
		setTracks: (next: Track[]) => (tracks = next)
	};
}

describe('RefreshHeatmaps', () => {
	it('reads the tracks once and builds one index per GPS sport, then nothing unchanged', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'swim')]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 2 }));
		expect(s.reads()).toBe(1);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 0 }));
		expect(s.builds()).toBe(2);
	});

	it('rebuilds only the sport whose tracks changed', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run')]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 10, 'run'), track('d', 5)]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 1 }));
	});

	it('reports a failed build', async () => {
		const failing = RefreshHeatmaps({
			readTracks: async () => [track('a', 5)],
			cache: memoryHeatmapLineRepository(),
			compute: async () => err('The terrain worker failed.'),
			clock: fixedClock(1)
		});
		expect(await failing()).toEqual({ ok: false, error: 'The terrain worker failed.' });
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
		expect(s.builds()).toBe(2);
	});
});
