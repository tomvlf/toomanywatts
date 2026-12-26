// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a climb into a road for the indoor trainer: one the athlete rode outside, or one from
 * the list of known climbs.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import {
	resampleProfile,
	type MeasuredAltitude,
	type ProfilePoint
} from '$lib/shared-kernel/elevation-profile';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { flattenTrack } from '../use-cases/terrain/AnalyzeTrackTerrain';
import type { ClimbAtlasPort } from '../../domain/terrain/atlas';
import { getClimb, type ClimbDetailDependencies } from './climbs';

/** One climb as an indoor trainer rides it, from its foot to its top. */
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
 * The measured altitudes along a line of fixes, metres counted from the first one. Distance
 * accrues only between consecutive fixes, like the climb's detail profile, so a gap between
 * segments adds no invented metres. Null when the line has no length.
 */
export function altitudesAlong(
	points: ReturnType<typeof flattenTrack>
): { lengthM: number; measured: MeasuredAltitude[] } | null {
	const measured: MeasuredAltitude[] = [];
	let travelled = 0;
	let last: (typeof points)[number] = null;
	for (const point of points) {
		if (point && last) travelled += haversineMetres(last, point);
		last = point;
		if (point && point.elevation != null) measured.push({ d: travelled, alt: point.elevation });
	}
	return travelled > 0 ? { lengthM: travelled, measured } : null;
}

/**
 * Resample one climb the athlete rode onto the shared 10 m ride grid, from the heights measured on
 * that ride.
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
		const span =
			track && altitudesAlong(flattenTrack(track).slice(climb.startIdx, climb.endIdx + 1));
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

/**
 * Resample one climb of the list of known climbs onto the same grid, for an athlete who never rode it.
 * Its heights are published or come from satellites, at equal distances from foot to top. A climb
 * without heights is refused: a profile is never invented.
 */
export const getCatalogClimbRideProfile =
	(atlas: Pick<ClimbAtlasPort, 'climbs'>) =>
	async (id: ID): Promise<Result<ClimbRideProfile>> => {
		const catalog = await atlas.climbs();
		if (!catalog.ok) return catalog;
		const climb = catalog.value.find((known) => known.id === id);
		if (!climb) return err('This climb is no longer in the list of climbs.');
		const { heights, lengthM } = climb;
		if (!heights || heights.length < 2) return err('The heights of this climb are unknown.');
		const step = lengthM / (heights.length - 1);
		// Heights are stored in decimetres.
		const measured = Array.from(heights, (height, i) => ({ d: i * step, alt: height / 10 }));
		const points = resampleProfile(measured, lengthM);
		if (!points.ok) return points;
		const name = climb.side ? `${climb.name}, ${climb.side}` : climb.name;
		return ok({ climbId: id, name, lengthM, points: points.value });
	};
