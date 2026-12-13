// SPDX-License-Identifier: Apache-2.0
import { analyzeTrackTerrain, projectHeatmap, type TerrainRequest } from '../../domain/terrain/analyze';

/**
 * One terrain request per worker: the reply is a structured-clonable result. Heatmap
 * requests get a bounded grid; analyze requests get climbs, spans and segment matches,
 * never touching storage from this thread.
 */
self.onmessage = ({ data }: MessageEvent<TerrainRequest>) =>
	self.postMessage(
		data.kind === 'analyze'
			? analyzeTrackTerrain(data.points, data.known)
			: projectHeatmap({ sport: data.sport, points: data.points })
	);
