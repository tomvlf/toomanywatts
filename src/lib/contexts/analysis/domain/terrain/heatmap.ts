// SPDX-License-Identifier: Apache-2.0
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';

/*
 * Which tracks a heatmap holds: the sports that have one, and a hash that tells when its
 * tracks changed.
 */

/**
 * The heatmap key that draws every sport's tracks in one map, the same `all` the
 * Activities filter uses. It is stored beside the maps of the separate sports.
 */
export const ALL_SPORTS = 'all';

/** Whether a sport has a heatmap: known to the registry and recording GPS. */
export function isHeatmapSport(sport: SportId, registry?: SportRegistry): boolean {
	const found = getSport(sport, registry);
	return found.ok && found.value.outdoorSensors.includes('gps');
}

/** One sport's tracks, or every GPS sport's under `ALL_SPORTS`; unknown sports are left out. */
export function tracksOfSport<Row extends Readonly<{ sport: string }>>(
	tracks: readonly Row[],
	sport: SportId
): Row[] {
	return tracks.filter((track) =>
		sport === ALL_SPORTS ? isHeatmapSport(sportId(track.sport)) : sportId(track.sport) === sport
	);
}

/** The track set one map covers: an id plus its fix count, gaps not included. */
export type HeatmapInputTrack = Readonly<{ id: ID; points: number }>;

/** The number the calculation of the short code starts with; it is a fixed part of the method. */
const FNV_OFFSET = 0x811c9dc5;
/** The number each step multiplies with; it is a fixed part of the method. */
const FNV_PRIME = 0x01000193;

/**
 * FNV-1a over the sorted "id:points" pairs: a new track or any changed point count makes
 * the stored map stale. Order does not matter, so reads are stable across stores.
 */
export function heatmapInputHash(tracks: readonly HeatmapInputTrack[]): string {
	let hash = FNV_OFFSET;
	const input = [...tracks]
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
		.map((track) => `${track.id}:${track.points}`)
		.join('|');
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, FNV_PRIME) >>> 0;
	}
	return hash.toString(16).padStart(8, '0');
}
