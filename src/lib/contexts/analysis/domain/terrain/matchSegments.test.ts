// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { MATCH_DEFAULTS, matchSegments } from './matchSegments';
import { eastDegrees, trackAlongLatitude } from './__fixtures__/tracks';
import { indexPath, pointToPolylineMetres } from './geo';
import type { LatLng } from '$lib/shared-kernel/value-objects';

const kilometre = trackAlongLatitude({ spacingM: 10, count: 101, elevation: () => 0 }).map(
	({ lat, lng }) => ({ lat, lng })
);

describe('matchSegments', () => {
	it('matches an identical ride and a ride done in the opposite direction', () => {
		const known = [{ id: 'seg-1', points: kilometre }];
		expect(matchSegments(kilometre, known)).toEqual([{ id: 'seg-1', coverage: 1, hausdorffM: 0 }]);
		const reversed = [...kilometre].reverse();
		expect(matchSegments(reversed, known)[0].coverage).toBe(1);
	});

	it('matches a parallel ride within the threshold and rejects one too far away', () => {
		const offset10 = kilometre.map((p) => ({ ...p, lng: eastDegrees(10) }));
		const offset100 = kilometre.map((p) => ({ ...p, lng: eastDegrees(100) }));
		const known = [{ id: 'seg-1', points: kilometre }];
		const near = matchSegments(offset10, known);
		expect(near).toHaveLength(1);
		expect(near[0].coverage).toBe(1);
		expect(near[0].hausdorffM).toBeLessThanOrEqual(11);
		expect(matchSegments(offset100, known)).toEqual([]);
	});

	it('measures north-south offsets in full at high latitude', () => {
		// An east-west kilometre at 51°N, and a parallel road 40 m north of it: 40 m apart,
		// beyond the 30 m threshold, however much longitude degrees shrink up there.
		const lat = 51;
		const metre = 1 / ((Math.PI * 6_371_000) / 180);
		const scale = 1 / Math.cos((lat * Math.PI) / 180);
		const road = Array.from({ length: 101 }, (_, i) => ({ lat, lng: 4 + i * 10 * metre * scale }));
		const shifted = (metres: number) => road.map((p) => ({ ...p, lat: p.lat + metres * metre }));
		const known = [{ id: 'seg-1', points: road }];
		expect(matchSegments(shifted(40), known)).toEqual([]);
		const near = matchSegments(shifted(20), known);
		expect(near).toHaveLength(1);
		expect(near[0].hausdorffM).toBeCloseTo(20, 1);
	});

	it('rejects partial overlaps even when every covered point is close', () => {
		// Only the first 450 m of the kilometre segment was ridden on this pass.
		const partial = kilometre.slice(0, 45);
		const known = [{ id: 'seg-1', points: kilometre }];
		expect(matchSegments(partial, known)).toEqual([]);
		// With a lowered bar the same ride matches: the threshold is the caller's call.
		expect(matchSegments(partial, known, { minOverlap: 0.4 })).toHaveLength(1);
	});

	it('matches a longer ride that covers the segment and continues past it', () => {
		const known = [{ id: 'seg-1', points: kilometre }];
		const longer = [
			...trackAlongLatitude({ spacingM: 10, count: 51, elevation: () => 0, lat: -0.005 }).map(
				({ lat, lng }) => ({ lat, lng })
			),
			...kilometre
		];
		const matches = matchSegments(longer, known);
		expect(matches).toHaveLength(1);
		expect(matches[0].coverage).toBe(1);
	});

	it('ignores degenerate known segments and reports the defaults', () => {
		expect(
			matchSegments(kilometre, [
				{ id: 'dot', points: [{ lat: 0, lng: 0 }] },
				{ id: 'empty', points: [] }
			])
		).toEqual([]);
		expect(MATCH_DEFAULTS).toEqual({ thresholdM: 30, minOverlap: 0.9 });
	});
});

