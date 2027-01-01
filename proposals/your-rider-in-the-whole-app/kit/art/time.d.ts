// SPDX-License-Identifier: Apache-2.0
/** The climbs and races of the Time machine, by the names of their palettes. */
export type TimePlace =
	'ventoux' | 'alpe' | 'galibier' | 'huy' | 'flat' | 'five' | 'ten' | 'halfway' | 'city';
/** A box on the page, in pixels. */
export type TimeBox = Readonly<{ x: number; y: number; w: number; h: number }>;
/** The middle of a road and half its width there. */
export type TimeRoad = readonly Readonly<{ x: number; y: number; w: number }>[];
/** Another landscape behind the bottles of a sport on the water. */
export type TimeBehind = (
	view: Readonly<{
		w: number;
		h: number;
		u: number;
		ground: number;
		wall: number;
		land: (free: (x: number, y: number, r: number) => boolean) => string;
	}>
) => string;

/** The Time machine's drawings. */
export const TIME: Readonly<{
	/** One climb or race. */
	place: (
		id: TimePlace,
		room: Readonly<{
			/** The width of the picture. */
			w: number;
			/** The height of the picture. */
			h: number;
			/** How far below the top the road's own box starts. */
			top: number;
			/** The size of things: 1.89 when w is over 500, else 1. */
			u: number;
			/** The road from the start to the flag, inside that box. */
			road: TimeRoad;
			/** The mountain the road climbs; null for a road without one. */
			mount: Readonly<{ x: number; top: number; base: number; half: number }> | null;
		}>
	) => string;
	/** The two sides behind the numbers. */
	numbers: (
		room: Readonly<{
			w: number;
			h: number;
			/** The crest from the top down. */
			road: TimeRoad;
			/** The numbers from the top down: their height, and where their three parts lie. */
			rows: readonly Readonly<{ y: number; left: number; right: number; then: number }>[];
			run: boolean;
		}>
	) => string;
	/** The land under the two power lines. */
	power: (
		room: Readonly<{
			w: number;
			h: number;
			/** Today's line as points, from the shortest to the longest time. */
			now: readonly (readonly [number, number])[];
			/** The line of a year ago. */
			then: readonly (readonly [number, number])[];
			/** Where the ground with the times starts. */
			foot: number;
			/** The words that clouds stay away from. */
			words: readonly TimeBox[];
			run: boolean;
		}>
	) => string;
	/** The table with the bottle of a year ago and the one of today. */
	bottles: (
		room: Readonly<{
			w: number;
			h: number;
			/** Corner, size (1 is 120 by 240) and the height of the water in those units. */
			pair: readonly Readonly<{ x: number; y: number; k: number; level: number }>[];
			run: boolean;
			/** Another view behind the wall; null keeps the usual countryside. */
			behind?: TimeBehind | null;
		}>
	) => string;
}>;
