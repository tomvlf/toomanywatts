// SPDX-License-Identifier: Apache-2.0
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync
} from '../../domain/terrain/analyze';
import type { KnownSegment } from '../../domain/terrain/matchSegments';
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
 * reply. Analyze requests get climbs, spans and segment matches, never touching storage
 * from this thread; without their own `known` list they match against the segments
 * synced earlier, which a long-lived worker keeps between tracks. Line heatmaps are
 * built in their own worker (`heatmap-lines.codec.worker.ts`).
 */
const known = new Map<string, KnownSegment>();
/** Stored climbs, prepared once for grouping, kept between tracks like the segments. */
const climbIndex = createClimbIndex();
/** Catalog geometry kept by the long-lived terrain worker between named jobs. */
const namedClimbs = new Map<string, NamedClimbGeometry>();

self.onmessage = ({
	data
}: MessageEvent<
	AnalyzeRequest | KnownSegmentSync | KnownClimbSync | NamedClimbCatalogSync | NamedClimbMatchRequest
>): void => {
	if (data.kind === 'known-sync') {
		for (const id of data.remove) known.delete(id);
		for (const segment of data.add) known.set(segment.id, segment);
		return;
	}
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
		self.postMessage(
			ok(matchNamedClimbs(data.points, [...namedClimbs.values()]))
		);
		return;
	}
	self.postMessage(
		analyzeTrackTerrain(data.points, data.known ?? [...known.values()], climbIndex, data.trackId)
	);
};
