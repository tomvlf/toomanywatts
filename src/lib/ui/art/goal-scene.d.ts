// SPDX-License-Identifier: Apache-2.0
import type { GoalName } from './goal-names';
import type { SidePose } from './sides.js';

/** The card of a goal. */
export type CardScene = Readonly<{
	goal: GoalName;
	/** What you look like on it. */
	pose: SidePose;
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** Where the words on it end, in pixels from the top. */
	title: number;
}>;

/** The painting of the cards; only for the worker. */
export const GOALSCENE: Readonly<{
	/** One whole card; `you` is the picture of you in the pose of this goal. */
	card: (scene: CardScene, you: ImageBitmap | null) => OffscreenCanvas;
}>;
