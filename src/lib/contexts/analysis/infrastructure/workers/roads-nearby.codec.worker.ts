// SPDX-License-Identifier: Apache-2.0
import { decodePolyline } from '$lib/formats/polyline';
import { ok } from '$lib/shared-kernel/types';
import { createRoadIndex, type RoadsMessage } from '../../domain/terrain/roads-nearby';

/**
 * Keeps every activity's lines while the heatmap is open and answers which of them pass a
 * tapped road. A track with a corrupt line is left out whole, as the map leaves it out.
 */
const index = createRoadIndex();

function decode(segments: readonly string[]): number[][] | null {
	const lines: number[][] = [];
	for (const segment of segments) {
		const points = decodePolyline(segment);
		if (!points.ok) return null;
		lines.push(points.value.flatMap(({ lat, lng }) => [lat, lng]));
	}
	return lines;
}

self.onmessage = ({ data }: MessageEvent<RoadsMessage>): void => {
	if (data.kind === 'roads-near') return self.postMessage(ok(index.near(data.sport, data.spot)));
	for (const { id, sport, segments } of data.tracks) {
		const lines = decode(segments);
		if (lines) index.add({ id, sport, lines });
	}
};
