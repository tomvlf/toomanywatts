// SPDX-License-Identifier: Apache-2.0
/** A picture for a page of w by h pixels; `wide` on a computer. */
type EmptyPicture = (w: number, h: number, wide: boolean) => string;

/** The pictures of pages without anything to show. */
export const EMPTY: Readonly<{
	/** The Time machine: you, and you in a month. */
	meet: EmptyPicture;
	/** Activities: a room with three empty frames. */
	wall: EmptyPicture;
	/** The heatmap: the first glowing road at night. */
	glow: EmptyPicture;
	/** Page not found: a dead end. */
	deadEnd: EmptyPicture;
}>;
