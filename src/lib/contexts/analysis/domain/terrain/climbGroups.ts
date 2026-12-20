// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { haversineMetres } from './geo';
import { matchSegments } from './matchSegments';

/** How closely two climbs must overlap to count as the same climb. */
export type ClimbMatchOptions = Readonly<{
	/** Maximum point-to-path distance in metres for a point to count as covered. */
	thresholdM: number;
	/** Minimum covered share of the shorter path, and mutually of the longer one. */
	minOverlap: number;
	/**
	 * Minimum covered share of the longer path when the two paths share an end within
	 * `thresholdM`: a lead-in or run-out one ride's detection kept may leave the longer
	 * path this far below `minOverlap`. Below it, or without a shared end, no match.
	 */
	minLongOverlap: number;
	/** Spacing in metres the stored paths are resampled to before matching. */
	stepM: number;
}>;

/**
 * Two detected climbs are the same climb when the shorter path lies at least `minOverlap`
 * covered inside the longer one within `thresholdM`, and the longer path either also
 * reaches `minOverlap` (the mutual rule) or reaches `minLongOverlap` while the two paths
 * share an end. Detection trims each ride's climb a little differently, so 90% (the
 * segment rule) would split one hill into several; the mutual test keeps a short climb
 * apart from a longer climb that contains it, and a crossing or parallel road apart. The
 * loosened band with a shared end absorbs a lead-in or run-out one ride's detection kept
 * and another trimmed away (up to about a quarter of the longer path); a strict interior
 * overlap shares no end and still never matches. The band's floor is a starting default,
 * not a calibration on real rides.
 */
export const CLIMB_MATCH: ClimbMatchOptions = Object.freeze({
	thresholdM: 30,
	minOverlap: 0.8,
	minLongOverlap: 0.75,
	stepM: 20
});

/** A stored climb the terrain worker holds for grouping: geometry and group only. */
export type KnownClimb = Readonly<{
	id: ID;
	trackId: ID;
	/** Group of the stored climb; absent means the climb is its own group. */
	groupId?: ID;
	polyline: readonly LatLng[];
}>;

/** Update the known climbs a long-lived terrain worker holds, like KnownSegmentSync. */
export type KnownClimbSync = Readonly<{
	kind: 'climb-sync';
	add: readonly KnownClimb[];
	remove: readonly ID[];
}>;

/**
 * Group of one new climb: the group of the stored climb it best matches, the index of an
 * earlier new climb of the same ride it repeats, or null when it is a climb of its own.
 */
export type ClimbGroupRef = Readonly<{ group: ID }> | Readonly<{ sameAs: number }> | null;

/** An existing climb group that becomes part of another group after a bridging ascent. */
export type ClimbGroupMerge = Readonly<{ from: ID; to: ID }>;

/** Group assignments for this ride and any old group IDs its paths connected. */
export type ClimbGrouping = Readonly<{
	groups: readonly ClimbGroupRef[];
	merges: readonly ClimbGroupMerge[];
}>;

/**
 * Resample a path to points every `stepM` metres along it, so coverage is a share of
 * distance. Stored polylines are downsampled for display, which leaves their points
 * unevenly spread and would otherwise weigh some stretches more than others.
 */
export function resampleByDistance(path: readonly LatLng[], stepM: number): LatLng[] {
	if (path.length < 2) return [...path];
	const output: LatLng[] = [path[0]];
	let carried = 0;
	for (let i = 1; i < path.length; i++) {
		const a = path[i - 1];
		const b = path[i];
		const leg = haversineMetres(a, b);
		let at = stepM - carried;
		while (at < leg) {
			const t = at / leg;
			output.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
			at += stepM;
		}
		carried = leg - (at - stepM);
	}
	const last = path[path.length - 1];
	if (output[output.length - 1] !== last) output.push(last);
	return output;
}

type Box = Readonly<{ minLat: number; maxLat: number; minLng: number; maxLng: number }>;

function boxOf(path: readonly LatLng[]): Box {
	let minLat = Infinity;
	let maxLat = -Infinity;
	let minLng = Infinity;
	let maxLng = -Infinity;
	for (const { lat, lng } of path) {
		minLat = Math.min(minLat, lat);
		maxLat = Math.max(maxLat, lat);
		minLng = Math.min(minLng, lng);
		maxLng = Math.max(maxLng, lng);
	}
	return { minLat, maxLat, minLng, maxLng };
}

/** Boxes widened by about `reachM` that do not touch cannot hold covering paths. */
function boxesNear(a: Box, b: Box, reachM: number): boolean {
	const dLat = reachM / 111_000;
	const cos = Math.max(Math.cos(((a.minLat + a.maxLat) / 2) * (Math.PI / 180)), 0.01);
	const dLng = dLat / cos;
	return (
		a.minLat - dLat <= b.maxLat &&
		b.minLat - dLat <= a.maxLat &&
		a.minLng - dLng <= b.maxLng &&
		b.minLng - dLng <= a.maxLng
	);
}

/** Any pair of path ends within `reachM`: a shared foot or top, else false. */
function sharedEndpoint(a: readonly LatLng[], b: readonly LatLng[], reachM: number): boolean {
	if (a.length < 2 || b.length < 2) return false;
	for (const x of [a[0], a[a.length - 1]])
		for (const y of [b[0], b[b.length - 1]]) if (haversineMetres(x, y) <= reachM) return true;
	return false;
}

