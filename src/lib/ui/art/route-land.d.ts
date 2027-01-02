// SPDX-License-Identifier: Apache-2.0
/** The chosen route in the size of the page. */
export type RouteScene = Readonly<{
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** The heights of the route as points, from left to right. */
	list: readonly (readonly [number, number])[];
	/** The height of the middle of the road on which the handles slide. */
	way: number;
}>;

/** The painting of a route, behind you and in front of you; only for the worker. */
export const ROUTELAND: Readonly<{ paint: (scene: RouteScene) => OffscreenCanvas[] }>;
