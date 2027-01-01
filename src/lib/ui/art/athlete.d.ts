// SPDX-License-Identifier: Apache-2.0
/** A label beside the body, in pixels. */
export type AthleteLabel = Readonly<{ x: number; y: number; w: number; h: number }>;

/** What the Athlete room draws around its measured labels. */
export type AthleteRoom = Readonly<{
	w: number;
	h: number;
	/** The height where the athlete stands. */
	floor: number;
	/** The round window. */
	pane: Readonly<{ x: number; y: number; r: number }>;
	who: 'man' | 'woman';
	run?: boolean;
	/** Moves the needle of the scale; null leaves it in the middle. */
	kg: number | null;
	/** The water in the bottle, from 0 to 1. */
	full: number;
	/** Heart rate, power or pace, and weight; a dotted line runs to each. */
	labels: Readonly<Record<'hr' | 'main' | 'kg', AthleteLabel>>;
	/** Another person, something behind them, and another view through the window. */
	you?: string;
	behind?: string;
	outside?: (view: Readonly<{ cx: number; cy: number; r: number; C: unknown }>) => string;
}>;

/** The Athlete page's drawing. */
export const ATHLETE: Readonly<{
	/** The athlete in their room, with the view, the bike or shoes, and the cat. */
	room: (room: AthleteRoom) => string;
}>;
