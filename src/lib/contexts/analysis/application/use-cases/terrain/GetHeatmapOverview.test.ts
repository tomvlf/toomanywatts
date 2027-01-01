// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, ok, type Result } from '$lib/shared-kernel/types';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapOverviewRepository } from '../../../domain/memory';
import {
	createHeatmapOverviewBuilder,
	type HeatmapMaps
} from '../../../domain/terrain/heatmap-overview';
import {
	BuildHeatmapOverview,
	GetHeatmapOverview,
	monthOfStart,
	type DatedTrackLines
} from './GetHeatmapOverview';

const NOW = Date.UTC(2026, 11, 24, 12);
const track = (id: string, sport = 'ride', fixes = 20): TrackLines => ({
	id,
	sport,
	fixes,
	segments: []
});

/** The pure builder in place of the worker, one short road per track. */
function setup(initial: Record<string, number>, sports: Record<string, string> = {}) {
	let starts = new Map(Object.entries(initial));
	let tracks = Object.keys(initial).map((id) => track(id, sports[id]));
	const given: (readonly DatedTrackLines[])[] = [];
	const calls: string[] = [];
	const overviews = memoryHeatmapOverviewRepository();
	const build = BuildHeatmapOverview({
		overviews,
		clock: fixedClock(NOW),
		compute: async ({ sport, tracks }): Promise<Result<HeatmapMaps>> => {
			given.push(tracks);
			const builder = createHeatmapOverviewBuilder({ sport });
			if (!builder.ok) return builder;
			for (const { month } of tracks) {
				const added = builder.value.add({ month, lines: [[50, 4, 50, 4.01]] });
				if (!added.ok) return added;
			}
			return ok(builder.value.finish());
		}
	});
	const get = GetHeatmapOverview({
		overviews,
		build,
		settled: async () => void calls.push('settled'),
		readTracks: async () => {
			calls.push('tracks');
			return tracks;
		},
		trackStarts: { starts: async () => ok(starts) }
	});
	return {
		get,
		build: (sport = 'ride') => build({ sport, tracks, starts }),
		overviews,
		given,
		calls,
		set: (next: Record<string, number>) => {
			starts = new Map(Object.entries(next));
			tracks = Object.keys(next).map((id) => track(id, sports[id]));
		}
	};
}

describe('monthOfStart', () => {
	it('counts months on the athlete own clock', () => {
		const lastNight = new Date(2025, 11, 31, 23, 30).getTime();
		expect(monthOfStart(lastNight, NOW)).toBe(2025 * 12 + 11);
		expect(monthOfStart(new Date(2026, 0, 1, 0, 30).getTime(), NOW)).toBe(2026 * 12);
	});

	it('takes no date from a missing, reset or future clock', () => {
		expect(monthOfStart(undefined, NOW)).toBeNull();
		expect(monthOfStart(0, NOW)).toBeNull();
		expect(monthOfStart(Date.UTC(1989, 11, 31), NOW)).toBeNull();
		expect(monthOfStart(NOW + 3 * 86_400_000, NOW)).toBeNull();
		expect(monthOfStart(Number.NaN, NOW)).toBeNull();
	});
});