/** The full scan the indexed matcher replaced: every point against every candidate leg. */
function referenceMatches(
	candidate: readonly LatLng[],
	known: readonly { id: string; points: readonly LatLng[] }[],
	thresholdM = MATCH_DEFAULTS.thresholdM,
	minOverlap = MATCH_DEFAULTS.minOverlap
) {
	return known.flatMap((segment) => {
		if (segment.points.length < 2) return [];
		let covered = 0;
		let worst = 0;
		for (const point of segment.points) {
			const distance = pointToPolylineMetres(point, candidate);
			if (distance <= thresholdM) {
				covered++;
				worst = Math.max(worst, distance);
			}
		}
		const coverage = covered / segment.points.length;
		return coverage >= minOverlap ? [{ id: segment.id, coverage, hausdorffM: worst }] : [];
	});
}

/** Deterministic pseudo-random numbers, so a failure always reproduces. */
function seeded(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** A wandering path: mostly ~1 Hz steps, sometimes a long sparse leg. */
function walk(random: () => number, start: LatLng, count: number): LatLng[] {
	const points = [start];
	for (let i = 1; i < count; i++) {
		const step = random() < 0.05 ? 0.01 : 0.00008;
		const previous = points[i - 1];
		points.push({
			lat: Math.max(-89.99, Math.min(89.99, previous.lat + (random() - 0.5) * step)),
			lng: previous.lng + (random() - 0.5) * step
		});
	}
	return points;
}

describe('indexed matching', () => {
	it('finds exactly the matches, coverage and distances of the full scan', () => {
		const random = seeded(20261213);
		for (const lat of [0, 51.05, -33.9, 69.6, 89.95]) {
			for (let round = 0; round < 12; round++) {
				const start = { lat, lng: 4 + random() };
				const candidate = walk(random, start, 1 + Math.floor(random() * 400));
				const known = Array.from({ length: 8 }, (_, i) => {
					// Some segments are noisy copies of a stretch of the candidate, some wander.
					const from = Math.floor(random() * candidate.length);
					const copy = candidate.slice(from, from + 2 + Math.floor(random() * 120));
					const jitter = (i % 3) * 0.0001;
					const points =
						i % 2
							? copy.map((p) => ({ lat: p.lat + (random() - 0.5) * jitter, lng: p.lng + jitter }))
							: walk(random, candidate[from], 2 + Math.floor(random() * 60));
					return { id: `seg-${i}`, points };
				});
				for (const options of [{}, { minOverlap: 0.5 }, { thresholdM: 5, minOverlap: 1 }]) {
					expect(matchSegments(candidate, known, options)).toEqual(
						referenceMatches(candidate, known, options.thresholdM, options.minOverlap)
					);
				}
			}
		}
	});

	it('keeps the reference distance for every point within reach of the path', () => {
		const random = seeded(7);
		const path = walk(random, { lat: 51, lng: 4 }, 300);
		const index = indexPath(path, 30);
		for (let i = 0; i < 2000; i++) {
			const anchor = path[Math.floor(random() * path.length)];
			const point = {
				lat: anchor.lat + (random() - 0.5) * 0.001,
				lng: anchor.lng + (random() - 0.5) * 0.001
			};
			const reference = pointToPolylineMetres(point, path);
			const indexed = index.distanceWithin(point);
			if (reference <= 30) expect(indexed).toBe(reference);
			else expect(indexed).toBeGreaterThan(30);
		}
		expect(indexPath([], 30).distanceWithin({ lat: 0, lng: 0 })).toBe(Infinity);
	});

	it('never matches when the required share is out of reach', () => {
		const known = [{ id: 'seg-1', points: kilometre }];
		expect(matchSegments(kilometre, known, { minOverlap: 1.5 })).toEqual([]);
		expect(matchSegments(kilometre, known, { minOverlap: 0 })).toHaveLength(1);
		expect(matchSegments([], known, { minOverlap: 0 })).toEqual(referenceMatches([], known, 30, 0));
	});
});
