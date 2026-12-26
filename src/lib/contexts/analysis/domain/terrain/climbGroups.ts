// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides whether two rides went up the same hill.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { matchSegments } from './matchSegments';

/** How closely two climbs must overlap to count as the same climb. */
export type ClimbMatchOptions = Readonly<{
	/** Maximum point-to-path distance in metres for a point to count as covered. */
	thresholdM: number;
	/** Minimum covered share of the shorter path, and mutually of the longer one. */
	minOverlap: number;
	/** Covered share of the longer path that is enough when the climbs share an end. */
	minSharedEndOverlap: number;
	/** How near two feet or two tops must be, in metres, to be shared. */
	endM: number;
	/**
	 * Smaller gain as a share of the larger one that a shared end also needs: at the same
	 * top, and at the same foot alone or when either climb is faint.
	 */
	minTopGainShare: number;
	/** The same share when only the foot is shared. */
	minFootGainShare: number;
	/** Spacing in metres the stored paths are resampled to before matching. */
	stepM: number;
}>;

/**
 * Two detected climbs are the same climb when the shorter path lies at least `minOverlap`
 * covered inside the longer one within `thresholdM`, and the longer path does too. That
 * mutual test keeps a crossing or parallel road apart, and a short climb apart from a
 * longer one that contains it.
 *
 * Detection starts and ends one hill differently on every ride: altitude drifts, and a
 * rider joins from a side road. So with a shared end half of the longer path is enough,
 * as long as the climbs are comparable in gain, which a flat lead-in or run-out leaves
 * alone and a skipped wall does not. The same top is strong evidence. The same foot alone
 * is weaker, as the rider may have turned off halfway, so it needs a closer gain.
 *
 * The values are calibrated on nine years of one athlete's rides
 * (`climbs.archive.test.ts`).
 */
export const CLIMB_MATCH: ClimbMatchOptions = Object.freeze({
	thresholdM: 30,
	minOverlap: 0.8,
	minSharedEndOverlap: 0.5,
	endM: 100,
	minTopGainShare: 0.5,
	minFootGainShare: 0.7,
	stepM: 20
});

/** One climb as grouping compares it. */
export type ClimbShape = Readonly<{
	/** The line on the map. */
	polyline: readonly LatLng[];
	/** Metres climbed. */
	gain: number;
	/** Just under a detection floor (see climbs); it always needs the closer gain. */
	faint?: boolean;
}>;

/** A stored climb the terrain worker holds for grouping: its shape and group only. */
export type KnownClimb = ClimbShape &
	Readonly<{
		/** The unique name of the climb. */
		id: ID;
		/** The track it was found on. */
		trackId: ID;
		/** Group of the stored climb; absent means the climb is its own group. */
		groupId?: ID;
	}>;

/** Update the known climbs a long-lived terrain worker holds between requests. */
export type KnownClimbSync = Readonly<{
	/** What is sent: a change to the known climbs. */
	kind: 'climb-sync';
	/** Climbs to add. */
	add: readonly KnownClimb[];
	/** Climbs to forget. */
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
	/** The group of each climb. */
	groups: readonly ClimbGroupRef[];
	/** Groups that turn out to be one. */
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

/** A rectangle on the map, in degrees. */
type Box = Readonly<{ minLat: number; maxLat: number; minLng: number; maxLng: number }>;

/** The rectangle around a line. */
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

/** A climb, made ready for comparing. */
type Prepared = Readonly<{
	/** The track it was found on; null when unknown. */
	trackId: ID | null;
	/** The group it is in. */
	group: ID | number;
	/** Its line, with points at equal distances. */
	path: LatLng[];
	/** The rectangle around it. */
	box: Box;
	/** Metres climbed. */
	gain: number;
	/** Whether it is just too small to count alone. */
	faint: boolean;
}>;

/** Whether two climbs are the same climb; the rule is described at CLIMB_MATCH. */
function sameClimb(a: Prepared, b: Prepared, options: ClimbMatchOptions): boolean {
	const [short, long] = a.path.length <= b.path.length ? [a.path, b.path] : [b.path, a.path];
	if (short.length < 2) return false;
	if (coveredShare(long, short, options, options.minOverlap) == null) return false;
	/** True when two ends lie close enough to be the same place. */
	const near = (x: LatLng, y: LatLng) => haversineMetres(x, y) <= options.endM;
	const gainShare = Math.min(a.gain, b.gain) / Math.max(a.gain, b.gain);
	const sharedTop = near(short[short.length - 1], long[long.length - 1]);
	const sharedEnd =
		(sharedTop && !a.faint && !b.faint && gainShare >= options.minTopGainShare) ||
		((sharedTop || near(short[0], long[0])) && gainShare >= options.minFootGainShare);
	const floor = sharedEnd ? options.minSharedEndOverlap : options.minOverlap;
	return coveredShare(short, long, options, floor) != null;
}

/** Stored climbs prepared once for matching, kept across rides by the terrain worker. */
export type ClimbIndex = Readonly<{
	/** Add a climb. */
	add(climb: KnownClimb): void;
	/** Forget a climb. */
	remove(id: ID): void;
	/** How many climbs are held. */
	readonly size: number;
	/**
	 * Group each new climb of one ride against the held climbs of other tracks and
	 * earlier new climbs. When one climb matches multiple groups, return the merges needed
	 * to make the stored history reflect that connection.
	 */
	group(climbs: readonly ClimbShape[], trackId?: ID): ClimbGrouping;
}>;

/**
 * Build a climb index. Resampling and bounding each stored climb happens once, when it is
 * added, so grouping a ride costs only a box test per held climb plus full matching
 * against the few climbs nearby.
 */
export function createClimbIndex(options: ClimbMatchOptions = CLIMB_MATCH): ClimbIndex {
	const held = new Map<ID, Prepared>();
	/** Makes a climb ready to compare: points at even distances and the box around them. */
	const prepare = (climb: ClimbShape, trackId: ID | null, group: ID | number): Prepared => {
		const path = resampleByDistance(climb.polyline, options.stepM);
		return { trackId, group, path, box: boxOf(path), gain: climb.gain, faint: !!climb.faint };
	};
	return {
		/** Adds a climb to compare with. */
		add(climb) {
			if (climb.polyline.length < 2) return;
			held.set(climb.id, prepare(climb, climb.trackId, climb.groupId ?? climb.id));
		},
		/** Forgets a climb. */
		remove(id) {
			held.delete(id);
		},
		get size() {
			return held.size;
		},
		/** Says which hill each new climb belongs to. */
		group(climbs, trackId) {
			/** The name of a group: a stored id, or a number for a climb that is new. */
			type GroupKey = ID | number;
			const parents = new Map<GroupKey, GroupKey>();
			/** The group a group was joined to in the end. */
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
			/** Joins two groups into one. */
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
			climbs.forEach((climb, index) => {
				const self = prepare(climb, null, index);
				const matches = new Set<GroupKey>();
				/** Compares with one other climb and notes its group when it is the same hill. */
				const consider = (other: Prepared) => {
					if (!boxesNear(self.box, other.box, options.thresholdM)) return;
					if (sameClimb(self, other, options)) matches.add(other.group);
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
