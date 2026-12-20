// SPDX-License-Identifier: Apache-2.0
/**
 * Probe for the "same climb listed multiple times" report (Berendries, three entries
 * with 0.8 km/63 m, 0.8 km/59 m and 0.7 km/60 m, each showing "Times climbed: 3").
 *
 * Run from the repo root:
 *   npx vitest run --config proposals/climb-grouping/vitest.probe.config.ts
 *
 * Probe 1 reproduces the overview list projection: three stored ascents of ONE climb
 * group came back as three list entries, each carrying the group's count and best time
 * (phase A fixed this: the overview now collapses to one entry per group; the probe
 * asserts the fixed behavior).
 * Probes 2-4 measure the cross-ride grouping rule (CLIMB_MATCH: the shorter path at
 * least 80% covered inside the longer one, and the longer path either also 80% — the
 * mutual rule — or 75% with a shared end within 30 m) against synthetic Berendries-like
 * geometry (a ~800 m road with gentle curves; not the athlete's actual data): small trim
 * differences group together, lead-ins merge through the mutual rule or the loosened
 * band while a lead-in below the floor splits, and a short climb inside a longer one
 * correctly stays apart (the trade-off any loosening must respect).
 */
import { describe, expect, it } from 'vitest';
import { getClimbs } from '$lib/contexts/analysis/application/queries/climbs';
import { memoryClimbRepository } from '$lib/contexts/analysis/domain/ports';
import type { StoredClimb } from '$lib/contexts/analysis/domain/terrain/rows';
import { createClimbIndex } from '$lib/contexts/analysis/domain/terrain/climbGroups';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/* ------------------------------------------------------------------ *
 * Synthetic geometry: an ~800 m climb road plus a westward approach  *
 * road, sampled every 20 m (the grouping resample step).             *
 * ------------------------------------------------------------------ */

const FOOT: LatLng = { lat: 50.8, lng: 3.76 };
const M_PER_DEG_LAT = 111_132;
const M_PER_DEG_LNG = 111_320 * Math.cos((FOOT.lat * Math.PI) / 180);
const STEP = 20;

type Leg = { bearing: number; lengthM: number };

/** Sample a leg list every `STEP` metres, returning points with cumulative distance. */
function buildPath(start: LatLng, legs: Leg[]): { points: LatLng[]; dist: number[] } {
	const points: LatLng[] = [start];
	const dist: number[] = [0];
	let cur = start;
	let travelled = 0;
	for (const leg of legs) {
		const rad = (leg.bearing * Math.PI) / 180;
		const end = {
			lat: cur.lat + (Math.cos(rad) * leg.lengthM) / M_PER_DEG_LAT,
			lng: cur.lng + (Math.sin(rad) * leg.lengthM) / M_PER_DEG_LNG
		};
		const n = Math.max(1, Math.round(leg.lengthM / STEP));
		for (let i = 1; i <= n; i++) {
			const t = i / n;
			points.push({ lat: cur.lat + (end.lat - cur.lat) * t, lng: cur.lng + (end.lng - cur.lng) * t });
			travelled += leg.lengthM / n;
			dist.push(travelled);
		}
		cur = end;
	}
	return { points, dist };
}

/** The points of `path` between `fromM` and `toM` along it (a detection trim). */
function slice(path: { points: LatLng[]; dist: number[] }, fromM: number, toM: number): LatLng[] {
	return path.points.filter((_, i) => path.dist[i] >= fromM && path.dist[i] <= toM);
}

/** The climb road: 800 m with two gentle bends, like the Berendries screenshots. */
const climbRoad = buildPath(FOOT, [
	{ bearing: 100, lengthM: 300 },
	{ bearing: 115, lengthM: 300 },
	{ bearing: 95, lengthM: 200 }
]);

/** An approach road ending at the foot, `lengthM` long, heading in from the WNW. */
function approachRoad(lengthM: number): LatLng[] {
	const rad = (280 * Math.PI) / 180;
	const start = {
		lat: FOOT.lat + (Math.cos(rad) * lengthM) / M_PER_DEG_LAT,
		lng: FOOT.lng + (Math.sin(rad) * lengthM) / M_PER_DEG_LNG
	};
	const path = buildPath(start, [{ bearing: 100, lengthM }]);
	// Join onto the climb road without duplicating the foot fix.
	return [...path.points, ...climbRoad.points.slice(1)];
}

/* ------------------------------------------------------------------ *
 * Probe 1: the overview lists one entry per ascent, not per group.   *
 * ------------------------------------------------------------------ */

const row = (id: string, trackId: string, groupId: string, lengthM: number, gain: number, avgGrade: number): StoredClimb => ({
	id,
	trackId,
	groupId,
	elapsedMs: 180_000,
	startIdx: 0,
	endIdx: 50,
	startM: 0,
	endM: lengthM,
	lengthM,
	gain,
	loss: 0,
	avgGrade,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.5,
	category: null,
	polyline: [FOOT, { lat: FOOT.lat + 0.001, lng: FOOT.lng + 0.001 }]
});

