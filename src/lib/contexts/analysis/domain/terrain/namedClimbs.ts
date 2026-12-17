// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { TerrainPoint } from './climbs';
import { haversineMetres, pointToSegmentMetres } from './geo';
import { segmentSpans, type SegmentSpan } from './segments';

/**
 * A named climb's geometry as matching needs it: ordered checkpoints from the foot
 * (first) to the top (last), and the published road length between them. Names, sides
 * and published stats live with the catalog; matching only needs where the road goes.
 */
export type NamedClimbGeometry = Readonly<{
	id: ID;
	checkpoints: readonly LatLng[];
	lengthM: number;
}>;

export type NamedClimbMatchOptions = Readonly<{
	/** A checkpoint counts as passed when the track comes this close to it, in metres. */
	radiusM: number;
	/** Ridden foot-to-top distance bounds, as shares of the published length. */
	minLengthRatio: number;
	maxLengthRatio: number;
	/** Share of the intermediate checkpoints that may be missed; foot and top never may. */
	maxMissedShare: number;
}>;

/**
 * Defaults, calibrated on real rides (plan step 2.3, `namedClimbs.archive.test.ts`).
 * 50 m tolerates GPS drift and checkpoints traced on the road's centre line: 40-60 m
 * found the same ascents, 30 m missed tops logged 50 m off, 75 m let a partial ascent
 * in. The length bounds match the segment completion tolerance (1.25) and allow a trace
 * a fifth shorter than the published length; real ascents fell between 0.92 and 1.04.
 */
export const NAMED_CLIMB_MATCH: NamedClimbMatchOptions = Object.freeze({
	radiusM: 50,
	minLengthRatio: 0.8,
	maxLengthRatio: 1.25,
	maxMissedShare: 0.1
});

/** One ride's pass over a named climb, foot to top, in the climb's own direction. */
export type NamedClimbAttempt = Readonly<{
	namedClimbId: ID;
	/** Inclusive fix indexes in the analyzed point stream: closest approach to foot and top. */
	startIdx: number;
	endIdx: number;
	/** Ridden surface distance between those fixes, in metres. */
	distanceM: number;
	/** Top fix altitude minus foot fix altitude; null when either fix has no altitude. */
	riseM: number | null;
	/** Share of the checkpoints the ride passed, foot and top included. */
	coverage: number;
}>;

/** A catalog entry sent to the worker; it never leaves the browser. */
export type NamedClimbCatalogSync = Readonly<{
	kind: 'named-sync';
	add: readonly NamedClimbGeometry[];
	remove: readonly ID[];
}>;

/** Match a track against the catalog entries already synced into the worker. */
export type NamedClimbMatchRequest = Readonly<{
	kind: 'match-named';
	points: readonly (TerrainPoint | null)[];
}>;

type Box = Readonly<{ minLat: number; maxLat: number; minLng: number; maxLng: number }>;

const RADIANS = Math.PI / 180;
const METRES_PER_DEGREE = RADIANS * 6_371_000;
/** Margin over the planar reach, covering the haversine path of zero-length legs. */
const INDEX_SAFETY = 1.01;
/** A leg spanning more grid cells than this is offered to every query instead. */
const MAX_LEG_CELLS = 4096;

function boxOf(points: readonly LatLng[]): Box {
	let minLat = Infinity;
	let maxLat = -Infinity;
	let minLng = Infinity;
	let maxLng = -Infinity;
	for (const { lat, lng } of points) {
		minLat = Math.min(minLat, lat);
		maxLat = Math.max(maxLat, lat);
		minLng = Math.min(minLng, lng);
		maxLng = Math.max(maxLng, lng);
	}
	return { minLat, maxLat, minLng, maxLng };
}

function boxesNear(a: Box, b: Box, reachM: number): boolean {
	const dLat = (reachM * INDEX_SAFETY) / METRES_PER_DEGREE;
	const cos = Math.max(Math.cos(Math.max(Math.abs(a.minLat), Math.abs(a.maxLat)) * RADIANS), 1e-3);
	const dLng = dLat / cos;
	return (
		a.minLat - dLat <= b.maxLat &&
		b.minLat - dLat <= a.maxLat &&
		a.minLng - dLng <= b.maxLng &&
		b.minLng - dLng <= a.maxLng
	);
}

/**
 * The legs of one uninterrupted span (leg `j` runs from fix `j - 1` to fix `j`) on a grid,
 * so that a checkpoint is measured only against legs whose box, widened by the reach,
 * holds it. No leg within reach is skipped, so results equal a scan of every leg.
 */
type SpanLegs = Readonly<{
	/** Leg indexes within `reachM` of the point, ascending, with their distances. */
	within(point: LatLng): readonly Readonly<{ leg: number; distanceM: number }>[];
}>;

