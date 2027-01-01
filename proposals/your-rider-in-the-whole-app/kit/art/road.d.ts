// SPDX-License-Identifier: Apache-2.0
import type { GoalLook } from './goals.js';

/** Where a place on the road is for a bike at `at`: `spot` of road.ts, for one size. */
export type SpotAt = (
	place: number,
	at: number
) => Readonly<{ d: number; s: number; x: number; y: number }>;
/** The land of a season: a drawing and the function that moves it. */
export interface RoadDrawing {
	/** The drawing, made once. It is empty until `move` has placed everything. */
	readonly art: string;
	/** The box it is made for. */
	readonly box: readonly [x: number, y: number, w: number, h: number];
	/** Places everything for a bike at `at`, or one alternating half of a water drawing. */
	move(svg: SVGSVGElement, at: number, part?: 0 | 1 | null): void;
}
/** The road to the goal, seen from the bike, for a page where you pull it towards you. */
export const ROAD: {
	/** The land for one size and one season. */
	land(
		input: Readonly<{
			/** The sizes of the road, from `measureRoad`. */
			size: Readonly<Record<'w' | 'h' | 'top' | 'me' | 'rise' | 'step' | 'mid', number>>;
			/** Where a place is on the page. */
			spot: SpotAt;
			/** The place of the goal. */
			goal: number;
			/** The planned minutes of each week. */
			weeks: readonly number[];
			/** The number of this week; null before the start and after the end. */
			current: number | null;
			/** The place of today. */
			now: number;
			/** Whether the plan has started. */
			started?: boolean;
			/** Whether the panel stands beside the road. */
			wide?: boolean;
			/** The land of the goal. */
			look: GoalLook;
		}>
	): RoadDrawing;
	/** The stone of one week: its middle, its foot and its height, in pixels. */
	stone(
		input: Readonly<{
			/** Its planned minutes. */
			minutes: number;
			/** The minutes of the largest week. */
			most: number;
			/** Its place on the road. */
			place: number;
			/** The place of the bike. */
			at: number;
			/** Where a place is on the page. */
			spot: SpotAt;
			/** How large things are drawn: 1.3 on a wide page, else 1. */
			u?: number;
			/** How much wider than a road the lane on water is. */
			lane?: number;
		}>
	): Readonly<{ side: 1 | -1; x: number; foot: number; high: number }>;
	/** You from behind, with the wheels or the foot on [0, 0]; about 174 high and 76 wide. */
	rider(who?: 'man' | 'woman', run?: boolean): string;
};
