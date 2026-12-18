// SPDX-License-Identifier: Apache-2.0
import { decodePolyline } from '$lib/formats/polyline';
import { err, type Result } from '$lib/shared-kernel/types';
import {
	createHeatmapLineBuilder,
	heatmapLineTransfers,
	type HeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../../domain/terrain/heatmap-lines';

/**
 * Line heatmap builds, one at a time: stored polylines arrive in batches, are decoded
 * here so the main thread never decodes a track, and feed the domain builder, which
 * holds only the open polyline and the simplified output. A track with a corrupt line is
 * skipped whole, as the track reader skips its row. `lines-end` gets the one reply.
 */
let lines: Result<HeatmapLineBuilder> | null = null;

/** One track's segments as lat,lng pairs, or null when any of its lines is corrupt. */
function decodeTrack(segments: readonly string[]): Float64Array[] | null {
	const decoded: Float64Array[] = [];
	for (const poly of segments) {
		const points = decodePolyline(poly);
		if (!points.ok) return null;
		const coords = new Float64Array(points.value.length * 2);
		points.value.forEach((point, i) => {
			coords[i * 2] = point.lat;
			coords[i * 2 + 1] = point.lng;
		});
		decoded.push(coords);
	}
	return decoded;
}

self.onmessage = ({ data }: MessageEvent<HeatmapLinesRequest>): void => {
	if (data.kind === 'lines-begin') {
		lines = createHeatmapLineBuilder({ sport: data.sport });
		return;
	}
	if (data.kind === 'lines-add') {
		if (!lines?.ok) return;
		for (const segments of data.tracks) {
			for (const coords of decodeTrack(segments) ?? []) lines.value.add(coords, [0]);
		}
		return;
	}
	const finished = lines?.ok
		? lines.value.finish()
		: (lines ?? err('No line index build to finish.'));
	lines = null;
	if (finished.ok) self.postMessage(finished, { transfer: heatmapLineTransfers(finished.value) });
	else self.postMessage(finished);
};
