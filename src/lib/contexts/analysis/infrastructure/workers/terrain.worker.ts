// SPDX-License-Identifier: Apache-2.0
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync
} from '../../domain/terrain/analyze';
import type { KnownSegment } from '../../domain/terrain/matchSegments';
import { createClimbIndex, type KnownClimbSync } from '../../domain/terrain/climbGroups';
import {
	createHeatmapLineBuilder,
	heatmapLineTransfers,
	type HeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../../domain/terrain/heatmap-lines';
import { ok, type Result } from '$lib/shared-kernel/types';
import type {
	NamedClimbCatalogSync,
	NamedClimbGeometry,
	NamedClimbMatchRequest
} from '../../domain/terrain/namedClimbs';
import { matchNamedClimbs } from '../../domain/terrain/namedClimbs';

/**
 * Terrain requests in order: each analyze or lines-end request gets one structured-
 * clonable reply. Analyze requests get climbs, spans and segment matches, never touching
 * storage from this thread; without their own `known` list they match against the
 * segments synced earlier, which a long-lived worker keeps between tracks. Line heatmap
 * builds stream in batches and hold only the open polyline and the simplified output.
 */
const known = new Map<string, KnownSegment>();
/** Stored climbs, prepared once for grouping, kept between tracks like the segments. */
const climbIndex = createClimbIndex();
/** One line-index build at a time; a rejected begin waits for its end to report. */
let lines: Result<HeatmapLineBuilder> | null = null;
/** Catalog geometry kept by the long-lived terrain worker between named jobs. */
const namedClimbs = new Map<string, NamedClimbGeometry>();

self.onmessage = ({
	data
}: MessageEvent<
	AnalyzeRequest |
		KnownSegmentSync |
		KnownClimbSync |
		NamedClimbCatalogSync |
		NamedClimbMatchRequest |
		HeatmapLinesRequest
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
	if (data.kind === 'lines-begin') {
		lines = createHeatmapLineBuilder({ sport: data.sport });
		return;
	}
	if (data.kind === 'lines-add') {
		if (lines?.ok) lines.value.add(data.coords, data.starts);
		return;
	}
	if (data.kind === 'lines-end') {
		const finished = lines?.ok
			? lines.value.finish()
			: (lines ?? { ok: false as const, error: 'No line index build to finish.' });
		lines = null;
		if (finished.ok) self.postMessage(finished, { transfer: heatmapLineTransfers(finished.value) });
		else self.postMessage(finished);
		return;
	}
	self.postMessage(
		analyzeTrackTerrain(data.points, data.known ?? [...known.values()], climbIndex, data.trackId)
	);
};
