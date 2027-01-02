// SPDX-License-Identifier: Apache-2.0
/** A label beside the body, in pixels. */
export type AthleteLabel = Readonly<{ x: number; y: number; w: number; h: number }>;

/** Left, top, width and height. */
export type ArtBox = readonly [x: number, y: number, w: number, h: number];

/** What the Athlete room draws around its measured labels. */
export type AthleteRoom = Readonly<{
	w: number;
	h: number;
	/** Where the figure stands, from body-layout.ts of the page. */
	place: Readonly<{ wide: boolean; high: number; z: number; cx: number; y(value: number): number }>;
	/** The sport whose view, clothes and gear this room has. */
	sport: 'ride' | 'run' | 'swim' | 'row';
	who: 'man' | 'woman';
	/** Moves the needle of the scale; null leaves it in the middle. */
	kg: number | null;
	/** The water in the bottle, from 0 to 1. */
	full: number;
	/** Heart rate, power or pace, and weight; a dotted line runs to each one that is there. */
	labels: Readonly<Partial<Record<'hr' | 'main' | 'kg', AthleteLabel>>>;
}>;

/** The Athlete page's drawing. */
export const ATHLETE: Readonly<{
	/** The room behind you and what is in front of you, with the places of you and the cat. */
	room: (room: AthleteRoom) => Readonly<{
		back: string;
		front: string;
		you: ArtBox;
		cat: ArtBox;
	}>;
	/** The picture of the cat, in cm around its feet. */
	CAT: ArtBox;
	/** The part of that picture with the tail, and how its frames lie in their file. */
	TAIL: Readonly<{ box: ArtBox; frames: number; columns: number }>;
}>;
