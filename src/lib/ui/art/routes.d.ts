// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';

/** The chosen part of a route. */
export const ROUTES: Readonly<{
	/** Draws it between the two painted sheets; the canvas has the size of the page. */
	part: (
		ctx: Brush,
		route: Readonly<{
			w: number;
			h: number;
			/** The heights of the route as points, from left to right. */
			list: readonly (readonly [number, number])[];
			/** The height of the middle of the road on which the handles slide. */
			way: number;
			/** Where the part starts and ends, in pixels from the left. */
			a: number;
			b: number;
		}>,
		/** You on the bike; null until the picture is there. */
		you: ImageBitmap | null
	) => void;
}>;
