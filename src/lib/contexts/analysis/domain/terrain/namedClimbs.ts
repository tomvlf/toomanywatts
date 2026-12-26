// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds out whether a ride went up a known climb, from its foot to its top.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { TerrainPoint } from './climbs';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { pointToSegmentMetres } from './geo';

/** Inclusive start and end indexes in the fixes being matched. */
type Span = Readonly<{ start: number; end: number }>;

/**
 * A named climb's geometry as matching needs it: ordered checkpoints from the foot
 * (first) to the top (last), and the published road length between them. Names, sides
 * and published stats live with the catalog; matching only needs where the road goes.
 */
export type NamedClimbGeometry = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** Points along the road, from foot to top. */
	checkpoints: readonly LatLng[];
	/** Its length, in metres. */
	lengthM: number;
}>;

/**
 * How closely a ride must follow a named climb, checkpoint by checkpoint, to count as an attempt.
 */
export type NamedClimbMatchOptions = Readonly<{
	/** A checkpoint counts as passed when the track comes this close to it, in metres. */
	radiusM: number;
	/** Ridden foot-to-top distance bounds, as shares of the published length. */
	minLengthRatio: number;
	/** The longest the ridden distance may be, as a part of the published length. */
	maxLengthRatio: number;
	/** Share of the intermediate checkpoints that may be missed; foot and top never may. */
	maxMissedShare: number;
	/**
	 * A ride may join the climb at a checkpoint at most this share of the climb (and at
	 * most `maxJoinM`) above the foot, as from a side street in the foot's village.
	 */
	maxJoinShare: number;
	/** A late start may be at most this many metres above the foot. */
	maxJoinM: number;
	/**
	 * Standing within `waitM` metres of the foot or top for more than `waitMs` is waiting,
	 * not climbing: the pass then starts on leaving the foot, or ends on reaching the top.
	 */
	waitM: number;
	/** Standing longer than this is waiting, in milliseconds. */
	waitMs: number;
}>;

/**
 * Defaults, calibrated on real rides (plan step 2.3, `namedClimbs.archive.test.ts`).
 * The late join (10%, at most 1 km) and bridging a GPS gap no wider than the radius
 * were chosen by the athlete after the calibration found real ascents that missed the
 * catalog foot by about 560 m (of 8.3 and 12.1 km) or lost the fix for 20 s mid-climb.
 * 50 m tolerates GPS drift and checkpoints traced on the road's centre line: 40-60 m
 * found the same ascents, 30 m missed tops logged 50 m off, 75 m let a partial ascent
 * in. The length bounds match the segment completion tolerance (1.25) and allow a trace
 * a fifth shorter than the published length; real ascents fell between 0.92 and 1.04.
 */
export const NAMED_CLIMB_MATCH: NamedClimbMatchOptions = Object.freeze({
	radiusM: 50,
	minLengthRatio: 0.8,
	maxLengthRatio: 1.25,
	maxMissedShare: 0.1,
	maxJoinShare: 0.1,
	maxJoinM: 1000,
	waitM: 15,
	waitMs: 20_000
});

/** One ride's pass over a named climb, foot to top, in the climb's own direction. */
export type NamedClimbAttempt = Readonly<{
	/** The climb that was ridden. */
	namedClimbId: ID;
	/** Inclusive fix indexes in the analyzed point stream: closest approach to foot and top. */
	startIdx: number;
	/** The last point of the climb on the track. */
	endIdx: number;
	/** Ridden surface distance between those fixes, in metres. */
	distanceM: number;
	/** Top fix altitude minus foot fix altitude; null when either fix has no altitude. */
	riseM: number | null;
	/** Share of the checkpoints the ride passed, foot and top included. */
	coverage: number;
	/**
	 * How far above the foot the ride joined, in metres of the published length: 0 for
	 * a full ascent from the foot. A late join's time is not comparable with a full one.
	 */
	joinedM: number;
}>;

/** A catalog entry sent to the worker; it never leaves the browser. */
export type NamedClimbCatalogSync = Readonly<{
	/** What is sent: a change to the known climbs. */
	kind: 'named-sync';
	/** Climbs to add. */
	add: readonly NamedClimbGeometry[];
	/** Climbs to forget. */
	remove: readonly ID[];
}>;

/** Match a track against the catalog entries already synced into the worker. */
export type NamedClimbMatchRequest = Readonly<{
	/** What is asked. */
	kind: 'match-named';
	/** The points of the track; null marks a gap. */
	points: readonly (TerrainPoint | null)[];
}>;

