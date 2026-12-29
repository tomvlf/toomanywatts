// SPDX-License-Identifier: Apache-2.0
/** The nine goals, by the names of their palettes in poster.ts. */
export type PosterName =
	| 'route'
	| 'fondo'
	| 'century'
	| 'holiday'
	| 'mountain'
	| 'half'
	| 'marathon'
	| 'trail'
	| 'fitness';

/** The goal posters. */
export const POSTERS: Readonly<{
	/** One poster for a box of w by h pixels; it draws itself wide, tall or small. */
	draw: (goal: PosterName, w: number, h: number) => string;
}>;
