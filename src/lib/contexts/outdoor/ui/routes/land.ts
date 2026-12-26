// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the heights of a route into the hills on the picture.
 */

/** The box the hills stand in, in pixels. */
export type LandBox = Readonly<{
	/** Width of the picture. */
	width: number;
	/** Height of the picture. */
	height: number;
	/** Room kept free above the highest place. */
	top: number;
	/** Ground under the lowest place. */
	foot: number;
	/** Room left and right of the route. */
	side: number;
}>;

/** The hills in a box. */
export type Land = Readonly<{
	/** How far from the left a place is. */
	x: (place: number) => number;
	/** How far from the top the road is at that place. */
	y: (place: number) => number;
	/** The outline of the ground between two places, down to the bottom, in the form browsers draw. */
	area: (from: number, to: number) => string;
}>;

/** The smallest height difference that fills the picture, in metres: a flat road stays flat to the eye. */
export const LEAST_SPAN_M = 150;

/** One decimal is enough on any screen and keeps the drawing short. */
const n = (value: number) => Math.round(value * 10) / 10;

/** Place the heights of a route in a box. The places are numbered from 0, evenly along the road. */
export function landOf(heights: readonly number[], box: LandBox): Land {
	const { width, height, top, foot, side } = box;
	const last = Math.max(1, heights.length - 1);
	const low = Math.min(...heights);
	const span = Math.max(LEAST_SPAN_M, Math.max(...heights) - low);
	/** From the left edge. */
	const x = (place: number) => n(side + (place / last) * (width - 2 * side));
	/** From the top edge. */
	const y = (place: number) =>
		n(height - foot - ((heights[place]! - low) / span) * Math.max(0, height - foot - top));
	return {
		x,
		y,
		/** The outline of the land between two places. */
		area(from, to) {
			let line = `M${x(from)} ${height}`;
			for (let place = from; place <= to; place++) line += `L${x(place)} ${y(place)}`;
			return `${line}L${x(to)} ${height}Z`;
		}
	};
}
