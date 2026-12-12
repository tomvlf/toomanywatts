// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';

export type TerrainInput = {
	sport: SportId;
	registry?: SportRegistry;
	points: readonly ((LatLng & { elevation?: number | null }) | null)[];
};
type Span = { start: number; end: number };
export type Terrain = { heatmap?: LatLng[]; segments?: Span[]; climbs?: Span[] };

/** Row-major 120 x 72 sample counts for the heatmap canvas. Terrain counts depend on the sport. */
export type Heatmap = { counts: number[]; total: number; segments?: number; climbs?: number };
/**
 * Reduce all selected tracks to a fixed-size grid inside the worker. Each fix contributes
 * one visit to its cell, so density measures samples, not unique trips or distance.
 */
export function projectHeatmap(input: TerrainInput): Result<Heatmap> {
	const terrain = analyzeTerrain(input);
	if (!terrain.ok) return terrain;
	const { heatmap, segments, climbs } = terrain.value;
	if (!heatmap) return err('This sport does not support GPS.');
	let north = -Infinity,
		south = Infinity,
		east = -Infinity,
		west = Infinity;
	for (const { lat, lng } of heatmap) {
		north = Math.max(north, lat);
		south = Math.min(south, lat);
		east = Math.max(east, lng);
		west = Math.min(west, lng);
	}
	// Approximate local east-west scale at mid-latitude. Fit both axes with one cell
	// size and a margin; epsilon keeps a stationary track centred instead of dividing by zero.
	const counts = Array<number>(120 * 72).fill(0);
	const scale = Math.cos(((north + south) * Math.PI) / 360);
	const span = Math.max(((east - west) * scale) / 116, (north - south) / 68, Number.EPSILON);
	for (const { lat, lng } of heatmap) {
		const x = Math.round(60 + ((lng - (east + west) / 2) * scale) / span);
		const y = Math.round(36 + ((north + south) / 2 - lat) / span);
		counts[120 * y + x]++;
	}
	return ok({
		counts,
		total: heatmap.length,
		...(segments && { segments: segments.length }),
		...(climbs && { climbs: climbs.length })
	});
}

/**
 * Separate coordinate density from optional terrain features. A segment is a continuous
 * GPS span; a climb is a strictly rising span, not a match against a named climb catalogue.
 */
export function analyzeTerrain(input: TerrainInput): Result<Terrain> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	const { outdoorSensors, metrics } = found.value;
	if (!outdoorSensors.includes('gps')) return ok({});
	const heatmap: LatLng[] = [];
	const segments: Span[] = [],
		climbs: Span[] = [];
	// These offsets refer to the original point stream, including gaps between tracks.
	let start = 0,
		uphill = 0;
	input.points.forEach((point, i) => {
		if (!point) {
			start = uphill = i + 1;
			return;
		}
		heatmap.push({ lat: point.lat, lng: point.lng });
		if (metrics.includes('segments')) {
			if (i === start + 1) segments.push({ start, end: i });
			else if (i > start) segments[segments.length - 1].end = i;
		}
		if (!metrics.includes('climbs')) return;
		// Missing altitude breaks an ascent even when the GPS path itself is continuous.
		const last = input.points[i - 1]?.elevation;
		if (point.elevation == null || last == null || point.elevation <= last) uphill = i;
		else if (i === uphill + 1) climbs.push({ start: uphill, end: i });
		else climbs[climbs.length - 1].end = i;
	});
	return ok({
		heatmap,
		...(metrics.includes('segments') && { segments }),
		...(metrics.includes('climbs') && { climbs })
	});
}
