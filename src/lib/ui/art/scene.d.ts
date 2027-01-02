// SPDX-License-Identifier: Apache-2.0
import type { ClimbName, Peak, PlaceName, SceneView } from './scene-view.js';
import type { TimeScene } from './time.js';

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
/** The land of the Library, where you slide along the road. */
export type SlideScene = Readonly<{
	place: PlaceName;
	view: SceneView;
	/** Where the stones stand that count the hours, in pixels from the left. */
	stones: readonly number[];
	water: boolean;
	/** An all-out effort on the water, which has no place of its own. */
	red: boolean;
	/** The plain ground at the foot. */
	floor: string;
}>;
/** A small picture of a place. */
export type MiniScene = Readonly<{
	place: PlaceName | ClimbName;
	peaks: readonly Peak[];
	w: number;
	h: number;
	q: number;
	/** An all-out effort on the water, which has no place of its own. */
	red?: boolean;
}>;
/** The bushes between two days: the size of you, the sharpness and the color of the ground. */
export type HedgeScene = Readonly<{ k: number; q: number; floor: string }>;

/** The painting of whole landscapes; only for the worker. */
export const SCENE: Readonly<{
	/** Three layers that end at the foot of the scene: far away, near, and in front of you. */
	day: (scene: DayScene, bike: ImageBitmap | null) => OffscreenCanvas[];
	/** Two layers: behind you, and in front of you. */
	slide: (scene: SlideScene) => OffscreenCanvas[];
	/** The land of one picture of the Time machine, in the layers that its page copies. */
	time: (scene: TimeScene) => OffscreenCanvas[];
	hedge: (scene: HedgeScene) => OffscreenCanvas;
	mini: (scene: MiniScene) => OffscreenCanvas;
}>;
