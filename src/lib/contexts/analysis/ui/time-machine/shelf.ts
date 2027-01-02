// SPDX-License-Identifier: Apache-2.0
// What the four pictures of the Time machine share: the painted landscapes and the pictures of you. The
// page keeps them, so that going back to a tab is at once.
import { keptLands, type KeptLands } from '$lib/ui/art/kept-lands';
import { sidePictures } from '$lib/ui/art/side-pictures';
import type { SidePose } from '$lib/ui/art/sides.js';

/** How many landscapes the page keeps: one for each tab and one more. */
const KEPT = 5;
/** The landscapes and the pictures of you. */
export type Shelf = Readonly<{ lands: KeptLands; you: ReturnType<typeof sidePictures> }>;
/** Opens the shelf of one page. */
export const timeShelf = (): Shelf => ({ lands: keptLands(KEPT), you: sidePictures() });

/** What a view has to paint with: the land, you standing still, and the sheets of you in motion. */
export type Painted = Readonly<{
	layers: readonly ImageBitmap[];
	still: (pose: SidePose) => ImageBitmap | null;
	moves: (pose: SidePose) => ImageBitmap | null;
}>;
/** Paints one frame of a view. */
export type Draw = (ctx: CanvasRenderingContext2D, has: Painted) => void;

/**
 * Canvas pixels for one pixel of the page. More than two cannot be seen, and costs a phone dearly.
 */
export const sharpness = () => Math.min(2, Math.max(1, devicePixelRatio || 1));
