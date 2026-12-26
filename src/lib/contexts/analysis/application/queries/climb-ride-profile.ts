// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a climb the athlete rode outside into a road for the indoor trainer.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import {
	resampleProfile,
	type MeasuredAltitude,
	type ProfilePoint
} from '$lib/shared-kernel/elevation-profile';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { haversineMetres } from '$lib/shared-kernel/distance';
import type { StoredClimb } from '../../domain/terrain/rows';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import { getClimb, type ClimbDetailDependencies } from './climbs';

/** One of the athlete's own climbs as an indoor trainer rides it, from its foot to its top. */
export type ClimbRideProfile = Readonly<{
	/** The unique name of the climb. */
	climbId: ID;
	/** The name of the climb. */
	name: string;
	/** Its length, in metres. */
	lengthM: number;
	/** The height along the climb. */
	points: readonly ProfilePoint[];
}>;

/**
 * The measured altitudes of the climb's own fixes, metres counted from its foot. Distance
 * accrues only between consecutive fixes, like the climb's detail profile, so a gap between
 * segments adds no invented metres.
 */
export function climbAltitudes(
	track: Track,
	climb: StoredClimb
): { lengthM: number; measured: MeasuredAltitude[] } | null {
	const points = flattenTrack(track);
	const measured: MeasuredAltitude[] = [];
	let travelled = 0;
	let foot: number | null = null;
	let last: (typeof points)[number] = null;
	for (let i = 0; i <= climb.endIdx && i < points.length; i++) {
		const point = points[i] ?? null;
		if (point && last) travelled += haversineMetres(last, point);
		last = point;
		if (i < climb.startIdx || !point) continue;
		foot ??= travelled;
		if (point.elevation != null) measured.push({ d: travelled - foot, alt: point.elevation });
	}
	if (foot === null || travelled <= foot) return null;
	return { lengthM: travelled - foot, measured };
}

/**
 * Resample one stored climb onto the shared 10 m ride grid. Only climbs the athlete rode exist
 * here: the catalog has no altitude, and a profile is never invented for it.
 */
export const getClimbRideProfile =
	(deps: ClimbDetailDependencies) =>
	async (id: ID): Promise<Result<ClimbRideProfile>> => {
		const detail = await getClimb(deps)(id);
		if (!detail.ok) return detail;
		if (!detail.value) return err('This climb is no longer stored.');
		const { climb, name } = detail.value;
		let track: Track | undefined;
		try {
			track = await deps.tracks.get(climb.trackId);
		} catch (error) {
			return err(`Cannot read the track of climb ${id}: ${String(error)}`);
		}
		const span = track ? climbAltitudes(track, climb) : null;
		if (!span) return err('The ride this climb came from is no longer stored.');
		const points = resampleProfile(span.measured, span.lengthM);
		if (!points.ok) return err('This climb has no measured elevation to ride.');
		return ok({
			climbId: climb.id,
			name,
			lengthM: Math.round(span.lengthM * 10) / 10,
			points: points.value
		});
	};
