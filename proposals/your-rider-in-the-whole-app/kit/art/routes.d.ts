// SPDX-License-Identifier: Apache-2.0
/** The Routes page's drawings. */
export const ROUTES: Readonly<{
	/** The chosen route as land, in a part behind and a part before the stretch to ride. */
	land: (
		room: Readonly<{
			w: number;
			h: number;
			/** The heights of the route as points, from left to right. */
			list: readonly (readonly [number, number])[];
			/** The height of the middle of the road on which the handles slide. */
			way: number;
		}>
	) => Readonly<{
		back: string;
		front: string;
		/** What belongs to the stretch from x = a to x = b. */
		part: (a: number, b: number) => string;
	}>;
	/** The land without a route. */
	none: (w: number, h: number) => string;
}>;
