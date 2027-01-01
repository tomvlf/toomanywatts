// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins that keep everything in memory, for tests only.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { AtlasGround, CatalogClimb, ClimbAtlasPort } from './atlas';
import { createRoadIndex, type RoadSearchPort, type RoadTrack } from './roads-nearby';

/** In-memory atlas for tests; an empty one has no climbs and only sea. */
export const memoryClimbAtlas = (
	climbs: Result<readonly CatalogClimb[]> = ok([]),
	ground: Result<AtlasGround> = ok({ land: [], rivers: [], towns: [] })
): ClimbAtlasPort => ({ climbs: async () => climbs, ground: async () => ground });

/** In-memory search: `lines` gives the already decoded lines of a track. */
export function memoryRoadSearch(
	lines: (track: RoadTrack) => readonly ArrayLike<number>[]
): RoadSearchPort {
	let index: ReturnType<typeof createRoadIndex> | null = null;
	return {
		/** Makes the search ready; true means it is new and still needs all tracks. */
		start() {
			const isNew = index === null;
			index ??= createRoadIndex();
			return ok(isNew);
		},
		/** Adds a group of activities. */
		add(tracks) {
			for (const track of tracks)
				index?.add({ id: track.id, sport: track.sport, lines: lines(track) });
			return ok(undefined);
		},
		near: async (sport, spot) => ok(index?.near(sport, spot) ?? []),
		close: () => (index = null)
	};
}
