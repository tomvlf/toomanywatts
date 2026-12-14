// SPDX-License-Identifier: Apache-2.0
import {
	analyzeTrackTerrain,
	type AnalyzeRequest,
	type KnownSegmentSync
} from '../../domain/terrain/analyze';
import type { KnownSegment } from '../../domain/terrain/matchSegments';
import {
	createHeatmapAggregate,
	type HeatmapAggregate,
	type HeatmapBuildRequest
} from '../../domain/terrain/heatmap';
import { assignClimbGroups, type GroupClimbsRequest } from '../../domain/terrain/climbGroups';
import type { Result } from '$lib/shared-kernel/types';

/**
 * Terrain requests in order: each analyze, group-climbs or cells-end request gets one structured-
 * clonable reply. Analyze requests get climbs, spans and segment matches, never touching
 * storage from this thread; without their own `known` list they match against the
 * segments synced earlier, which a long-lived worker keeps between tracks. Heat-cell
 * builds stream in batches and hold only the visited cells and running sums, never the
 * point stream.
 */
const known = new Map<string, KnownSegment>();
let cells: HeatmapAggregate | null = null;
/** A rejected begin parks its error here so `cells-end` can report it once. */
let cellsError: Result<HeatmapAggregate> | null = null;

self.onmessage = ({
	data
}: MessageEvent<
	AnalyzeRequest | KnownSegmentSync | HeatmapBuildRequest | GroupClimbsRequest
>): void => {
	if (data.kind === 'group-climbs') {
		self.postMessage({ ok: true, value: [...assignClimbGroups(data.fresh, data.stored)] });
		return;
	}
	if (data.kind === 'known-sync') {
		for (const id of data.remove) known.delete(id);
		for (const segment of data.add) known.set(segment.id, segment);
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
	if (data.kind === 'cells-end') {
		const finished = cellsError ?? cells?.finish();
		cells = null;
		cellsError = null;
		self.postMessage(finished ?? { ok: false, error: 'No heat-cell build to finish.' });
		return;
	}
	self.postMessage(analyzeTrackTerrain(data.points, data.known ?? [...known.values()]));
};
