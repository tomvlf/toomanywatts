// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws the land, the borders and the rivers under the climbs.
 */

import type { AtlasGround } from '../../../application/dto';
import type { MapSize, MapView } from '../../map/viewport';
import { FAR_SCALE } from './marks';

/** The colors of the ground. */
export type GroundColours = Readonly<{ sea: string; land: string; border: string; river: string }>;

/** A shape, and the part of the map it covers. */
type Shape = Readonly<{
	/** The shape, ready to draw. */
	path: Path2D;
	/** The western edge. */
	west: number;
	/** The northern edge. */
	north: number;
	/** The eastern edge. */
	east: number;
	/** The southern edge. */
	south: number;
}>;

/** Makes a shape from a line of points, and finds its edges. */
function shapeOf(line: Float64Array, closed: boolean): Shape {
	const path = new Path2D();
	let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
	for (let i = 0; i < line.length; i += 2) {
		const [x, y] = [line[i], line[i + 1]];
		path.lineTo(x, y);
		west = Math.min(west, x);
		east = Math.max(east, x);
		north = Math.min(north, y);
		south = Math.max(south, y);
	}
	if (closed) path.closePath();
	return { path, west, north, east, south };
}

/** Sea, land, borders and rivers, drawn from paths on the world square that are made once. */
export function groundPainter({ land, rivers }: AtlasGround) {
	const areas = land.map((line) => shapeOf(line, true));
	const streams = rivers.map((line) => shapeOf(line, false));
	return (
		pen: CanvasRenderingContext2D,
		view: MapView,
		size: MapSize,
		density: number,
		colours: GroundColours
	): void => {
		const { x, y, scale } = view;
		const [halfX, halfY] = [size.width / 2 / scale, size.height / 2 / scale];
		/** True when any part of a shape is in view. */
		const seen = (shape: Shape) =>
			shape.west < x + halfX &&
			shape.east > x - halfX &&
			shape.north < y + halfY &&
			shape.south > y - halfY;
		pen.setTransform(1, 0, 0, 1, 0, 0);
		pen.fillStyle = colours.sea;
		pen.fillRect(0, 0, size.width * density, size.height * density);
		const zoom = density * scale;
		pen.setTransform(
			zoom,
			0,
			0,
			zoom,
			density * (size.width / 2 - x * scale),
			density * (size.height / 2 - y * scale)
		);
		pen.lineJoin = 'round';
		pen.fillStyle = colours.land;
		pen.strokeStyle = colours.border;
		pen.lineWidth = 1.2 / scale;
		for (const shape of areas)
			if (seen(shape)) {
				pen.fill(shape.path);
				pen.stroke(shape.path);
			}
		if (scale < FAR_SCALE) return;
		pen.strokeStyle = colours.river;
		pen.lineWidth = Math.min(5, Math.max(1, scale / 30_000)) / scale;
		for (const shape of streams) if (seen(shape)) pen.stroke(shape.path);
	};
}
