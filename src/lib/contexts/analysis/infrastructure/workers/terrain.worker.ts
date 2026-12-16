// SPDX-License-Identifier: Apache-2.0
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync
} from '../../domain/terrain/analyze';
import type { KnownSegment } from '../../domain/terrain/matchSegments';
import { createClimbIndex, type KnownClimbSync } from '../../domain/terrain/climbGroups';
import {
	createHeatmapAggregate,
	type HeatmapAggregate,
	type HeatmapBuildRequest
} from '../../domain/terrain/heatmap';
import {
	createHeatmapLineBuilder,
	heatmapLineTransfers,
	type HeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../../domain/terrain/heatmap-lines';
import type { Result } from '$lib/shared-kernel/types';

/**
 * Terrain requests in order: each analyze or cells-end request gets one structured-
 * clonable reply. Analyze requests get climbs, spans and segment matches, never touching
 * storage from this thread; without their own `known` list they match against the
 * segments synced earlier, which a long-lived worker keeps between tracks. Heat-cell
 * builds stream in batches and hold only the visited cells and running sums, never the
 * point stream.
 */
const known = new Map<string, KnownSegment>();
/** Stored climbs, prepared once for grouping, kept between tracks like the segments. */
const climbIndex = createClimbIndex();
let cells: HeatmapAggregate | null = null;
/** A rejected begin parks its error here so `cells-end` can report it once. */
let cellsError: Result<HeatmapAggregate> | null = null;
/** One line-index build at a time, like the heat cells; a rejected begin waits for its end. */
let lines: Result<HeatmapLineBuilder> | null = null;

self.onmessage = ({
	data
}: MessageEvent<
	AnalyzeRequest | KnownSegmentSync | KnownClimbSync | HeatmapBuildRequest | HeatmapLinesRequest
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
	if (data.kind === 'cells-begin') {
		const aggregate = createHeatmapAggregate({
			sport: data.sport,
			resolution: data.resolution
		});
		cells = aggregate.ok ? aggregate.value : null;
		cellsError = aggregate.ok ? null : aggregate;
		return;
	}
	if (data.kind === 'cells-add') {
		cells?.add(data.points);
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
	if (data.kind === 'cells-end') {
		const finished = cellsError ?? cells?.finish();
		cells = null;
		cellsError = null;
		self.postMessage(finished ?? { ok: false, error: 'No heat-cell build to finish.' });
		return;
	}
	self.postMessage(
		analyzeTrackTerrain(data.points, data.known ?? [...known.values()], climbIndex, data.trackId)
	);
};
