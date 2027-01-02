// SPDX-License-Identifier: Apache-2.0
import type { GoalName } from './goal-names';

/** A whole season as one hill, or as one long wave on the water. All sizes are pixels of the page. */
export type SeasonScene = Readonly<{
	goal: GoalName;
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** Where the words above the picture end. */
	title: number;
	/** How high the hill is at every point of its outline, from the top. */
	ys: readonly number[];
	/** The flat part at both sides of the outline. */
	pad: number;
	/** Where the highest and the lowest places can be, from the top. */
	high: number;
	low: number;
	/** The share of the season that is behind you; null before it starts. */
	done: number | null;
	/** How many weeks there are. */
	weeks: number;
}>;

/** The painting of the seasons; only for the worker. */
export const GOALSEASON: Readonly<{
	/** Two layers: the land that stands still behind, and the hill. */
	paint: (scene: SeasonScene) => OffscreenCanvas[];
}>;
