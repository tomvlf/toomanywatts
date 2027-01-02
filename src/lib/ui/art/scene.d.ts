// SPDX-License-Identifier: Apache-2.0
import type { Peak, PlaceName, SceneView } from './scene-view.js';

/** The land of one day on Home. */
export type DayScene = Readonly<{
	place: PlaceName;
	view: SceneView;
	/** How far down the page shows it, in pixels; the rest is behind the card. */
	high: number;
	/** The work is done: flags on the tops. */
	done: boolean;
	/** The coach holds the day back: dark clouds and a closed road. */
	held: boolean;
	/** Nobody was there: the place without its colors. */
	absent: boolean;
}>;
/** A small picture of a place. */
export type MiniScene = Readonly<{
	place: PlaceName;
	peaks: readonly Peak[];
	w: number;
	h: number;
	q: number;
}>;
/** The bushes between two days: the size of you, the sharpness and the color of the ground. */
export type HedgeScene = Readonly<{ k: number; q: number; floor: string }>;

/** The painting of whole landscapes; only for the worker. */
export const SCENE: Readonly<{
	/** Three layers that end at the foot of the scene: far away, near, and in front of you. */
	day: (scene: DayScene, bike: ImageBitmap | null) => OffscreenCanvas[];
	hedge: (scene: HedgeScene) => OffscreenCanvas;
	mini: (scene: MiniScene) => OffscreenCanvas;
}>;
