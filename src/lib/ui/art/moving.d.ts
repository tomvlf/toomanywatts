// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';

/** A figure that moves on the Coach road. */
export type MovingFigure = 'swimmer' | 'rower' | 'cyclist' | 'runner';

/** The figures that move, and the copying of one of their frames. */
export const MOVING: Readonly<{
	FIGURES: Readonly<
		Record<
			MovingFigure,
			Readonly<{
				frames: number;
				columns: number;
				box: readonly [x: number, y: number, w: number, h: number];
				strokes: number;
			}>
		>
	>;
	frame: (
		ctx: Brush,
		figure: MovingFigure,
		sheets: readonly ImageBitmap[],
		phase: number,
		scale: number
	) => void;
}>;
