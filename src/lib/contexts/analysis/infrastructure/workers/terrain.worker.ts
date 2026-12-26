// SPDX-License-Identifier: Apache-2.0
/**
 * @file Runs in the background and finds climbs.
 */

import { analyzeTrackTerrain, type AnalyzeRequest } from '../../domain/terrain/analyze';
import { createClimbIndex, type KnownClimbSync } from '../../domain/terrain/climbGroups';
import { ok } from '$lib/shared-kernel/types';
import type {
	NamedClimbCatalogSync,
	NamedClimbGeometry,
	NamedClimbMatchRequest
} from '../../domain/terrain/namedClimbs';
import { matchNamedClimbs } from '../../domain/terrain/namedClimbs';

/**
 * Terrain requests in order: each analyze or match request gets one structured-clonable
 * reply. Analyze requests get the climbs and their groups, never touching storage from
 * this thread. Heatmaps are built in their own worker (`heatmap-overview.codec.worker.ts`).
 */
/** Stored climbs synced earlier, prepared once for grouping and kept between tracks. */
const climbIndex = createClimbIndex();
/** Catalog geometry kept by the long-lived terrain worker between named jobs. */
const namedClimbs = new Map<string, NamedClimbGeometry>();

self.onmessage = ({
	data
}: MessageEvent<
	AnalyzeRequest | KnownClimbSync | NamedClimbCatalogSync | NamedClimbMatchRequest
>): void => {
	if (data.kind === 'climb-sync') {
		for (const id of data.remove) climbIndex.remove(id);
		for (const climb of data.add) climbIndex.add(climb);
		return;
	}
	if (data.kind === 'named-sync') {
		for (const id of data.remove) namedClimbs.delete(id);
		for (const climb of data.add) namedClimbs.set(climb.id, climb);
		return;
	}
	if (data.kind === 'match-named') {
		self.postMessage(ok(matchNamedClimbs(data.points, [...namedClimbs.values()])));
		return;
	}
	self.postMessage(analyzeTrackTerrain(data.points, climbIndex, data.trackId));
};
