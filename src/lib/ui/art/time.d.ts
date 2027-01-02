// SPDX-License-Identifier: Apache-2.0
import type { Brush } from './paint.js';
import type { ClimbName, PlaceName, SceneView } from './scene-view.js';
import type { SidePose } from './sides.js';

/** One of the two: you today, or you on the other day. */
export type TimeWho = 'now' | 'then';
/** The races, by the names of the places on the page. */
export type RaceName =
	| 'flat'
	| 'five'
	| 'ten'
	| 'halfway'
	| 'city'
	| 'swim1500'
	| 'open3'
	| 'open5'
	| 'row2000'
	| 'head'
	| 'rowhalf';
/** The size of a picture in pixels, with `q` canvas pixels for each of them. */
type Size = Readonly<{ w: number; h: number; q: number }>;
/** The size of a picture and its sport; `low` is where the words on it end. */
type Asked = Size & Readonly<{ sport: string; low: number }>;
/** A box: left, top, right, bottom. */
type Box = readonly [left: number, top: number, right: number, bottom: number];

/**
 * The land behind the numbers: `top` is its first hill, `first` the top of the first of the `n` rows and
 * `row` the height of each.
 */
export type NumbersScene = Size &
	Readonly<{
		kind: 'numbers';
		sport: string;
		water: boolean;
		top: number;
		first: number;
		row: number;
		n: number;
		/** How large things are; 1 on a phone. */
		size: number;
	}>;
/** A mountain with a road; `sky` is where the words end. */
export type ClimbScene = Size & Readonly<{ kind: 'climb'; name: ClimbName; sky: number }>;
/** The land of a race with its finish. */
export type RaceScene = Readonly<{
	kind: 'race';
	place: PlaceName;
	view: SceneView;
	/** The foot of the post, how high it is, and the size of the flag. */
	flag: Readonly<{ x: number; y: number; high: number; s: number }>;
}>;
/** The hill of your power; `now` holds its heights. */
export type PowerScene = Size &
	Readonly<{
		kind: 'power';
		sport: string;
		water: boolean;
		size: number;
		sky: number;
		now: readonly number[];
	}>;
/** The land behind the bottles, with the wall whose top is at `top`. */
export type BottlesScene = Readonly<{
	kind: 'bottles';
	sport: string;
	place: PlaceName;
	view: SceneView;
	top: number;
}>;
/** What the worker paints for the Time machine. */
export type TimeScene = NumbersScene | ClimbScene | RaceScene | PowerScene | BottlesScene;

/** The color of the words, of the sky behind them and of the ground at the foot. */
export type TimeLook = Readonly<{ ink: string; sky: string; floor: string }>;
/** Where someone is: `k` is pixels for one cm, `turn` the slope, and `flip` -1 looks to the left. */
export type TimePlace = Readonly<{
	x: number;
	y: number;
	k: number;
	flip?: number;
	turn?: number;
	figure: SidePose;
}>;
/** The measured numbers. */
export type NumbersStage = TimeLook &
	Readonly<{
		scene: NumbersScene;
		sport: string;
		top: number;
		/** Where the first row begins, and how high each one is. */
		first: number;
		row: number;
		/** The middle of the road at a height, for the names of the rows. */
		road: (y: number) => number;
		then: TimePlace;
		now: TimePlace;
		/** The color of the sunny side; `floor` is that of the other side. */
		light: string;
	}>;
/** A measured climb or race. */
export type CourseStage = TimeLook &
	Readonly<{
		scene: ClimbScene | RaceScene;
		low: number;
		sport: string;
		figures: Readonly<Record<TimeWho, SidePose>>;
		/** Where someone is who is `share` as fast as the first, after `t` of the way. */
		place: (who: TimeWho, share: number, t?: number) => TimePlace;
		label: Readonly<{ up: number; aside: number; middle: number }>;
		/** The cloth of the flag, which no label covers; null without one. */
		flag: Box | null;
	}>;
/** The measured hill of your power. */
export type PowerStage = TimeLook & Readonly<{ scene: PowerScene; sport: string; low: number }>;
/** The measured bottles. */
export type BottlesStage = TimeLook &
	Readonly<{
		scene: BottlesScene;
		sport: string;
		foot: number;
		most: number;
		at: Readonly<Record<TimeWho, number>>;
		names: number;
	}>;