describe('probe 1: overview list projection', () => {
	it('lists one entry per group (phase A fix; originally reproduced three entries)', async () => {
		// The reported situation: three rides up the same hill, correctly grouped.
		// Before phase A this returned three entries, each with timesClimbed 3.
		const rows = [
			row('t1:0-80', 't1', 'g1', 800, 63, 7.5),
			row('t2:0-80', 't2', 'g1', 800, 59, 7.4),
			row('t3:0-70', 't3', 'g1', 700, 60, 8.1)
		];
		const result = await getClimbs({ climbs: memoryClimbRepository(rows) })();
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		console.log(
			'list entries:',
			result.value.map((entry) => ({
				id: entry.id,
				distanceM: entry.distanceM,
				gainM: entry.gainM,
				timesClimbed: entry.timesClimbed,
				bestTimeMs: entry.bestTimeMs
			}))
		);
		// One entry for the one physical climb, carrying the group aggregates and the
		// representative ascent's (median length, here t1) measured stats.
		expect(result.value).toHaveLength(1);
		expect(result.value[0].timesClimbed).toBe(3);
		expect(result.value[0].groupId).toBe('g1');
	});
});

/* ------------------------------------------------------------------ *
 * Probes 2-4: the cross-ride grouping rule (CLIMB_MATCH).            *
 * ------------------------------------------------------------------ */

describe('probe 2: small trim differences group together', () => {
	it('groups ascents trimmed within ~60 m of each other', () => {
		const index = createClimbIndex();
		const a = slice(climbRoad, 0, 800);
		const b = slice(climbRoad, 40, 780);
		const c = slice(climbRoad, 20, 740);
		index.add({ id: 'A', trackId: 't1', polyline: a });
		const gB = index.group([b], 't2');
		console.log('ascent B (40-780 m) grouping:', gB.groups);
		expect(gB.groups[0]).toEqual({ group: 'A' });
		index.add({ id: 'B', trackId: 't2', groupId: 'A', polyline: b });
		const gC = index.group([c], 't3');
		console.log('ascent C (20-740 m) grouping:', gC.groups);
		expect(gC.groups[0]).toEqual({ group: 'A' });
	});
});

describe('probe 3: lead-ins against the two-clause rule (mutual 80%, or 75% + shared end)', () => {
	it('keeps a 160 m lead-in in the group through the mutual rule', () => {
		const index = createClimbIndex();
		index.add({ id: 'A', trackId: 't1', polyline: slice(climbRoad, 0, 800) });
		const withLeadIn = approachRoad(160);
		const grouping = index.group([withLeadIn], 't2');
		console.log('ascent with 160 m lead-in (960 m total) grouping:', grouping.groups);
		expect(grouping.groups[0]).toEqual({ group: 'A' });
	});

	it('merges a 250 m lead-in through the loosened band: shared top, ~79% covered', () => {
		// Below the 80% mutual share, above the 75% floor, tops within 30 m. Before the
		// band existed this split into its own group (see probe-output.txt history).
		const index = createClimbIndex();
		index.add({ id: 'A', trackId: 't1', polyline: slice(climbRoad, 0, 800) });
		const withLeadIn = approachRoad(250);
		const grouping = index.group([withLeadIn], 't2');
		console.log('ascent with 250 m lead-in (1050 m total) grouping:', grouping.groups);
		expect(grouping.groups[0]).toEqual({ group: 'A' });
	});

	it('splits a 400 m lead-in below the 75% floor even with a shared top', () => {
		const index = createClimbIndex();
		index.add({ id: 'A', trackId: 't1', polyline: slice(climbRoad, 0, 800) });
		const withLeadIn = approachRoad(400);
		const grouping = index.group([withLeadIn], 't2');
		console.log('ascent with 400 m lead-in (1200 m total) grouping:', grouping.groups);
		// Only ~70% of the longer path lies near the stored climb: below the floor.
		expect(grouping.groups[0]).toBeNull();
	});
});

describe('probe 4: the mutual test keeps a short climb out of a longer one', () => {
	it('does not merge a 300 m climb into the 2000 m climb that contains it', () => {
		const long = buildPath(FOOT, [
			{ bearing: 100, lengthM: 700 },
			{ bearing: 115, lengthM: 700 },
			{ bearing: 95, lengthM: 600 }
		]);
		const index = createClimbIndex();
		index.add({ id: 'L', trackId: 't1', polyline: long.points });
		const short = slice(long, 800, 1100);
		const grouping = index.group([short], 't2');
		console.log('300 m climb inside a 2000 m climb grouping:', grouping.groups);
		expect(grouping.groups[0]).toBeNull();
	});
});
