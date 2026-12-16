// SPDX-License-Identifier: Apache-2.0
import {
	densityToRgba,
	lineTileDensity,
	prepareLineIndex,
	type HeatColours,
	type HeatmapTileReply,
	type HeatmapTileRequest,
	type PreparedLineIndex
} from '../../domain/terrain/heatmap-tiles';

/**
 * Draws heatmap tiles off the main thread. It holds one prepared line index and the
 * current colours; each tile request gets one reply, its pixels transferred, or null
 * pixels for a tile no ride crosses so the page skips it.
 */
let prepared: PreparedLineIndex = prepareLineIndex({ bands: [] });
let colours: HeatColours = { low: [0, 0, 0], high: [0, 0, 0] };

self.onmessage = ({ data }: MessageEvent<HeatmapTileRequest>): void => {
	if (data.kind === 'index') {
		prepared = prepareLineIndex(data.index);
		return;
	}
	if (data.kind === 'colours') {
		colours = data.colours;
		return;
	}
	const density = lineTileDensity(prepared, data.z, data.x, data.y);
	const reply: HeatmapTileReply = {
		id: data.id,
		pixels: density.some((value) => value > 0) ? densityToRgba(density, colours) : null
	};
	if (reply.pixels) self.postMessage(reply, { transfer: [reply.pixels.buffer] });
	else self.postMessage(reply);
};
