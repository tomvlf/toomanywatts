// SPDX-License-Identifier: Apache-2.0
// Pure geometry and words for the Athlete page's bottle (docs/prototypes/athlete/9-the-bottle.html),
// computed from the all-sports PMC series. No DOM here: the components render what these return.
import type { PmcPoint } from '../../application/queries/progress';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];

/** The fields a bottle reading needs: fitness (ctl) and form (tsb) of one day. */
export type BottleReading = Pick<PmcPoint, 'ctl' | 'tsb'>;

/**
 * Below this fitness a share of a near-zero number says nothing (a first ride would read
 * "Very tired"), so there is no form status yet.
 */
const MIN_FITNESS = 5;

/** Form as a share of fitness, in %. Null when unknown or read against too little fitness. */
export function formShare(point: BottleReading | null): number | null {
	if (!point || point.ctl === null || point.tsb === null || point.ctl < MIN_FITNESS) return null;
	return (point.tsb / point.ctl) * 100;
}

/** A status word and a plain line for the hero, from the day's form share. */
export type FormStatus = Readonly<{ word: string; line: string }>;

/**
 * The bands Intervals.icu draws on its fitness chart: form as a share of fitness, in %. The
 * words are the prototype's, kept as catalog keys and read when the status is shown.
 */
const BANDS: readonly { below: number; word: Word; line: Word }[] = [
	{ below: -30, word: 'form_very_tired', line: 'form_rest_first' },
	{ below: -10, word: 'form_training_well', line: 'form_tired_fitter' },
	{ below: 5, word: 'form_in_balance', line: 'form_room_for_more' },
	{ below: 20, word: 'form_fresh', line: 'form_good_day_hard' },
	{ below: Infinity, word: 'form_very_fresh', line: 'form_time_to_train' }
];

/** The status of one day; without a day or an estimate, an honest empty state. */
export function formStatus(point: BottleReading | null): FormStatus {
	const m = messages();
	if (!point) return { word: m.form_no_load, line: m.form_record_to_start };
	const share = formShare(point);
	if (share === null)
		return point.ctl === null || point.tsb === null
			? { word: '--', line: m.form_no_estimate }
			: { word: m.form_little_load, line: m.form_too_little };
	const band = BANDS.find((band) => share < band.below)!;
	return { word: m[band.word], line: m[band.line] };
}

/** Fuller is fresher: from 5% when worn out to 96% when rested; empty without an estimate. */
export function bottleFill(point: BottleReading | null): number {
	const share = formShare(point);
	if (share === null) return 0;
	return Math.min(0.96, Math.max(0.05, 0.5 + share / 95));
}

/* ---- the bottle drawing ---- */

/** One painted part of the bottle, in paint order. */
export type BottlePart = Readonly<{
	/** The token role the component maps to a color. */
	role: 'glass' | 'drink' | 'foam' | 'shade' | 'stripe' | 'tick' | 'cap' | 'cap-soft';
	/** The shape, in the drawing language of the web (SVG). */
	d: string;
	/** Parts inside the bottle outline are clipped to it. */
	clipped: boolean;
	/** How solid the color is: 1 is solid, 0 is invisible. */
	opacity?: number;
	/** Stroked instead of filled, with this width and round caps. */
	stroke?: number;
}>;

/**
 * The height of the water's surface in the bottle's own units, as the drink path starts it:
 * 230 when empty, 52 when full, plus the tilt of a waving surface.
 */
export const levelOf = (fill01: number, wave: boolean) => 230 - fill01 * 178 + (wave ? 5 : 0);

/* ---- the scenes behind the hero ---- */

/** A painted part of the scene, in paint order; the component maps roles to tokens. */
export type ScenePart = Readonly<{
	/** What it is; this decides its color. */
	role:
		'hill' | 'far' | 'ground' | 'road' | 'marking' | 'trunk' | 'near' | 'sky' | 'track' | 'lane';
	/** The shape, in the drawing language of the web (SVG). */
	d: string;
}>;
