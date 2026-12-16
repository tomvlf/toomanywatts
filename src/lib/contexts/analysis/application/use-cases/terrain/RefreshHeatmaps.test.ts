// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapLineRepository, memoryHeatmapRepository } from '../../../domain/ports';
import { aggregateHeatmap, HEATMAP_RESOLUTIONS } from '../../../domain/terrain/heatmap';
import { buildHeatmapLineIndex } from '../../../domain/terrain/heatmap-lines';
import { GetHeatmap, ShowHeatmap, type HeatmapCompute } from './GetHeatmap';
import { GetHeatmapLines, ShowHeatmapLines, type HeatmapLinesCompute } from './GetHeatmapLines';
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

/** The pure domain builders stand in for the worker; each call is counted. */
function setup(initial: Track[]) {
	let tracks = initial;
	let reads = 0;
	const calls = { cells: 0, lines: 0 };
	const cellsCompute: HeatmapCompute = async ({ sport, resolution, tracks }) => {
		calls.cells++;
		return aggregateHeatmap(
			{ sport, resolution },
			tracks.flatMap((t) => t.segments.flatMap((s) => s.points))
		);
	};
	const linesCompute: HeatmapLinesCompute = async ({ sport, tracks }) => {
		calls.lines++;
		return buildHeatmapLineIndex(
			{ sport },
			tracks.flatMap((t) => t.segments.map((s) => s.points.flatMap((p) => [p.lat, p.lng])))
		);
	};
	const cellsCache = memoryHeatmapRepository();
	const linesCache = memoryHeatmapLineRepository();
	const readTracks = async () => {
		reads++;
		return tracks;
	};
	const clock = fixedClock(1);
	const refresh = RefreshHeatmaps({
		readTracks,
		cells: { cache: cellsCache, compute: cellsCompute },
		lines: { cache: linesCache, compute: linesCompute },
		clock
	});
	const showCells = ShowHeatmap({
		cache: cellsCache,
		build: GetHeatmap({ readTracks, cache: cellsCache, compute: cellsCompute, clock })
	});
	const showLines = ShowHeatmapLines({
		cache: linesCache,
		build: GetHeatmapLines({ readTracks, cache: linesCache, compute: linesCompute, clock })
	});
	return {
		refresh,
		showCells,
		showLines,
		calls,
		reads: () => reads,
		setTracks: (next: Track[]) => (tracks = next),
		linesCache
	};
}

describe('RefreshHeatmaps', () => {
	it('reads the tracks once and builds every resolution and the lines per GPS sport', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'swim')]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 2 * (HEATMAP_RESOLUTIONS.length + 1) }));
		expect(s.reads()).toBe(1);
		expect(s.calls).toEqual({ cells: 2 * HEATMAP_RESOLUTIONS.length, lines: 2 });

		// Nothing changed: the next refresh builds nothing.
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 0 }));
		expect(s.calls).toEqual({ cells: 2 * HEATMAP_RESOLUTIONS.length, lines: 2 });
	});

	it('rebuilds only the sport whose tracks changed', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run')]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 10, 'run'), track('d', 5)]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: HEATMAP_RESOLUTIONS.length + 1 }));
	});

	it('reports a failed build', async () => {
		const failing = RefreshHeatmaps({
			readTracks: async () => [track('a', 5)],
			cells: { cache: memoryHeatmapRepository(), compute: async () => err('The terrain worker failed.') },
			lines: {
				cache: memoryHeatmapLineRepository(),
				compute: async () => err('unused')
			},
			clock: fixedClock(1)
		});
		expect(await failing()).toEqual({ ok: false, error: 'The terrain worker failed.' });
	});
});

describe('ShowHeatmap and ShowHeatmapLines', () => {
	it('serve the refreshed caches without reading a single track', async () => {
		const s = setup([track('a', 20)]);
		await s.refresh();
		const before = s.reads();
		const cells = await s.showCells({ sport: 'ride', resolution: 0.01 });
		const lines = await s.showLines('ride');
		expect(cells).toMatchObject({ ok: true, value: { cached: true, totalPoints: 20 } });
		expect(lines).toMatchObject({ ok: true, value: { cached: true, index: { fixes: 20 } } });
		expect(s.reads()).toBe(before);
	});

	it('serve the last refresh even after the tracks changed, until the next refresh', async () => {
		const s = setup([track('a', 20)]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 30)]);
		expect(await s.showLines('ride')).toMatchObject({ ok: true, value: { index: { fixes: 20 } } });
		await s.refresh();
		expect(await s.showLines('ride')).toMatchObject({ ok: true, value: { index: { fixes: 50 } } });
	});

	it('build on the spot when nothing is cached yet', async () => {
		const s = setup([track('a', 20)]);
		expect(await s.linesCache.hasAny()).toEqual(ok(false));
		expect(await s.showLines('ride')).toMatchObject({ ok: true, value: { cached: false } });
		expect(await s.showCells({ sport: 'ride', resolution: 0.02 })).toMatchObject({
			ok: true,
			value: { cached: false }
		});
		expect(await s.linesCache.hasAny()).toEqual(ok(true));
	});
});
