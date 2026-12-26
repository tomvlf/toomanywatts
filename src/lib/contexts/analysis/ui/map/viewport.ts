// SPDX-License-Identifier: Apache-2.0
import type { WorldBox } from '../../application/dto';

/**
 * Where a canvas map looks: pure arithmetic on the Web Mercator world square (0..1 both ways,
 * y growing to the south), so gestures, keys and buttons share one set of rules.
 */

/** The map's middle on the world square, and how many CSS pixels the whole world is wide. */
export type MapView = Readonly<{ x: number; y: number; scale: number }>;
/** The map element in CSS pixels. */
export type MapSize = Readonly<{ width: number; height: number }>;
/** Room to keep free on each side, for words and buttons on the map. */
export type MapPadding = Readonly<{ top: number; right: number; bottom: number; left: number }>;

/** The side of a map picture, in pixels. */
const TILE = 256;
/** The scale at which one 256 px tile of this zoom level is drawn at its own size. */
export const zoomScale = (zoom: number): number => TILE * 2 ** zoom;

/** Keeps a value between two limits. */
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Keep the zoom within its limits and the world under the whole map. */
export function clampView(view: MapView, size: MapSize, maxScale: number): MapView {
	const scale = clamp(view.scale, Math.max(size.width, size.height, 1), maxScale);
	const [halfX, halfY] = [size.width / 2 / scale, size.height / 2 / scale];
	return { x: clamp(view.x, halfX, 1 - halfX), y: clamp(view.y, halfY, 1 - halfY), scale };
}

/** The closest view that shows the whole box inside the padding. */
export function fitBox(
	box: WorldBox,
	size: MapSize,
	padding: MapPadding,
	maxScale: number
): MapView {
	const width = Math.max(1, size.width - padding.left - padding.right);
	const height = Math.max(1, size.height - padding.top - padding.bottom);
	const scale = Math.min(
		maxScale,
		width / Math.max(box.east - box.west, 1e-12),
		height / Math.max(box.south - box.north, 1e-12)
	);
	return clampView(
		{
			x: (box.west + box.east) / 2 + (padding.right - padding.left) / 2 / scale,
			y: (box.north + box.south) / 2 + (padding.bottom - padding.top) / 2 / scale,
			scale
		},
		size,
		maxScale
	);
}

/** Drag the map by this many CSS pixels: the ground follows the finger. */
export function panBy(
	view: MapView,
	dx: number,
	dy: number,
	size: MapSize,
	maxScale: number
): MapView {
	return clampView(
		{ ...view, x: view.x - dx / view.scale, y: view.y - dy / view.scale },
		size,
		maxScale
	);
}

/** Zoom by a factor while the ground under one point of the map stays where it is. */
export function zoomAt(
	view: MapView,
	factor: number,
	/** The place that must stay where it is. */
	point: Readonly<{ x: number; y: number }>,
	size: MapSize,
	maxScale: number
): MapView {
	const scale = clampView({ ...view, scale: view.scale * factor }, size, maxScale).scale;
	const [offX, offY] = [point.x - size.width / 2, point.y - size.height / 2];
	return clampView(
		{
			x: view.x + offX / view.scale - offX / scale,
			y: view.y + offY / view.scale - offY / scale,
			scale
		},
		size,
		maxScale
	);
}

/** The view a share `t` (0..1) of the way; the middle follows the zoom instead of swinging past. */
export function between(from: MapView, to: MapView, t: number): MapView {
	if (t >= 1) return to;
	const scale = from.scale * (to.scale / from.scale) ** t;
	const nearlySame = Math.abs(to.scale / from.scale - 1) < 1e-3;
	const share = nearlySame ? t : (1 / from.scale - 1 / scale) / (1 / from.scale - 1 / to.scale);
	return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share, scale };
}

/** Where a picture drawn for one view belongs in another: a CSS translate and scale from 0 0. */
export function placement(
	/** The picture, and where the map looked when it was drawn. */
	drawn: Readonly<{ view: MapView; size: MapSize }>,
	view: MapView,
	size: MapSize
): Readonly<{ x: number; y: number; scale: number }> {
	const scale = view.scale / drawn.view.scale;
	return {
		x: (drawn.view.x - view.x) * view.scale + size.width / 2 - (drawn.size.width / 2) * scale,
		y: (drawn.view.y - view.y) * view.scale + size.height / 2 - (drawn.size.height / 2) * scale,
		scale
	};
}
