// SPDX-License-Identifier: Apache-2.0
import type { ShelfPose, ShelfWorld } from './shelf-worlds';

/** The box of a record, in pixels of the page. */
export type DeckScene = Readonly<{
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
}>;
/** What lies on a record. */
export type LabelScene = DeckScene &
	Readonly<{
		world: ShelfWorld;
		pose: ShelfPose;
		/** The radius of the play button in the middle. */
		button: number;
	}>;

/** The turntable of the Train page; only for the worker. */
export const TURNTABLE: Readonly<{
	/** How far both pictures reach above and below the box, in pixels of the page. */
	SPARE: number;
	/** The turntable under the record. */
	deck: (scene: DeckScene) => OffscreenCanvas;
	/** The light, the label with you in its world, and the arm; `you` is the picture of your pose. */
	over: (scene: LabelScene, you: ImageBitmap | null) => OffscreenCanvas;
}>;