/**
 * Share of `segment`'s points within `thresholdM` of `candidate`'s path, or null below
 * `minOverlap`: matchSegments drops the segment as soon as it can no longer reach the
 * share, which keeps the common no-match case cheap and the returned share exact.
 */
function coveredShare(
	candidate: readonly LatLng[],
	segment: readonly LatLng[],
	options: ClimbMatchOptions,
	minOverlap: number
): number | null {
	const match = matchSegments(candidate, [{ id: 'segment', points: segment }], {
		thresholdM: options.thresholdM,
		minOverlap
	})[0];
	return match ? match.coverage : null;
}

/**
 * Whether two climb paths are the same climb, and the smaller coverage when they are.
 * The shorter path (fewer resampled points) must lie at least `minOverlap` covered inside
 * the longer one. The longer path must then either also reach `minOverlap` — the mutual
 * rule — or reach `minLongOverlap` while the paths share an end within `thresholdM`: one
 * ride's detection kept a lead-in or run-out the other trimmed away. A strict interior
 * overlap shares no end and never matches, so a short climb stays apart from a longer
 * climb that contains it.
 */
function climbCoverage(
	a: readonly LatLng[],
	b: readonly LatLng[],
	options: ClimbMatchOptions
): number | null {
	const [short, long] = a.length <= b.length ? [a, b] : [b, a];
	const covShort = coveredShare(long, short, options, options.minOverlap);
	if (covShort == null) return null;
	const covLong = coveredShare(short, long, options, options.minLongOverlap);
	if (covLong == null) return null;
	if (covLong >= options.minOverlap) return Math.min(covShort, covLong);
	return sharedEndpoint(short, long, options.thresholdM) ? covLong : null;
}

type Prepared = Readonly<{ trackId: ID | null; group: ID | number; path: LatLng[]; box: Box }>;

/** Stored climbs prepared once for matching, kept across rides by the terrain worker. */
export type ClimbIndex = Readonly<{
	add(climb: KnownClimb): void;
	remove(id: ID): void;
	readonly size: number;
	/**
	 * Group each new climb path of one ride against the held climbs of other tracks and
	 * earlier new climbs. When one path matches multiple groups, return the merges needed
	 * to make the stored history reflect that connection.
	 */
	group(paths: readonly (readonly LatLng[])[], trackId?: ID): ClimbGrouping;
}>;

/**
 * Build a climb index. Resampling and bounding each stored climb happens once, when it is
 * added, so grouping a ride costs only a box test per held climb plus full matching
 * against the few climbs nearby.
 */
export function createClimbIndex(options: ClimbMatchOptions = CLIMB_MATCH): ClimbIndex {
	const held = new Map<ID, Prepared>();
	const prepare = (
		polyline: readonly LatLng[],
		trackId: ID | null,
		group: ID | number
	): Prepared => {
		const path = resampleByDistance(polyline, options.stepM);
		return { trackId, group, path, box: boxOf(path) };
	};
	return {
		add(climb) {
			if (climb.polyline.length < 2) return;
			held.set(climb.id, prepare(climb.polyline, climb.trackId, climb.groupId ?? climb.id));
		},
		remove(id) {
			held.delete(id);
		},
		get size() {
			return held.size;
		},
		group(paths, trackId) {
			type GroupKey = ID | number;
			const parents = new Map<GroupKey, GroupKey>();
			const find = (key: GroupKey): GroupKey => {
				const parent = parents.get(key);
				if (parent === undefined) {
					parents.set(key, key);
					return key;
				}
				if (parent === key) return key;
				const root = find(parent);
				parents.set(key, root);
				return root;
			};
			const union = (a: GroupKey, b: GroupKey) => {
				const left = find(a);
				const right = find(b);
				if (left === right) return;
				const canonical =
					typeof left === 'string'
						? typeof right === 'string'
							? left < right
								? left
								: right
							: left
						: typeof right === 'string'
							? right
							: Math.min(left, right);
				parents.set(left, canonical);
				parents.set(right, canonical);
			};
			const fresh: Prepared[] = [];
			paths.forEach((polyline, index) => {
				if (polyline.length < 2) {
					fresh.push(prepare([], null, index));
					find(index);
					return;
				}
				const self = prepare(polyline, null, index);
				const matches = new Set<GroupKey>();
				const consider = (other: Prepared) => {
					if (!boxesNear(self.box, other.box, options.thresholdM)) return;
					const coverage = climbCoverage(self.path, other.path, options);
					if (coverage != null) matches.add(other.group);
				};
				for (const other of held.values()) if (other.trackId !== trackId) consider(other);
				for (const other of fresh) consider(other);
				fresh.push(self);
				find(index);
				for (const group of matches) union(index, group);
			});
			const groups = fresh.map((climb, index) => {
				const group = find(index);
				if (typeof group === 'string') return { group } as const;
				return group === index ? null : ({ sameAs: group } as const);
			});
			const merged = new Map<ID, ID>();
			for (const key of parents.keys()) {
				if (typeof key !== 'string') continue;
				const root = find(key);
				if (typeof root === 'string' && key !== root) merged.set(key, root);
			}
			return {
				groups,
				merges: [...merged].map(([from, to]) => ({ from, to }))
			};
		}
	};
}