/** A rectangle on the map, in degrees. */
type Box = Readonly<{ minLat: number; maxLat: number; minLng: number; maxLng: number }>;

/** Turns degrees into radians, the unit that the calculations need. */
const RADIANS = Math.PI / 180;
/** How many metres one degree is, from south to north. */
const METRES_PER_DEGREE = RADIANS * 6_371_000;
/** Margin over the planar reach, covering the haversine path of zero-length legs. */
const INDEX_SAFETY = 1.01;
/** A leg spanning more grid cells than this is offered to every query instead. */
const MAX_LEG_CELLS = 4096;

/** The rectangle around a line. */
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

/** Whether two rectangles come close to each other. */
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
	span: Span,
	reachM: number
): SpanLegs {
	const cellLat = Math.max(reachM, 1) / METRES_PER_DEGREE;
	const first = points[span.start] as TerrainPoint;
	const cellLng = cellLat / Math.max(Math.cos(first.lat * RADIANS), 0.01);
	const cells = new Map<number, number[]>();
	const everywhere: number[] = [];
	/** One number for a square of the grid, so it can be looked up quickly. */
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
		/** The parts of the climb close to a point, with their distance. */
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
	/** The parts of the ride that come near the point. */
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

/** Slower than this, in metres a second, a rider stands: the slowest climbing is walked faster. */
const STANDING_MPS = 0.5;

/**
 * The pass without a wait at either end. A rider who rests at the top passes it on arrival
 * and again on setting off, and the later fix can be the closer one, which would time the
 * rest as climbing. After a wait the pass ends where the rider first came closest to the
 * top or stood still, and starts where they last did so at the foot. A stop further down
 * is part of the ascent and stays. Fixes without a time leave the pass as it is.
 */
function withoutWaits(
	points: readonly (TerrainPoint | null)[],
	/** Where the climb begins and ends on the track. */
	pass: Readonly<{ startIdx: number; endIdx: number }>,
	/** The foot and the top of the climb. */
	ends: Readonly<{ foot: LatLng; top: LatLng }>,
	options: NamedClimbMatchOptions
): Readonly<{ startIdx: number; endIdx: number }> {
	const { startIdx, endIdx } = pass;
	/** Metres from a GPS point to a place. */
	const between = (index: number, place: LatLng) =>
		haversineMetres(points[index] as TerrainPoint, place);
	/** The fix reached from `edge`, stepping towards `end`, once it stands or no longer nears `place`. */
	const settle = (end: number, step: 1 | -1, place: LatLng): number => {
		let edge = end;
		while (
			edge - step >= startIdx &&
			edge - step <= endIdx &&
			between(edge - step, points[end] as TerrainPoint) <= options.waitM
		)
			edge -= step;
		const lastedMs = Math.abs((points[end]?.at ?? NaN) - (points[edge]?.at ?? NaN));
		if (!(lastedMs > options.waitMs)) return end;
		/** True when the rider moved so slowly between two points that it counts as waiting. */
		const stands = (a: number, b: number) =>
			between(a, points[b] as TerrainPoint) <
			(STANDING_MPS * Math.abs((points[b]?.at ?? NaN) - (points[a]?.at ?? NaN))) / 1000;
		while (
			edge !== end &&
			between(edge + step, place) < between(edge, place) &&
			!stands(edge, edge + step)
		)
			edge += step;
		return edge;
	};
	const from = settle(startIdx, -1, ends.foot);
	const to = settle(endIdx, 1, ends.top);
	return from < to ? { startIdx: from, endIdx: to } : pass;
}

/** Whether a climb has enough points and a real length. */
const usable = (climb: NamedClimbGeometry) =>
	climb.checkpoints.length >= 2 && Number.isFinite(climb.lengthM) && climb.lengthM > 0;

/** Looks for rides over one climb in one stretch without gaps. */
function matchInSpan(
	points: readonly (TerrainPoint | null)[],
	span: Span,
	along: Float64Array,
	legs: SpanLegs,
	climb: NamedClimbGeometry,
	options: NamedClimbMatchOptions
): NamedClimbAttempt[] {
	const { checkpoints, lengthM } = climb;
	const reach = options.radiusM;
	const last = checkpoints.length - 1;
	const allowedMisses = Math.floor(options.maxMissedShare * Math.max(0, last - 1));
	// Checkpoint positions along the climb, scaled to the published length.
	const cpAlong = new Float64Array(checkpoints.length);
	for (let k = 1; k <= last; k++)
		cpAlong[k] = cpAlong[k - 1] + haversineMetres(checkpoints[k - 1], checkpoints[k]);
	const scale = cpAlong[last] > 0 ? lengthM / cpAlong[last] : 0;
	const joinLimit = Math.min(options.maxJoinShare * lengthM, options.maxJoinM);
	/** The distance ridden up to a point, in metres. */
	const at = (index: number) => along[index - span.start];
	const hitsOf = checkpoints.map((checkpoint) => legs.within(checkpoint));
	const attempts: NamedClimbAttempt[] = [];
	/** One time the ride came near a point. */
	type Visit = ReturnType<typeof visits>[number];
	/** Where an attempt may start: a visit of checkpoint `k` (0 = the foot). */
	type Start = { k: number; visit: Visit; visits: Visit[]; retry: Visit | undefined };
	/** Tries to follow the climb from one starting place. */
	const matchFrom = (start: Start) => {
		const { k: first, visit: foot, visits: sameCheckpoint } = start;
		const joinedM = cpAlong[first] * scale;
		const remaining = lengthM - joinedM;
		// A checkpoint is passed up to `reach` before or after it at either end.
		const longest = options.maxLengthRatio * remaining + 2 * reach;
		const shortest = Math.max(0, options.minLengthRatio * remaining - 2 * reach);
		const limit = at(nearerFix(points, foot.leg, checkpoints[first])) + longest;
		let cursor = foot.leg;
		let firstPassed = Infinity;
		let missed = 0;
		let passed = 1;
		for (let k = first + 1; k < last && missed <= allowedMisses; k++) {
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
		// A rider who rolled back below the start and set off again starts at the last pass.
		const restart = sameCheckpoint.filter(
			({ leg }) => leg > foot.leg && leg < Math.min(firstPassed, top.leg)
		);
		const begin = restart.length ? restart[restart.length - 1] : foot;
		const startIdx = nearerFix(points, begin.leg, checkpoints[first]);
		const endIdx = nearerFix(points, top.leg, checkpoints[last]);
		const distanceM = at(endIdx) - at(startIdx);
		if (endIdx <= startIdx || distanceM < shortest || distanceM > longest) return null;
		const ridden = withoutWaits(
			points,
			{ startIdx, endIdx },
			{ foot: checkpoints[first], top: checkpoints[last] },
			options
		);
		const from = points[ridden.startIdx]?.elevation;
		const to = points[ridden.endIdx]?.elevation;
		return {
			attempt: {
				namedClimbId: climb.id,
				...ridden,
				distanceM: at(ridden.endIdx) - at(ridden.startIdx),
				riseM:
					from != null && to != null && Number.isFinite(from) && Number.isFinite(to)
						? to - from
						: null,
				coverage: (passed + 1) / checkpoints.length,
				joinedM
			},
			resumeAfter: top.lastLeg
		};
	};
	// Start candidates: every visit of the foot, then of each checkpoint a late join may
	// start from. Full ascents are found first, exactly as without late joins; a late join
	// is tried only where no full ascent already covers the ride.
	const startsAt = (k: number): Start[] => {
		const closest = visits(hitsOf[k]);
		const finalApproaches = visits(hitsOf[k], true);
		return closest.map((visit, index) => ({
			k,
			visit,
			visits: closest,
			retry: finalApproaches[index]
		}));
	};
	const covered: { from: number; to: number }[] = [];
	/** Tries each possible start, and skips parts of the ride that already count as an attempt. */
	const run = (starts: readonly Start[]) => {
		let resumeAfter = -1;
		for (const start of starts) {
			if (start.visit.leg <= resumeAfter) continue;
			if (covered.some(({ from, to }) => start.visit.leg >= from && start.visit.leg <= to))
				continue;
			let found = matchFrom(start);
			// Preserve already valid attempts, including their closest-fix timing. Retry
			// only a rejected start, under exactly the same order, span and length rules.
			if (!found && start.retry && start.retry.leg > start.visit.leg)
				found = matchFrom({ ...start, visit: start.retry });
			if (!found) continue;
			const { attempt } = found;
			if (covered.some(({ from, to }) => attempt.startIdx <= to && attempt.endIdx >= from))
				continue;
			attempts.push(attempt);
			// A repeat of the climb starts after this attempt's top.
			resumeAfter = found.resumeAfter;
			covered.push({ from: attempt.startIdx, to: found.resumeAfter });
		}
	};
	run(startsAt(0));
	const late: Start[] = [];
	for (let k = 1; k < last && cpAlong[k] * scale <= joinLimit; k++) late.push(...startsAt(k));
	run(late.sort((a, b) => a.visit.leg - b.visit.leg || a.k - b.k));
	return attempts;
}

/**
 * The fix indexes of each stretch matching may treat as one: runs of fixes, joined
 * across a GPS gap when the rider reappears within `maxJumpM` of where the fix was
 * lost, so a short dropout mid-climb does not void the ascent. A wider jump splits.
 */
function bridgedRuns(points: readonly (TerrainPoint | null)[], maxJumpM: number): number[][] {
	const runs: number[][] = [];
	let run: number[] = [];
	let gap = false;
	points.forEach((point, index) => {
		if (!point) {
			gap = run.length > 0;
			return;
		}
		if (gap && haversineMetres(points[run[run.length - 1]] as TerrainPoint, point) > maxJumpM) {
			if (run.length > 1) runs.push(run);
			run = [];
		}
		gap = false;
		run.push(index);
	});
	if (run.length > 1) runs.push(run);
	return runs;
}

/** The rectangles that were already worked out. */
const boxes = new WeakMap<NamedClimbGeometry, Box>();

/** A climb's box, measured once: the catalog's entries are kept and offered for every ride. */
function climbBox(climb: NamedClimbGeometry): Box {
	let box = boxes.get(climb);
	if (!box) boxes.set(climb, (box = boxOf(climb.checkpoints)));
	return box;
}

/**
 * The climbs whose box comes within `reachM` of the ride's: the only ones it can have
 * passed. Most rides pass no named climb at all, so this spares them the matching.
 */
export function climbsNearRide<T extends NamedClimbGeometry>(
	points: readonly (LatLng | null)[],
	climbs: readonly T[],
	reachM = NAMED_CLIMB_MATCH.radiusM
): T[] {
	const fixes = points.filter((point) => point !== null);
	if (!fixes.length) return [];
	const ride = boxOf(fixes);
	return climbs.filter((climb) => boxesNear(climbBox(climb), ride, reachM));
}

/**
 * Find every pass over the given named climbs in one point stream. A pass starts at the
 * closest approach to the foot (or, for a late join, to a checkpoint within the first
 * `maxJoinShare` of the climb, recorded in `joinedM`), passes the intermediate
 * checkpoints in order (missing at most `maxMissedShare` of them) and ends at the
 * closest approach to the top, within the length bounds of the part ridden. Nulls are
 * GPS gaps: one is bridged when the rider reappears within the radius, any wider jump
 * splits the stream. If the closest start pass cannot complete an ascent, retry the
 * final local approach inside that same visit, excluding a preceding warm-up without
 * relaxing bounds. Order makes it directional: a descent meets the checkpoints top
 * first and never matches. Each repeat of a climb is its own attempt. Matching is
 * geometric, so a track without altitude still matches, with `riseM` null; time stays
 * with the caller's fixes.
 */
export function matchNamedClimbs(
	points: readonly (TerrainPoint | null)[],
	climbs: readonly NamedClimbGeometry[],
	overrides: Partial<NamedClimbMatchOptions> = {}
): NamedClimbAttempt[] {
	const options: NamedClimbMatchOptions = { ...NAMED_CLIMB_MATCH, ...overrides };
	const candidates = climbs.filter(usable);
	if (!candidates.length) return [];
	const attempts: NamedClimbAttempt[] = [];
	for (const run of bridgedRuns(points, options.radiusM)) {
		const fixes = run.map((index) => points[index] as TerrainPoint);
		const span: Span = { start: 0, end: fixes.length - 1 };
		const near = climbsNearRide(fixes, candidates, options.radiusM);
		if (!near.length) continue;
		const along = new Float64Array(fixes.length);
		for (let i = 1; i < fixes.length; i++)
			along[i] = along[i - 1] + haversineMetres(fixes[i - 1], fixes[i]);
		const legs = indexSpanLegs(fixes, span, options.radiusM);
		for (const climb of near)
			for (const attempt of matchInSpan(fixes, span, along, legs, climb, options))
				attempts.push({ ...attempt, startIdx: run[attempt.startIdx], endIdx: run[attempt.endIdx] });
	}
	return attempts.sort(
		(a, b) => a.startIdx - b.startIdx || (a.namedClimbId < b.namedClimbId ? -1 : 1)
	);
}