/** Exported for its equivalence test against a scan of every leg. */
export function indexSpanLegs(
	points: readonly (TerrainPoint | null)[],
	span: SegmentSpan,
	reachM: number
): SpanLegs {
	const cellLat = Math.max(reachM, 1) / METRES_PER_DEGREE;
	const first = points[span.start] as TerrainPoint;
	const cellLng = cellLat / Math.max(Math.cos(first.lat * RADIANS), 0.01);
	const cells = new Map<number, number[]>();
	const everywhere: number[] = [];
	const key = (x: number, y: number) => x * 4_194_304 + y;
	for (let j = span.start + 1; j <= span.end; j++) {
		const a = points[j - 1] as TerrainPoint;
		const b = points[j] as TerrainPoint;
		// pointToSegmentMetres scales longitude by the cosine at the leg start only.
		const cos = Math.cos(a.lat * RADIANS);
		if (cos < 1e-3) {
			everywhere.push(j);
			continue;
		}
		const dLat = (reachM * INDEX_SAFETY) / METRES_PER_DEGREE;
		const dLng = dLat / cos;
		const x0 = Math.floor((Math.min(a.lng, b.lng) - dLng) / cellLng);
		const x1 = Math.floor((Math.max(a.lng, b.lng) + dLng) / cellLng);
		const y0 = Math.floor((Math.min(a.lat, b.lat) - dLat) / cellLat);
		const y1 = Math.floor((Math.max(a.lat, b.lat) + dLat) / cellLat);
		if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAX_LEG_CELLS) {
			everywhere.push(j);
			continue;
		}
		for (let x = x0; x <= x1; x++)
			for (let y = y0; y <= y1; y++) {
				const cell = cells.get(key(x, y));
				if (cell) cell.push(j);
				else cells.set(key(x, y), [j]);
			}
	}
	return {
		within(point) {
			const near = cells.get(key(Math.floor(point.lng / cellLng), Math.floor(point.lat / cellLat)));
			const found: { leg: number; distanceM: number }[] = [];
			for (const list of [near ?? [], everywhere])
				for (const leg of list) {
					const distanceM = pointToSegmentMetres(
						point,
						points[leg - 1] as TerrainPoint,
						points[leg] as TerrainPoint
					);
					if (distanceM <= reachM) found.push({ leg, distanceM });
				}
			return found.sort((x, y) => x.leg - y.leg);
		}
	};
}

/**
 * One approach per continuous visit inside the checkpoint radius. Normally use the
 * closest leg; the foot fallback uses the final local approach so a nearby warm-up
 * cannot permanently anchor the start to an earlier, closer fix.
 */
function visits(
	hits: readonly Readonly<{ leg: number; distanceM: number }>[],
	lastApproach = false
): Readonly<{ leg: number; distanceM: number; lastLeg: number }>[] {
	const out: { leg: number; distanceM: number; lastLeg: number }[] = [];
	for (const [index, hit] of hits.entries()) {
		const current = out[out.length - 1];
		if (current && hit.leg === current.lastLeg + 1) {
			current.lastLeg = hit.leg;
			if (
				hit.distanceM < current.distanceM ||
				(lastApproach &&
					(hit.distanceM === current.distanceM || hit.distanceM < hits[index - 1].distanceM))
			) {
				current.leg = hit.leg;
				current.distanceM = hit.distanceM;
			}
		} else out.push({ ...hit, lastLeg: hit.leg });
	}
	return out;
}

/** The fix of leg `leg` (from `leg - 1` to `leg`) nearer to the checkpoint. */
function nearerFix(points: readonly (TerrainPoint | null)[], leg: number, checkpoint: LatLng) {
	const a = points[leg - 1] as TerrainPoint;
	const b = points[leg] as TerrainPoint;
	return haversineMetres(a, checkpoint) <= haversineMetres(b, checkpoint) ? leg - 1 : leg;
}

const usable = (climb: NamedClimbGeometry) =>
	climb.checkpoints.length >= 2 && Number.isFinite(climb.lengthM) && climb.lengthM > 0;