describe('BuildHeatmapOverview', () => {
	it('hands over one sport, oldest first and undated last', async () => {
		const s = setup(
			{
				b: Date.UTC(2025, 5, 2),
				none: 0,
				a: Date.UTC(2024, 2, 1),
				run: Date.UTC(2024, 1, 1),
				c: Date.UTC(2025, 5, 9)
			},
			{ run: 'run' }
		);
		expect(await s.build()).toEqual(ok({ built: true }));
		expect(s.given[0].map(({ id }) => id)).toEqual(['a', 'b', 'c', 'none']);
		expect(s.given[0].map(({ month }) => month)).toEqual([24_290, 24_305, 24_305, null]);
		await s.build('all');
		expect(s.given[1].map(({ id }) => id)).toEqual(['run', 'a', 'b', 'c', 'none']);
	});

	it('leaves an unchanged history alone and rebuilds when a date moves to another month', async () => {
		const s = setup({ a: Date.UTC(2024, 2, 10) });
		await s.build();
		expect(await s.build()).toEqual(ok({ built: false }));
		s.set({ a: Date.UTC(2024, 3, 10) });
		expect(await s.build()).toEqual(ok({ built: true }));
		expect(s.overviews.rows()).toHaveLength(1);
		expect(s.overviews.rows()[0]).toMatchObject({ firstMonth: 24_291, builtAt: NOW });
	});

	it('stores the street detail under the overview it belongs to', async () => {
		const s = setup({ a: Date.UTC(2024, 2, 10) });
		await s.build();
		const [{ id, pieces }] = s.overviews.rows();
		expect(pieces).toHaveLength(1);
		const detail = await s.overviews.detail(id, pieces[0]);
		expect(detail).toMatchObject({ ok: true, value: { piece: pieces[0] } });
		s.set({ a: Date.UTC(2024, 2, 10), b: Date.UTC(2024, 5, 10) });
		await s.build();
		// The page still holds the old overview: its detail is gone, not mixed with the new.
		expect(await s.overviews.detail(id, pieces[0])).toEqual(ok(null));
	});

	it('reports a failed worker and stores nothing', async () => {
		for (const compute of [
			async () => err('The heatmap worker failed.'),
			async () => Promise.reject(new Error('gone'))
		]) {
			const overviews = memoryHeatmapOverviewRepository();
			const build = BuildHeatmapOverview({ overviews, compute, clock: fixedClock(NOW) });
			const built = await build({ sport: 'ride', tracks: [track('a')], starts: new Map() });
			expect(built).toMatchObject({ ok: false, error: /The heatmap worker failed/ });
			expect(overviews.rows()).toEqual([]);
		}
	});
});

describe('GetHeatmapOverview', () => {
	it('serves the stored overview at once: no refresh awaited, no track read', async () => {
		const s = setup({ a: Date.UTC(2024, 2, 10) });
		await s.build();
		s.set({ a: Date.UTC(2024, 2, 10), b: Date.UTC(2024, 5, 10) });
		expect(await s.get('ride')).toMatchObject({ ok: true, value: { months: 1 } });
		expect(s.calls).toEqual([]);
	});

	it('waits for the running refresh and builds only when there is still none', async () => {
		const s = setup({ a: Date.UTC(2024, 2, 10) });
		expect(await s.get('ride')).toMatchObject({ ok: true, value: { months: 1 } });
		expect(s.calls).toEqual(['settled', 'tracks']);
		expect(s.given).toHaveLength(1);
	});

	it('gives an honest empty overview without tracks, and replaces it later', async () => {
		const s = setup({});
		expect(await s.get('ride')).toMatchObject({ ok: true, value: { all: null, months: 0 } });
		s.set({ a: Date.UTC(2024, 2, 10) });
		await s.build();
		expect(await s.get('ride')).toMatchObject({ ok: true, value: { months: 1 } });
	});

	it('reports unreadable tracks instead of an empty map', async () => {
		const overviews = memoryHeatmapOverviewRepository();
		const deps = {
			overviews,
			settled: async () => {},
			build: async () => ok({ built: true }),
			trackStarts: { starts: async () => ok(new Map()) }
		};
		const unreadable = GetHeatmapOverview({
			...deps,
			readTracks: () => Promise.reject(new Error('blocked'))
		});
		expect(await unreadable('ride')).toEqual(err('Cannot read the saved tracks: Error: blocked'));
		const undated = GetHeatmapOverview({
			...deps,
			readTracks: async () => [],
			trackStarts: { starts: async () => err('no starts') }
		});
		expect(await undated('ride')).toEqual(err('no starts'));
		const lost = GetHeatmapOverview({ ...deps, readTracks: async () => [] });
		expect(await lost('ride')).toMatchObject({ ok: false });
	});
});