/** A bottle: how high and how full, both from 0 to 1. */
export type TimeBottle = Readonly<{ high: number; full: number }>;
/** The painted layers of the land; empty when the painting failed. */
type Layers = Readonly<{ layers: readonly ImageBitmap[] }>;

/** The four pictures of the Time machine. */
export const TIME: Readonly<{
	/** The shape of each mountain: its hairpins, how broad it is, and how much a low hill takes. */
	CLIMBS: Readonly<
		Record<ClimbName, Readonly<{ bends: readonly number[]; wide: number; low: number }>>
	>;
	/** The land of each race. */
	RACES: Readonly<Record<RaceName, PlaceName>>;
	/** How many pixels there are between two heights of a line. */
	STEP: number;
	/** How round a mountain is. */
	STEEP: number;
	/** The colors of one of the four pictures; `name` is the climb or the race. */
	look: (
		picture: 'numbers' | 'course' | 'power' | 'bottles',
		sport: string,
		name?: ClimbName | RaceName
	) => TimeLook;
	numbers: (
		asked: Asked &
			Readonly<{
				n: number;
				/** The least height of a row. */
				least: number;
				/** How far to the right the last line of the words goes. */
				reach: number;
			}>
	) => NumbersStage;
	/** The line of the first hill in the picture of the numbers. */
	crest: (v: Readonly<{ top: number; size: number }>) => (x: number) => number;
	/** The road between both days: its middle and its width at a height. */
	way: (v: Readonly<{ w: number; h: number; top: number; size: number }>) => Readonly<{
		x: (y: number) => number;
		wide: (y: number) => number;
	}>;
	/** A mountain: its size, its place and its road. */
	mountain: (v: Readonly<{ name: ClimbName; w: number; h: number; sky: number }>) => Readonly<{
		size: number;
		base: number;
		top: number;
		high: number;
		half: number;
		x: number;
		points: readonly Readonly<{ x: number; y: number; v: number }>[];
		wide: (v: number) => number;
		at: (share: number) => Readonly<{ x: number; y: number; way: number }>;
	}>;
	/** Measures a climb or a race. */
	course: (asked: Asked & Readonly<{ name: ClimbName | RaceName }>) => CourseStage;
	/** Where the names of both of you go; the first one of `people` is ahead. */
	labels: (
		stage: CourseStage,
		people: readonly Readonly<{ at: TimePlace; size: readonly [wide: number, high: number] }>[],
		w: number
	) => Readonly<{ left: number; top: number }>[];
	/** A line from its heights. */
	line: (heights: readonly number[]) => (x: number) => number;
	/** The room for the hill of your power, and for the row with the times under it. */
	room: (v: Readonly<{ sport: string; w: number; h: number; low: number }>) => Readonly<{
		size: number;
		k: number;
		high: number;
		side: number;
		top: number;
		bottom: number;
		foot: number;
	}>;
	power: (asked: Asked & Readonly<{ heights: readonly number[] }>) => PowerStage;
	/** You on today's line at `x`, and how high you stand above it. */
	onHill: (stage: PowerStage, x: number) => TimePlace & Readonly<{ high: number }>;
	bottles: (asked: Asked) => BottlesStage;
	paintNumbers: (
		ctx: Brush,
		stage: NumbersStage,
		more: Layers & Readonly<Record<TimeWho, ImageBitmap | null>>
	) => void;
	/** With a `phase`, the pictures are the sheets of you in motion. */
	paintCourse: (
		ctx: Brush,
		stage: CourseStage,
		more: Layers &
			Readonly<{
				people: readonly Readonly<{
					at: TimePlace;
					picture: ImageBitmap | null;
					/** You on the other day. */
					other: boolean;
				}>[];
				phase?: number | null;
			}>
	) => void;
	/** `then` holds the heights of the other day, or null; `x` is the chosen time. */
	paintPower: (
		ctx: Brush,
		stage: PowerStage,
		more: Layers &
			Readonly<{ picture: ImageBitmap | null; then: readonly number[] | null; x: number }>
	) => void;
	paintBottles: (
		ctx: Brush,
		stage: BottlesStage,
		more: Layers & Readonly<Record<TimeWho, TimeBottle>>
	) => void;
}>;
