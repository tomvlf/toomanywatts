// SPDX-License-Identifier: Apache-2.0
/** The pages with nothing to show: Activities, the heatmap, the Time machine, an error, and Routes. */
export type EmptyName = 'room' | 'night' | 'meeting' | 'ending' | 'crossing';
/** What the page says about its picture. */
export type EmptyScene = Readonly<{
	name: EmptyName;
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** How far from the top the words end. */
	low: number;
	/** How far from the left the longest line of the words ends. */
	right: number;
	/** The chosen sport: a runner runs in the night and through the month. */
	sport: string;
}>;

/** The painting of those pictures; only for the worker. */
export const EMPTYLANDS: Readonly<{
	paint: (scene: EmptyScene, pictures: readonly (ImageBitmap | null)[]) => OffscreenCanvas;
}>;
