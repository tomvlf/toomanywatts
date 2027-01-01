// SPDX-License-Identifier: Apache-2.0
import type { Effort } from '$lib/shared-kernel/effort';

/** The landscape of one effort. */
export type LibraryLand = Readonly<{
	/** The width in pixels. */
	w: number;
	/** The height in pixels. */
	h: number;
	/** The height of the road at x, from the top. */
	y: (x: number) => number;
	/** Where the dark ground under the buttons starts. */
	foot: number;
	/** The color of that ground. */
	floor: string;
	/** The size of things: 1 on a phone, 1.46 when w is over 420, 0.42 on a button. */
	s: number;
	/** Whether it is the small picture on a button. */
	small?: boolean;
}>;

/** The Library's drawings. */
export const LIBRARY: Readonly<{
	/** The land of one effort, with its road. */
	scene: (effort: Effort, land: LibraryLand) => string;
	/** The rider for one effort; place it with the transform of `stand`. */
	rider: (effort: Effort, who?: 'man' | 'woman') => string;
	/** Where the rider stands when the handle is at x. */
	stand: (
		effort: Effort,
		land: Pick<LibraryLand, 'w' | 'y' | 's'>,
		x: number
	) => Readonly<{ x: number; y?: number; move: string }>;
}>;
