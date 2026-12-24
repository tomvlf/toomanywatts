// SPDX-License-Identifier: Apache-2.0
import { decodePolyline } from '$lib/formats/polyline';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import {
	createHeatmapLineBuilder,
	heatmapLineTransfers,
	type HeatmapLineBuilder,
	type HeatmapLinesRequest
} from '../../domain/terrain/heatmap-lines';
import {
	createHeatmapOverviewBuilder,
	heatmapOverviewTransfers,
	type HeatmapOverviewBuilder,
	type HeatmapOverviewRequest
} from '../../domain/terrain/heatmap-overview';

/**
 * Heatmap builds, one at a time: the line index, or the overview the page opens with.
 * Stored polylines arrive in batches, are decoded here so the main thread never decodes a
 * track, and feed the domain builder. A track with a corrupt line is skipped whole, as the
 * track reader skips its row. The `-end` message gets the one reply.
 */
let lines: Result<HeatmapLineBuilder> | null = null;
let overview: Result<HeatmapOverviewBuilder> | null = null;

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

/** One step of an overview build; the first refused activity ends it with that error. */
function buildOverview(data: HeatmapOverviewRequest): void {
	if (data.kind === 'overview-begin') {
		overview = createHeatmapOverviewBuilder({ sport: data.sport });
		return;
	}
	if (data.kind === 'overview-add') {
		for (const { month, segments } of data.tracks) {
			if (!overview?.ok) return;
			const decoded = decodeTrack(segments);
			const added = decoded ? overview.value.add({ month, lines: decoded }) : null;
			if (added && !added.ok) overview = added;
		}
		return;
	}
	const finished = overview ?? err('No heatmap overview build to finish.');
	overview = null;
	if (!finished.ok) return self.postMessage(finished);
	const value = finished.value.finish();
	self.postMessage(ok(value), { transfer: heatmapOverviewTransfers(value) });
}

self.onmessage = ({ data }: MessageEvent<HeatmapLinesRequest | HeatmapOverviewRequest>): void => {
	if (
		data.kind === 'overview-begin' ||
		data.kind === 'overview-add' ||
		data.kind === 'overview-end'
	)
		return buildOverview(data);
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
