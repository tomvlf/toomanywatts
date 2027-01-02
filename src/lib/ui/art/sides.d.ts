// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';
import type { SceneView } from './scene-view.js';

/** Every way you can be seen from the side. */
export type SidePose =
	| 'steady'
	| 'easy'
	| 'climb'
	| 'wait'
	| 'bike'
	| 'won'
	| 'run'
	| 'ran'
	| 'stands'
	| 'swim'
	| 'row'
	| 'machine'
	| 'above'
	| 'rest';

/** The poses of you from the side, and the white water around a swimmer. */
export const SIDES: Readonly<{
	POSES: Readonly<
		Record<
			SidePose,
			Readonly<{
				/** The box of the picture in cm, and what in it stands on your place. */
				box: readonly [x: number, y: number, w: number, h: number];
				middle: number;
				/** The middle of the head, in cm aside and above the ground. */
				head: readonly [aside: number, up: number];
				/** Whether there are pictures of a whole turn. */
				moves?: boolean;
			}>
		>
	>;
	/** The pose for a sport and an effort. */
	pose: (sport: string, effort: string) => SidePose;
	/** Copies the still picture, or with a `phase` one moment from the sheet with a whole turn. */
	draw: (ctx: Brush, name: SidePose, picture: ImageBitmap, phase?: number | null) => void;
	/** Puts you on the road or the water of a view, along its slope; nothing without a picture. */
	ride: (
		ctx: Brush,
		v: Pick<SceneView, 'w' | 'k' | 'cx' | 'base' | 'slope' | 'roll'>,
		you: Readonly<{
			figure: SidePose;
			picture: ImageBitmap | null;
			phase?: number | null;
			x?: number;
			y?: number;
		}>
	) => void;
	/** The white water around a swimmer whose shoulders are at [x, y]; `k` is pixels per cm. */
	foam: (ctx: Brush, x: number, y: number, k: number, phase?: number) => void;
	/** The same seen from above, in cm around the shoulders. */
	wake: (ctx: Brush, phase?: number) => void;
}>;
