// SPDX-License-Identifier: Apache-2.0
import type { MovingFigure } from './moving.js';
import type { Brush, Press } from './paint.js';
import type { SpotAt } from './road.js';

/** What a scene of the Coach road is made from. */
export type RoadSceneInput = Readonly<{
	/** The name of the goal's land, such as `fondo` or `open3`. */
	goalId: string;
	/** The sizes of the road, from `measureRoad`. */
	size: Readonly<Record<'w' | 'h' | 'top' | 'me' | 'rise' | 'step' | 'mid' | 'reach', number>>;
	/** Canvas pixels for one pixel of the page. */
	dpr: number;
	/** Where a place is on the page. */
	spot: SpotAt;
	goal: number;
	/** The planned minutes of each week. */
	weeks: readonly number[];
	/** The number of this week; null before the start and after the end. */
	current: number | null;
	/** The place of today. */
	now: number;
	/** Whether the plan has started. */
	started: boolean;
	/** Whether the panel stands beside the road. */
	wide: boolean;
	/** The one on the road, and the function that paints a moment of their stroke. */
	figure: MovingFigure;
	you: (ctx: Brush, phase: number, scale: number) => void;
}>;

/** A scene that can be drawn for every place once its drawings are painted. */
export type RoadSceneMade = Readonly<{
	draw: (at: number) => void;
	/** How far the signs of the weeks stand apart, in road widths. */
	lane: number;
	spot: SpotAt;
	/** Where the sign of this week stands beside and below you. */
	sign: Readonly<{ clear: number; below: number }>;
	/** Where the words of a week stand, in a pool; null when stones.ts decides. */
	label:
		| ((
				week: number,
				at: number
		  ) => Readonly<{ x: number; y: number; size: number; left: boolean }>)
		| null;
}>;

/** Makes a scene on a canvas; `press` collects what has to be painted first. */
export type RoadSceneMaker = (
	ctx: CanvasRenderingContext2D,
	press: Press,
	input: RoadSceneInput
) => RoadSceneMade;

/** The road to a goal over land. */
export const LANDROAD: Readonly<{ scene: RoadSceneMaker }>;
