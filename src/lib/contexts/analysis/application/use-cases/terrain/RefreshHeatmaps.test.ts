// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import { memoryHeatmapOverviewRepository } from '../../../domain/memory';
import { createHeatmapOverviewBuilder } from '../../../domain/terrain/heatmap-overview';
import type { HeatmapOverviewCompute } from './GetHeatmapOverview';
import { heatmapsPrepared, RefreshHeatmaps } from './RefreshHeatmaps';

const track = (id: string, points: number, sport = 'ride'): TrackLines => ({
	id,
	sport,
	fixes: points,
	segments: [`line of ${id}`]
});
const trackStarts = { starts: async () => ok(new Map([['a', Date.UTC(2024, 2, 10)]])) };

/** The pure builder stands in for the worker, every track on one short road; calls are kept. */
function setup(initial: TrackLines[]) {
	let tracks = initial;
	let reads = 0;
	const given: { sport: string; tracks: readonly TrackLines[] }[] = [];
	const computeOverview: HeatmapOverviewCompute = async ({ sport, tracks }) => {
		given.push({ sport, tracks });
		const builder = createHeatmapOverviewBuilder({ sport });
		if (!builder.ok) return builder;
		for (const { month } of tracks) builder.value.add({ month, lines: [[50, 4, 50, 4.01]] });
		return ok(builder.value.finish());
	};
	const overviews = memoryHeatmapOverviewRepository();
	return {
		refresh: RefreshHeatmaps({
			readTracks: async () => {
				reads++;
				return tracks;
			},
			clock: fixedClock(Date.UTC(2026, 0, 1)),
			trackStarts,
			overviews,
			computeOverview
		}),
		overviews,
		given,
		reads: () => reads,
		setTracks: (next: TrackLines[]) => (tracks = next)
	};
}

it('counts the maps as prepared only once a whole refresh finished', async () => {
	expect(heatmapsPrepared([])).toBe(false);
	// Cut off halfway, and made by the page before the first refresh.
	expect(heatmapsPrepared(['ride', 'run'])).toBe(false);
	expect(heatmapsPrepared(['all'])).toBe(false);
	const s = setup([track('a', 20)]);
	await s.refresh();
	const sports = await s.overviews.sports();
	expect(sports.ok && heatmapsPrepared(sports.value)).toBe(true);
});

describe('RefreshHeatmaps', () => {
	it('reads the tracks once and builds one map per GPS sport plus all sports, then nothing unchanged', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'curling')]);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 3 }));
		expect(s.reads()).toBe(1);
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 0 }));
		expect(s.given.map(({ sport }) => sport)).toEqual(['ride', 'run', 'all']);
		expect(await s.overviews.latest('ride')).toMatchObject({ value: { firstMonth: 24_290 } });
	});

	it('draws every known GPS sport in the all-sports map, but no unknown sport', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run'), track('c', 10, 'curling')]);
		await s.refresh();
		expect(s.given[2].tracks.map(({ id }) => id)).toEqual(['a', 'b']);
	});

	it('builds nothing without GPS tracks', async () => {
		const s = setup([track('c', 10, 'curling')]);
		expect(await s.refresh()).toEqual(ok({ sports: 0, built: 0 }));
	});

	it('hands the worker the stored lines as read, undecoded', async () => {
		const ride = track('a', 20);
		const s = setup([ride]);
		await s.refresh();
		expect(s.given[0].tracks[0].segments).toBe(ride.segments);
	});

	it('rebuilds only the sport whose tracks changed', async () => {
		const s = setup([track('a', 20), track('b', 10, 'run')]);
		await s.refresh();
		s.setTracks([track('a', 20), track('b', 10, 'run'), track('d', 5)]);
		// The rides and the all-sports map that holds them; runs stay.
		expect(await s.refresh()).toEqual(ok({ sports: 2, built: 2 }));
	});

	it('reports unreadable tracks, unreadable dates and a failed build', async () => {
		const deps = {
			readTracks: async () => [track('a', 5)],
			clock: fixedClock(1),
			trackStarts,
			overviews: memoryHeatmapOverviewRepository(),
			computeOverview: async () => err('The heatmap worker failed.')
		};
		expect(await RefreshHeatmaps(deps)()).toEqual(err('The heatmap worker failed.'));
		const undated = { ...deps, trackStarts: { starts: async () => err('no starts') } };
		expect(await RefreshHeatmaps(undated)()).toEqual(err('no starts'));
		const unread = { ...deps, readTracks: () => Promise.reject(new Error('blocked')) };
		expect(await RefreshHeatmaps(unread)()).toEqual(
			err('Cannot read the saved tracks: Error: blocked')
		);
	});
});
