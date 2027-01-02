// SPDX-License-Identifier: Apache-2.0
/** One lane of the pool page. */
export type LaneScene = Readonly<{
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** Its place, counted from 0. */
	at: number;
	/** Whether you swim here. */
	near: boolean;
	/** How far from the top the dark line lies that you swim over. */
	line: number;
}>;

/** The painting of a lane; only for the worker. */
export const POOLLANE: Readonly<{ lane: (scene: LaneScene) => OffscreenCanvas }>;
