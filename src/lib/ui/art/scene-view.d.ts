// SPDX-License-Identifier: Apache-2.0
import type { GoalSport } from './goal-names';

/** Every landscape that exists: a kind of day, or an all-out effort in the Library. */
export type PlaceName =
	| 'hard'
	| 'allout'
	| 'medium'
	| 'easy'
	| 'long'
	| 'run'
	| 'rest'
	| 'goal'
	| 'new'
	| 'swim'
	| 'swimmedium'
	| 'swimhard'
	| 'row'
	| 'rowmedium'
	| 'rowhard';
/** The climbs of the Time machine. */
export type ClimbName = 'ventoux' | 'alpe' | 'galibier' | 'huy';
/** A workout as pairs: how many minutes, and how hard as a share of the threshold (1 is FTP). */
export type WorkoutSteps = readonly (readonly [minutes: number, share: number])[];
/** One mountain: its middle and half its width as shares of the page, and its height from 0 to 1. */
export type Peak = Readonly<{ x: number; half: number; h: number; hard: boolean }>;
/** The size of a page and where you are in it: plain numbers, so a worker can have them too. */
export type SceneView = Readonly<{
	w: number;
	h: number;
	/** Canvas pixels for one pixel of the page. */
	q: number;
	/** Pixels for one cm of you. */
	k: number;
	/** Where you stand, and how steep the road is there. */
	cx: number;
	base: number;
	slope: number;
	/** How high the waves in the road are; none when it is missing. */
	roll?: number;
	/** The height of the horizon. */
	hz: number;
	/** The highest place for the mountains; the words are above it. */
	sky: number;
	peaks: readonly Peak[];
}>;
/** What a landscape looks like and how it is measured. */
export const VIEW: Readonly<{
	LOOKS: Readonly<
		Record<PlaceName | ClimbName, Readonly<{ ink: string; sky: string; floor: string }>>
	>;
	peaksOf: (steps: WorkoutSteps, between?: readonly [from: number, to: number]) => Peak[];
	tops: (
		v: SceneView
	) => readonly Readonly<{ x: number; y: number; half: number; high: number; hard: boolean }>[];
	roadOf: (v: Pick<SceneView, 'base' | 'cx' | 'slope' | 'roll' | 'w'>) => (x: number) => number;
	/** The foot and the size of a milestone beside the road, or of a buoy on the water. */
	stoneAt: (v: SceneView, x: number, water: boolean) => Readonly<{ y: number; s: number }>;
	/** How large things are in the picture of a season, and you in it, in pixels for one cm. */
	seasonOf: (
		picture: Readonly<{ w: number; h: number; sport?: GoalSport }>
	) => Readonly<{ size: number; k: number }>;
	/** Where you stand on the line of a season at `x`, with both wheels on the road. */
	onSeason: (
		y: (x: number) => number,
		you: Readonly<{ x: number; k: number; sport: GoalSport }>
	) => Readonly<{ k: number; cx: number; base: number; slope: number }>;
}>;
