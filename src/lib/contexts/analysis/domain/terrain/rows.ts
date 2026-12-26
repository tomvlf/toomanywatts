// SPDX-License-Identifier: Apache-2.0
/**
 * @file What is saved about a climb that was found in a ride.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { ClimbCategory, SteepestWindow } from './stats';

/** One detected climb of one saved track, as the climbs page and CSV export read it. */
export type StoredClimb = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** The GPS track it was found on. */
	trackId: ID;
	/**
	 * The same climb across rides: climbs whose paths match share it (see climbGroups).
	 * Absent on rows from before schema v21, which are rebuilt by re-analysis.
	 */
	groupId?: ID;
	/**
	 * Just under a detection floor on this ride: an ascent only when its group also holds a
	 * climb that is not faint (see `measuredClimbs`).
	 */
	faint?: true;
	/** Time from the climb's first to last fix, or null when the fixes carry no time. */
	elapsedMs?: number | null;
	/** Inclusive fix indexes in the saved track's flattened point stream. */
	startIdx: number;
	/** The last point of the climb on the track. */
	endIdx: number;
	/** Metres from the start of the climb's uninterrupted span to its ends. */
	startM: number;
	/** Metres from the start of the stretch to the top. */
	endM: number;
	/** Its length, in metres. */
	lengthM: number;
	/** Net rise, cumulative metres up and down, and average grade in percent. */
	gain: number;
	/** Metres down inside the climb. */
	loss: number;
	/** The average steepness, in percent. */
	avgGrade: number;
	/** The steepest 100 metres; null when the climb is shorter. */
	steepest100: SteepestWindow | null;
	/** The steepest 500 metres; null when the climb is shorter. */
	steepest500: SteepestWindow | null;
	/** The steepest 1,000 metres; null when the climb is shorter. */
	steepest1000: SteepestWindow | null;
	/** A number for how hard the climb is: higher is harder. */
	fiets: number;
	/** How heavy it is. */
	category: ClimbCategory;
	/** Capped path for the map and the profile brackets. */
	polyline: readonly LatLng[];
}>;

/** The group a stored climb belongs to; rows from before grouping stand alone. */
export const climbGroupId = (climb: Pick<StoredClimb, 'id' | 'groupId'>): ID =>
	climb.groupId ?? climb.id;

/**
 * The climbs to show and count. A faint climb counts once any ride measured its hill in
 * full; until then it is only kept as evidence, so no hill under the floors is listed.
 */
export function measuredClimbs(rows: readonly StoredClimb[]): StoredClimb[] {
	const hills = new Set(rows.filter((row) => !row.faint).map(climbGroupId));
	return rows.filter((row) => hills.has(climbGroupId(row)));
}

/** Bump when an outline's fields change: stored outlines of another shape are made again. */
export const OUTLINE_SHAPE = 1;

/**
 * A measured climb without its path, except on the ascent that represents its hill: a list
 * draws one line per hill, however many rides went up it.
 */
export type ClimbOutline = Omit<StoredClimb, 'polyline'> &
	Readonly<{
		/** Latitude and longitude in turn; only on the representative ascent. */
		line?: Float64Array;
	}>;

/** Every ascent of one climb, whichever ride or repeat it came from. */
export function groupClimbs<T extends Pick<StoredClimb, 'id' | 'groupId'>>(
	rows: readonly T[]
): Map<ID, T[]> {
	const groups = new Map<ID, T[]>();
	for (const row of rows) {
		const group = climbGroupId(row);
		const members = groups.get(group);
		if (members) members.push(row);
		else groups.set(group, [row]);
	}
	return groups;
}

/**
 * The ascent that represents a group in the overview: median length among those that are
 * not faint, ties broken by ID.
 */
export function representative<T extends Pick<StoredClimb, 'id' | 'faint' | 'lengthM'>>(
	members: readonly T[]
): T {
	const full = members.filter((member) => !member.faint);
	const ordered = [...(full.length ? full : members)].sort(
		(a, b) => a.lengthM - b.lengthM || (a.id < b.id ? -1 : 1)
	);
	return ordered[Math.floor((ordered.length - 1) / 2)];
}

/**
 * The measured climbs as outlines, in the order given and `size` at a time, so a caller can
 * let the page breathe in between.
 */
export function* outlinePages(rows: readonly StoredClimb[], size: number) {
	const measured = measuredClimbs(rows);
	const drawn = new Set([...groupClimbs(measured).values()].map((group) => representative(group)));
	for (let from = 0; from < measured.length; from += size)
		yield measured.slice(from, from + size).map((row): ClimbOutline => {
			const { polyline, ...outline } = row;
			if (!drawn.has(row)) return outline;
			return {
				...outline,
				line: Float64Array.from(polyline.flatMap(({ lat, lng }) => [lat, lng]))
			};
		});
}

/** The measured climbs as outlines, in the order given. */
export const outlineClimbs = (rows: readonly StoredClimb[]): ClimbOutline[] =>
	[...outlinePages(rows, rows.length || 1)].flat();

/** Storage cap: a longer climb path is downsampled before it is stored. */
export const MAX_CLIMB_POLYLINE = 256;
