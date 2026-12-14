// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { haversineMetres } from './geo';
import { matchSegments } from './matchSegments';

export type ClimbMatchOptions = Readonly<{
	/** Maximum point-to-path distance in metres for a point to count as covered. */
	thresholdM: number;
	/** Minimum covered share, required in both directions. */
	minOverlap: number;
	/** Spacing in metres the stored paths are resampled to before matching. */
	stepM: number;
}>;

/**
 * Two detected climbs are the same climb when each covers at least 80% of the other
 * within 30 m. Detection trims each ride's climb a little differently, so 90% (the
 * segment rule) would split one hill into several; the mutual test keeps a short climb
 * apart from a longer climb that contains it, and a crossing or parallel road apart.
 */
export const CLIMB_MATCH: ClimbMatchOptions = Object.freeze({
	thresholdM: 30,
	minOverlap: 0.8,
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

/** Smaller of the two coverages when both reach `minOverlap`, else null. */
function mutualCoverage(
	a: readonly LatLng[],
	b: readonly LatLng[],
	options: ClimbMatchOptions
): number | null {
	const thresholds = { thresholdM: options.thresholdM, minOverlap: options.minOverlap };
	const forward = matchSegments(a, [{ id: 'b', points: b }], thresholds)[0];
	if (!forward) return null;
	const backward = matchSegments(b, [{ id: 'a', points: a }], thresholds)[0];
	if (!backward) return null;
	return Math.min(forward.coverage, backward.coverage);
}

type Prepared = Readonly<{ trackId: ID | null; group: ID | number; path: LatLng[]; box: Box }>;

/** Stored climbs prepared once for matching, kept across rides by the terrain worker. */
export type ClimbIndex = Readonly<{
	add(climb: KnownClimb): void;
	remove(id: ID): void;
	readonly size: number;
	/**
	 * Group each new climb path of one ride, in order, against the held climbs of other
	 * tracks (a re-analyzed track never matches its own old rows) and the ride's earlier
	 * new climbs, so a hill repeated in one ride joins one group.
	 */
	group(paths: readonly (readonly LatLng[])[], trackId?: ID): ClimbGroupRef[];
}>;

/**
 * Build a climb index. Resampling and bounding each stored climb happens once, when it is
 * added, so grouping a ride costs only a box test per held climb plus full matching
 * against the few climbs nearby.
 */
export function createClimbIndex(options: ClimbMatchOptions = CLIMB_MATCH): ClimbIndex {
	const held = new Map<ID, Prepared>();
	const prepare = (polyline: readonly LatLng[], trackId: ID | null, group: ID | number): Prepared => {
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
			const fresh: Prepared[] = [];
			return paths.map((polyline, index) => {
				if (polyline.length < 2) return null;
				const self = prepare(polyline, null, index);
				let best: { group: ID | number; coverage: number } | null = null;
				const consider = (other: Prepared) => {
					if (!boxesNear(self.box, other.box, options.thresholdM)) return;
					const coverage = mutualCoverage(self.path, other.path, options);
					if (coverage != null && (!best || coverage > best.coverage))
						best = { group: other.group, coverage };
				};
				for (const other of held.values()) if (other.trackId !== trackId) consider(other);
				for (const other of fresh) consider(other);
				const found = best as { group: ID | number } | null;
				fresh.push({ ...self, group: found ? found.group : index });
				if (!found) return null;
				return typeof found.group === 'number' ? { sameAs: found.group } : { group: found.group };
			});
		}
	};
}
