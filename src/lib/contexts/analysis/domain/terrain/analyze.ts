// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { detectClimbs } from './climbs';
import { segmentSpans } from './segments';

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
 * GPS span; a climb is a rising span detected through the resampled, smoothed profile,
 * not a match against a named climb catalogue.
 */
export function analyzeTerrain(input: TerrainInput): Result<Terrain> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	const { outdoorSensors, metrics } = found.value;
	if (!outdoorSensors.includes('gps')) return ok({});
	const heatmap: LatLng[] = [];
	// Gaps never bridge: separate outings stay separate spans in both directions below.
	input.points.forEach((point) => {
		if (point) heatmap.push({ lat: point.lat, lng: point.lng });
	});
	let segments: Span[] | undefined;
	if (metrics.includes('segments')) segments = segmentSpans(input.points);
	let climbs: Span[] | undefined;
	if (metrics.includes('climbs')) {
		const detected = detectClimbs(input.points);
		if (!detected.ok) return detected;
		climbs = detected.value.map((climb) => ({ start: climb.start, end: climb.end }));
	}
	return ok({
		heatmap,
		...(segments && { segments }),
		...(climbs && { climbs })
	});
}