function matchInSpan(
	points: readonly (TerrainPoint | null)[],
	span: SegmentSpan,
	along: Float64Array,
	legs: SpanLegs,
	climb: NamedClimbGeometry,
	options: NamedClimbMatchOptions
): NamedClimbAttempt[] {
	const { checkpoints, lengthM } = climb;
	const reach = options.radiusM;
	const last = checkpoints.length - 1;
	const allowedMisses = Math.floor(options.maxMissedShare * Math.max(0, last - 1));
	// A checkpoint is passed up to `reach` before or after it at either end.
	const longest = options.maxLengthRatio * lengthM + 2 * reach;
	const shortest = Math.max(0, options.minLengthRatio * lengthM - 2 * reach);
	const at = (index: number) => along[index - span.start];
	const hitsOf = checkpoints.map((checkpoint) => legs.within(checkpoint));
	const attempts: NamedClimbAttempt[] = [];
	const feet = visits(hitsOf[0]);
	const finalApproaches = visits(hitsOf[0], true);
	const matchFrom = (foot: (typeof feet)[number]) => {
		const limit = at(nearerFix(points, foot.leg, checkpoints[0])) + longest;
		let cursor = foot.leg;
		let firstPassed = Infinity;
		let missed = 0;
		let passed = 1;
		for (let k = 1; k < last && missed <= allowedMisses; k++) {
			const next = hitsOf[k].find(({ leg }) => leg >= cursor);
			if (next && at(next.leg - 1) <= limit) {
				cursor = next.leg;
				firstPassed = Math.min(firstPassed, next.leg);
				passed++;
			} else missed++;
		}
		if (missed > allowedMisses) return null;
		const top = visits(hitsOf[last].filter(({ leg }) => leg >= cursor)).find(
			({ leg }) => at(leg - 1) <= limit
		);
		if (!top) return null;
		// A rider who rolled back below the foot and set off again starts at the last foot pass.
		const restart = feet.filter(
			({ leg }) => leg > foot.leg && leg < Math.min(firstPassed, top.leg)
		);
		const start = restart.length ? restart[restart.length - 1] : foot;
		const startIdx = nearerFix(points, start.leg, checkpoints[0]);
		const endIdx = nearerFix(points, top.leg, checkpoints[last]);
		const distanceM = at(endIdx) - at(startIdx);
		if (endIdx <= startIdx || distanceM < shortest || distanceM > longest) return null;
		const from = points[startIdx]?.elevation;
		const to = points[endIdx]?.elevation;
		return {
			attempt: {
				namedClimbId: climb.id,
				startIdx,
				endIdx,
				distanceM,
				riseM:
					from != null && to != null && Number.isFinite(from) && Number.isFinite(to)
						? to - from
						: null,
				coverage: (passed + 1) / checkpoints.length
			},
			resumeAfter: top.lastLeg
		};
	};
	let resumeAfter = -1;
	for (const [index, foot] of feet.entries()) {
		if (foot.leg <= resumeAfter) continue;
		let found = matchFrom(foot);
		// Preserve already valid attempts, including their closest-fix timing. Retry
		// only a rejected start, under exactly the same order, span and length rules.
		const finalApproach = finalApproaches[index];
		if (!found && finalApproach.leg > foot.leg) found = matchFrom(finalApproach);
		if (!found) continue;
		attempts.push(found.attempt);
		// A repeat of the climb starts after this attempt's top.
		resumeAfter = found.resumeAfter;
	}
	return attempts;
}

/**
 * Find every pass over the given named climbs in one point stream (nulls separate
 * uninterrupted spans). A pass starts at the closest approach to the foot, passes the
 * intermediate checkpoints in order (missing at most `maxMissedShare` of them) and ends
 * at the closest approach to the top, all inside one span and within the length bounds.
 * If the closest foot pass cannot complete an ascent, retry the final local approach
 * inside that same foot visit, excluding a preceding warm-up without relaxing bounds.
 * Order makes it directional: a descent meets the checkpoints top first and never
 * matches. Each repeat of a climb is its own attempt. Matching is geometric, so a track
 * without altitude still matches, with `riseM` null; time stays with the caller's fixes.
 */
export function matchNamedClimbs(
	points: readonly (TerrainPoint | null)[],
	climbs: readonly NamedClimbGeometry[],
	overrides: Partial<NamedClimbMatchOptions> = {}
): NamedClimbAttempt[] {
	const options: NamedClimbMatchOptions = { ...NAMED_CLIMB_MATCH, ...overrides };
	const candidates = climbs
		.filter(usable)
		.map((climb) => ({ climb, box: boxOf(climb.checkpoints) }));
	if (!candidates.length) return [];
	const attempts: NamedClimbAttempt[] = [];
	for (const span of segmentSpans(points)) {
		const fixes = points.slice(span.start, span.end + 1) as TerrainPoint[];
		const spanBox = boxOf(fixes);
		const near = candidates.filter(({ box }) => boxesNear(box, spanBox, options.radiusM));
		if (!near.length) continue;
		const along = new Float64Array(fixes.length);
		for (let i = 1; i < fixes.length; i++)
			along[i] = along[i - 1] + haversineMetres(fixes[i - 1], fixes[i]);
		const legs = indexSpanLegs(points, span, options.radiusM);
		for (const { climb } of near)
			attempts.push(...matchInSpan(points, span, along, legs, climb, options));
	}
	return attempts.sort(
		(a, b) => a.startIdx - b.startIdx || (a.namedClimbId < b.namedClimbId ? -1 : 1)
	);
}
