// SPDX-License-Identifier: Apache-2.0
import type { ID, Result } from '$lib/shared-kernel/types';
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

/** One climb offered for grouping: its stored path and, once known, its group. */
export type GroupableClimb = Readonly<{
	id: ID;
	polyline: readonly LatLng[];
	/** Group of an already stored climb; absent means the climb is its own group. */
	groupId?: ID;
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

/** Asks the terrain worker to group a track's new climbs; the reply is `[climbId, groupId]` pairs. */
export type GroupClimbsRequest = Readonly<{
	kind: 'group-climbs';
	fresh: readonly GroupableClimb[];
	stored: readonly GroupableClimb[];
}>;

/**
 * Group a track's new climbs with the stored candidates, off the UI thread: path matching
 * costs far more than a 50 ms task once a history holds thousands of climbs. Returns
 * `[climbId, groupId]` for every new climb.
 */
export type ClimbGrouping = (
	request: Omit<GroupClimbsRequest, 'kind'>
) => Promise<Result<readonly (readonly [ID, ID])[]>>;

/** A stored climb offered to `climbCandidates`: its length bounds how far its path reaches. */
export type StoredGroupableClimb = GroupableClimb & Readonly<{ lengthM: number }>;

/**
 * The stored climbs that could match any of the new ones, found in constant time per row
 * so a long history stays a short main-thread task. A match needs at least one stored
 * point within `thresholdM` of a new path, and every stored point lies within the climb's
 * own length of its first point, so a first point farther than `lengthM + thresholdM`
 * from all new paths' box can never match. Only the polylines and groups cross to the
 * worker that does the path matching.
 */
export function climbCandidates(
	fresh: readonly GroupableClimb[],
	stored: readonly StoredGroupableClimb[],
	options: ClimbMatchOptions = CLIMB_MATCH
): GroupableClimb[] {
	const paths = fresh.filter((climb) => climb.polyline.length >= 2);
	if (!paths.length) return [];
	const box = boxOf(paths.flatMap((climb) => climb.polyline));
	return stored.flatMap((climb) => {
		const first = climb.polyline[0];
		if (climb.polyline.length < 2 || !first) return [];
		// 10% spare covers the flat-earth box test far from the box's middle latitude.
		const reachM = (Math.max(climb.lengthM, 0) + options.thresholdM) * 1.1;
		if (!boxesNear(box, boxOf([first]), reachM)) return [];
		return [
			{
				id: climb.id,
				polyline: climb.polyline,
				...(climb.groupId ? { groupId: climb.groupId } : {})
			}
		];
	});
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

/**
 * Give each new climb the group of the stored or earlier new climb it best matches, or
 * its own ID when none matches. New climbs are handled in order, so a ride that climbs
 * the same hill twice puts both ascents in one group. Matching is geometric only and
 * deterministic for the same inputs. Returns the group per new climb ID.
 */
export function assignClimbGroups(
	fresh: readonly GroupableClimb[],
	stored: readonly GroupableClimb[],
	options: ClimbMatchOptions = CLIMB_MATCH
): Map<ID, ID> {
	type Prepared = { id: ID; group: ID; path: LatLng[]; box: Box };
	const prepare = (climb: GroupableClimb, group: ID): Prepared => {
		const path = resampleByDistance(climb.polyline, options.stepM);
		return { id: climb.id, group, path, box: boxOf(path) };
	};
	const known: Prepared[] = stored
		.filter((climb) => climb.polyline.length >= 2)
		.map((climb) => prepare(climb, climb.groupId ?? climb.id));
	const groups = new Map<ID, ID>();
	for (const climb of fresh) {
		if (climb.polyline.length < 2) {
			groups.set(climb.id, climb.id);
			continue;
		}
		const self = prepare(climb, climb.id);
		let best: { group: ID; coverage: number } | null = null;
		for (const other of known) {
			if (!boxesNear(self.box, other.box, options.thresholdM)) continue;
			const coverage = mutualCoverage(self.path, other.path, options);
			if (coverage != null && (!best || coverage > best.coverage))
				best = { group: other.group, coverage };
		}
		const group = best?.group ?? climb.id;
		groups.set(climb.id, group);
		known.push({ ...self, group });
	}
	return groups;
}
