// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';
import type { DayScene } from './scene.js';
import type { SceneView, WorkoutSteps } from './scene-view.js';
import type { SidePose } from './sides.js';

/** What kind of day it is; it decides the place, the colors and how you look. */
export type HomeKind =
	| 'hard'
	| 'medium'
	| 'easy'
	| 'long'
	| 'run'
	| 'swim'
	| 'swimmedium'
	| 'swimhard'
	| 'row'
	| 'rowmedium'
	| 'rowhard'
	| 'rest'
	| 'goal'
	| 'new';
/** A workout as pairs: how many minutes, and how hard as a share of the threshold (1 is FTP). */
export type HomeSteps = WorkoutSteps;
/** Who is in the picture. */
export type HomePerson = 'man' | 'woman';

/** What the day in the picture is. */
export type HomeLook = Readonly<{
	/** The kind of day. */
	kind: HomeKind;
	/** The sport of the goal, for the day of the goal. */
	sport?: string;
	/** The workout; needed for hard, medium, easy, long and run. */
	steps?: HomeSteps;
	/** Whether there will be words above the mountains; leaves room for them. */
	written?: boolean;
	/** The session is done: arms up, and flags on the mountains. */
	done?: boolean;
	/** The coach holds the session back: a closed road. */
	held?: boolean;
	/** A past day without a recording: only the bike. */
	absent?: boolean;
}>;

/** The room for the picture, in pixels. */
export type HomeSize = Readonly<{
	w: number;
	h: number;
	/** The width that the card beside it leaves free. */
	free: number;
	/** The top of the card that lies over the picture. */
	foot: number;
	/** Where the words above end. */
	words: number;
	/** Whether the card stands beside the picture instead of over its foot. */
	wide: boolean;
	/** Canvas pixels for one pixel of the page. */
	q: number;
}>;

/** A measured day: what you look like, the colors of the place, and what the worker has to paint. */
export type HomeStage = Readonly<{
	look: HomeLook;
	sport: string;
	/** Null when nobody was there. */
	figure: SidePose | null;
	water: boolean;
	free: number;
	foot: number;
	view: SceneView;
	ink: string;
	sky: string;
	floor: string;
	scene: DayScene;
}>;
/** A box: left, top, right, bottom. */
export type HomeBox = readonly [left: number, top: number, right: number, bottom: number];
/** Where the words go. */
export type HomeWords = Readonly<{
	/** The sign with the goal. */
	board: Readonly<{ x: number; y: number; w: number; h: number }> | null;
	/** The bubble with the form, and where its point is from its left. */
	bubble: Readonly<{ x: number; y: number; tail: number }> | null;
	/** The tops of the hard parts, just above them. */
	tops: readonly Readonly<{ x: number; y: number }>[];
	/** What no other words may cover. */
	taken: readonly HomeBox[];
}>;
/** A day that is ready to be copied onto the canvas. */
export type HomeDay = Readonly<{
	now: HomeStage;
	layers: readonly ImageBitmap[];
	/** You standing still, and the sheet of you in motion; null when there is none. */
	picture: ImageBitmap | null;
	moves: ImageBitmap | null;
}>;

/** Home's drawings. */
export const HOME: Readonly<{
	/** What you look like in motion, for poses that only stand still. */
	MOVING: Readonly<Partial<Record<SidePose, SidePose>>>;
	/** The bottle in the bubble with the form, for a box of 12 by 26 that starts at -6, -25. */
	bottle: (full: number) => string;
	stage: (look: HomeLook, size: HomeSize) => HomeStage;
	words: (
		stage: HomeStage,
		sizes: Readonly<{
			sign: readonly [w: number, h: number] | null;
			says: readonly [w: number, h: number] | null;
			/** How far the title and the line under it reach. */
			reach: number;
		}>
	) => HomeWords;
	/** Whether two boxes touch. */
	hit: (a: HomeBox, b: HomeBox, room?: number) => boolean;
	still: (
		ctx: Brush,
		now: HomeStage,
		more: Readonly<{
			layers: readonly ImageBitmap[];
			picture: ImageBitmap | null;
			board?: HomeWords['board'];
			phase?: number | null;
			aside?: number;
		}>
	) => void;
	between: (
		ctx: Brush,
		from: HomeDay,
		to: HomeDay,
		moment: Readonly<{ t: number; phase: number; hedge: ImageBitmap | null }>
	) => void;
}>;
