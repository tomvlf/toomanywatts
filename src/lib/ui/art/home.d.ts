// SPDX-License-Identifier: Apache-2.0
/** What kind of day it is; it decides the place, the colors and how the rider sits. */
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
export type HomeSteps = readonly (readonly [minutes: number, share: number])[];
/** Who is in the picture. */
export type HomePerson = 'man' | 'woman';

/** What the day in the picture is. */
export type HomeLook = Readonly<{
	/** The kind of day. */
	kind: HomeKind;
	/** The workout; needed for hard, medium, easy, long and run. */
	steps?: HomeSteps;
	/** Whether there will be minutes above the hills; leaves room for them. */
	written?: boolean;
	/** The session is done: arms up, and flags on the hills. */
	done?: boolean;
	/** The coach holds the session back: a closed road. */
	held?: boolean;
	/** A past day without a recording: only the bike. */
	absent?: boolean;
	/** The lights on the bike are on. */
	lamp?: boolean;
	/** It is night. */
	dark?: boolean;
	/** Man or woman, as chosen on the Athlete page. */
	who: HomePerson;
	/** How full the bottles are, from 0 to 1. */
	water: number;
}>;

/** The room for the picture, in pixels. */
export type HomeSize = Readonly<{
	/** The width of the picture. */
	w: number;
	/** The height of the picture. */
	h: number;
	/** Whether the panel stands beside the picture instead of over it. */
	wide: boolean;
	/** The top of the card that lies over the picture. */
	card: number;
	/** Where the words above end. */
	words: number;
	/** Whether there is a goal, so a road sign. */
	sign: boolean;
	/** The width of the balloon with the form; 0 without one. */
	balloon: number;
}>;

/** The drawn picture and the places of the words on it. */
export type HomePicture = Readonly<{
	/** The color of the words on this picture. */
	ink: string;
	/** The rider belongs to this place and does not travel to another day. */
	stays: boolean;
	/** Everything behind the rider. */
	land: string;
	/** The rider. */
	rider: string;
	/** What stands in front of the rider. */
	front: string;
	/** The tops of the hard parts, for the minutes above them. */
	tops: readonly Readonly<{ x: number; y: number; min: number }>[];
	/** The road sign: the middle of its lower edge, and its size; null without a goal. */
	sign: Readonly<{ x: number; y: number; size: number }> | null;
	/** The balloon with the form: the point it stands at, and on which side; null without a head. */
	says: Readonly<{ where: '' | 'after' | 'above'; x: number; y: number }> | null;
}>;

/** Home's drawings. */
export const HOME: Readonly<{
	/** The whole picture of a day. */
	picture: (look: HomeLook, size: HomeSize) => HomePicture;
	/** One day of the week as a small landscape of w by h pixels. */
	tile: (kind: Exclude<HomeKind, 'new'>, steps: HomeSteps | null, w: number, h: number) => string;
	/** The bottle in the balloon, for a box of 12 by 26 that starts at -6, -25. */
	bottle: (who: HomePerson, water: number) => string;
}>;
