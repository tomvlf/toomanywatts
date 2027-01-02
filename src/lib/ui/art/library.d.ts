// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';
import type { SlideScene } from './scene.js';
import type { PlaceName, SceneView } from './scene-view.js';
import type { SidePose } from './sides.js';

/** How hard, as the page asks it. */
export type LibraryEffort = 'easy' | 'medium' | 'hard' | 'all-out';
/** The measured land: where you can be, its colors, and what the worker has to paint. */
export type LibraryStage = Readonly<{
	figure: SidePose;
	water: boolean;
	/** The room at both ends of the road, in pixels. */
	edge: number;
	view: SceneView;
	ink: string;
	sky: string;
	floor: string;
	scene: SlideScene;
}>;

/** The Library's drawings. */
export const LIBRARY: Readonly<{
	/** The land of a sport and an effort, and the color of the ground under it. */
	place: (sport: string, effort: LibraryEffort) => PlaceName;
	floorOf: (place: PlaceName) => string;
	stage: (
		sport: string,
		effort: LibraryEffort,
		size: Readonly<{
			/** The width, and the height above the bars. */
			w: number;
			h: number;
			/** Where the words above the land end. */
			words: number;
			/** Canvas pixels for one pixel of the page. */
			q: number;
			/** Where the stones stand, as shares of the road. */
			stones: readonly number[];
		}>
	) => LibraryStage;
	/** How far from the left a share of the road is. */
	xOf: (stage: LibraryStage, share: number) => number;
	paint: (
		ctx: Brush,
		now: LibraryStage,
		more: Readonly<{
			layers: readonly ImageBitmap[];
			/** You standing still, or with a `phase` the sheet of you in motion. */
			picture: ImageBitmap | null;
			/** What stands on the stones. */
			labels: readonly string[];
			x: number;
			phase?: number | null;
		}>
	) => void;
}>;
