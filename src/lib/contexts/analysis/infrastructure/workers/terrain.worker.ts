// SPDX-License-Identifier: Apache-2.0
import { analyzeTrackTerrain, projectHeatmap, type TerrainRequest } from '../../domain/terrain/analyze';
import {
	createHeatmapAggregate,
	type HeatmapAggregate,
	type HeatmapBuildRequest
} from '../../domain/terrain/heatmap';
import type { Result } from '$lib/shared-kernel/types';

/**
 * One terrain request per worker: the reply is a structured-clonable result. Heatmap
 * requests get a bounded grid; analyze requests get climbs, spans and segment matches,
 * never touching storage from this thread. Heat-cell builds stream in batches and
 * hold only the visited cells and running sums, never the point stream.
 */
let cells: HeatmapAggregate | null = null;
/** A rejected begin parks its error here so `cells-end` can report it once. */
let cellsError: Result<HeatmapAggregate> | null = null;

self.onmessage = ({ data }: MessageEvent<TerrainRequest | HeatmapBuildRequest>): void => {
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
	self.postMessage(
		data.kind === 'analyze'
			? analyzeTrackTerrain(data.points, data.known)
			: projectHeatmap({ sport: data.sport, points: data.points })
	);
};
