// SPDX-License-Identifier: Apache-2.0
// Pure geometry and words for the Athlete page's bottle (docs/prototypes/athlete/9-the-bottle.html),
// computed from the all-sports PMC series. No DOM here: the components render what these return.
import type { PmcPoint } from '../../application/queries/progress';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];

/** The fields a bottle reading needs: fitness (ctl) and form (tsb) of one day. */
export type BottleReading = Pick<PmcPoint, 'ctl' | 'tsb'>;

/** One day in milliseconds. */
const DAY_MS = 86_400_000;

/** The UTC date of a PMC day number. */
const dateOf = (day: number) => new Date(day * DAY_MS);

/**
 * The last day of each month the series covers, oldest first, at most twelve; the newest is
 * today, so the current month shows even mid-month. A series that starts mid-month contributes
 * that partial month's last day. Days after today (a wrong clock on a device) never count.
 */
export function monthEnds(days: readonly PmcPoint[], today: number): PmcPoint[] {
	return days
		.filter(
			(d) =>
				d.day <= today &&
				(d.day === today || dateOf(d.day + 1).getUTCMonth() !== dateOf(d.day).getUTCMonth())
		)
		.slice(-12);
}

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

/** The fittest month end in the shelf, the scale the bottle heights read against. */
export function fittestEnd(ends: readonly PmcPoint[]): number {
	return Math.max(0, ...ends.map((d) => d.ctl ?? 0));
}

/**
 * Bigger is fitter: the bottle's height follows fitness against the fittest month end. Without
 * an estimate the bottle keeps a neutral height so an empty shelf still reads as bottles.
 */
export function bottleSize(point: PmcPoint | null, most: number): number {
	if (!point || point.ctl === null || most <= 0) return 0.62;
	return point.ctl / most;
}

/** Fuller is fresher: from 5% when worn out to 96% when rested; empty without an estimate. */
export function bottleFill(point: BottleReading | null): number {
	const share = formShare(point);
	if (share === null) return 0;
	return Math.min(0.96, Math.max(0.05, 0.5 + share / 95));
}

/** A number as shown: `--` when missing, rounded, with a true minus sign. */
export function showNumber(value: number | null | undefined): string {
	if (value === null || value === undefined || !Number.isFinite(value)) return '--';
	return String(Math.round(value)).replace('-', '−');
}

/* ---- the bottle drawing ---- */

/** The bottle's outline in a 120 by 234 box, cap included. */
export const BOTTLE_BODY =
	'M22 62C22 50 30 47 34 42H86C90 47 98 50 98 62V108C98 114 91 117 91 123C91 129 98 132 98 138V214C98 226 92 232 82 232H38C28 232 22 226 22 214V138C22 132 29 129 29 123C29 117 22 114 22 108z';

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

/** The cap, in paint order: collar, neck, and the drink-colored sip top. */
const CAP: readonly Omit<BottlePart, 'clipped'>[] = [
	{ role: 'cap', d: 'M30 42V33a7 7 0 0 1 7-7H83a7 7 0 0 1 7 7V42z' },
	{ role: 'cap-soft', d: 'M46 26V18a4 4 0 0 1 4-4H70a4 4 0 0 1 4 4V26z' },
	{ role: 'drink', d: 'M52 14V7a5 5 0 0 1 5-5H63a5 5 0 0 1 5 5V14z' }
];

/**
 * The height of the water's surface in the bottle's own units, as the drink path starts it:
 * 230 when empty, 52 when full, plus the tilt of a waving surface.
 */
export const levelOf = (fill01: number, wave: boolean) => 230 - fill01 * 178 + (wave ? 5 : 0);

/**
 * The bottle at one fill level, in paint order. `wave` adds the surface tilt and the three
 * measure ticks of the big bottle; the shelf bottles are still.
 */
export function bottleParts(fill01: number, wave: boolean): BottlePart[] {
	const top = 230 - fill01 * 178;
	const tilt = wave ? 5 : 0;
	const parts: BottlePart[] = [
		{ role: 'glass', d: BOTTLE_BODY, clipped: false, opacity: 0.78 },
		{
			role: 'drink',
			d: `M10 ${top + tilt}Q35 ${top - tilt * 2} 60 ${top}T110 ${top - tilt}V240H10z`,
			clipped: true
		},
		{
			role: 'foam',
			d: `M10 ${top + tilt}Q35 ${top - tilt * 2} 60 ${top}T110 ${top - tilt}v6Q85 ${top + 6 + tilt * 2} 60 ${top + 6}T10 ${top + tilt + 7}z`,
			clipped: true
		},
		{ role: 'shade', d: 'M80 40H110V240H80z', clipped: true, opacity: 0.1 },
		{ role: 'stripe', d: 'M31 56V104M31 144V206', clipped: true, opacity: 0.75, stroke: 6 }
	];
	if (wave)
		for (const p of [0.25, 0.5, 0.75])
			parts.push({
				role: 'tick',
				d: `M${p === 0.5 ? 74 : 80} ${230 - p * 178}H92`,
				clipped: false,
				opacity: 0.55,
				stroke: 2.5
			});
	for (const cap of CAP) parts.push({ ...cap, clipped: false });
	return parts;
}

/* ---- the scenes behind the hero ---- */

/** A painted part of the scene, in paint order; the component maps roles to tokens. */
export type ScenePart = Readonly<{
	/** What it is; this decides its color. */
	role:
		'hill' | 'far' | 'ground' | 'road' | 'marking' | 'trunk' | 'near' | 'sky' | 'track' | 'lane';
	/** The shape, in the drawing language of the web (SVG). */
	d: string;
}>;

/** The base.css token of each scene role, per world. */
export const SCENE_TOKENS: Readonly<
	Record<'ride' | 'run', Readonly<Partial<Record<ScenePart['role'], string>>>>
> = {
	ride: {
		hill: '--athlete-ride-hill',
		far: '--athlete-ride-far',
		ground: '--athlete-ride-ground',
		road: '--athlete-ride-road',
		marking: '--athlete-marking',
		trunk: '--athlete-ride-trunk',
		near: '--athlete-ride-near'
	},
	run: {
		sky: '--athlete-run-sky',
		ground: '--athlete-run-ground',
		track: '--athlete-run-track',
		lane: '--athlete-marking'
	}
};

/** Rounds to one decimal. */
const n1 = (v: number) => Math.round(v * 10) / 10;

/** A road through the forest, seen from the saddle; `h` ends where the shelf begins. */
export function forestScene(w: number, h: number): ScenePart[] {
	const sky = h * 0.44;
	const deep = h - sky;
	/** From a share of the width to pixels. */
	const X = (v: number) => n1(v * w);
	/** From a share of the depth to pixels. */
	const Y = (v: number) => n1(sky + v * deep);
	/** A pine with its foot at x, y; the nearer, the bigger. */
	const pine = (x: number, y: number, tall: number, role: 'far' | 'near'): ScenePart[] => {
		const [cx, foot, u] = [x * w, sky + y * deep, tall * h];
		/** One layer of branches of the fir tree. */
		const tier = (top: number, low: number, half: number) =>
			`M${n1(cx)} ${n1(foot - u * top)}L${n1(cx + u * half)} ${n1(foot - u * low)}H${n1(cx - u * half)}z`;
		return [
			{
				role: 'trunk',
				d: `M${n1(cx - u * 0.03)} ${n1(foot)}V${n1(foot - u * 0.2)}H${n1(cx + u * 0.03)}V${n1(foot)}z`
			},
			{ role, d: `${tier(1, 0.6, 0.15)}${tier(0.8, 0.36, 0.21)}${tier(0.58, 0.12, 0.27)}` }
		];
	};
	/** Both road edges as two curves each: x over the width, y from the horizon down. */
	const LEFT = [
		[
			[0.585, 0],
			[0.66, 0.1],
			[0.4, 0.16],
			[0.42, 0.3]
		],
		[
			[0.42, 0.3],
			[0.45, 0.5],
			[0.3, 0.7],
			[0.12, 1]
		]
	];
	const RIGHT = [
		[
			[0.6, 0],
			[0.71, 0.1],
			[0.51, 0.18],
			[0.56, 0.3]
		],
		[
			[0.56, 0.3],
			[0.66, 0.5],
			[0.86, 0.7],
			[0.95, 1]
		]
	];
	/** A spot on the edge of the shape; the edge has two curved halves. */
	const on = (edge: number[][][], s: number) => {
		const [q, u] = s < 1 ? [edge[0]!, s] : [edge[1]!, s - 1];
		return [0, 1].map(
			(n) =>
				(1 - u) ** 3 * q[0]![n]! +
				3 * (1 - u) ** 2 * u * q[1]![n]! +
				3 * (1 - u) * u * u * q[2]![n]! +
				u ** 3 * q[3]![n]!
		);
	};
	/** The point a part of the way across the road. */
	const across = (part: number, s: number) => {
		const [l, r] = [on(LEFT, s), on(RIGHT, s)];
		return `${X(l[0]! + (r[0]! - l[0]!) * part)} ${Y(l[1]! + (r[1]! - l[1]!) * part)}`;
	};
	/** A strip along the road; it gets wider towards you, like the road itself. */
	const strip = (one: number, two: number, from = 0, to = 2) => {
		const steps = Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60);
		return `M${steps.map((s) => across(one, s)).join('L')}L${steps
			.reverse()
			.map((s) => across(two, s))
			.join('L')}z`;
	};
	const dashes = [
		[0.3, 0.45],
		[0.6, 0.75],
		[0.88, 1.01],
		[1.12, 1.23],
		[1.33, 1.45],
		[1.55, 1.68],
		[1.78, 1.92]
	];
	const far = Array.from({ length: 17 }, (_, i) =>
		pine(i / 16, 0.03, 0.07 + ((i * 7) % 5) * 0.012, 'far')
	).flat();
	const near = [
		[0.04, 0.2, 0.2],
		[0.2, 0.11, 0.14],
		[0.34, 0.07, 0.11],
		[0.8, 0.09, 0.15],
		[0.97, 0.24, 0.3]
	].flatMap(([x, y, tall]) => pine(x!, y!, tall!, 'near'));
	return [
		{
			role: 'hill',
			d: `M0 ${n1(sky)}V${n1(h * 0.36)}L${n1(w * 0.2)} ${n1(h * 0.29)}L${n1(w * 0.36)} ${n1(h * 0.36)}L${n1(w * 0.62)} ${n1(h * 0.24)}L${n1(w * 0.84)} ${n1(h * 0.35)}L${n1(w)} ${n1(h * 0.3)}V${n1(sky)}z`
		},
		...far,
		{ role: 'ground', d: `M0 ${n1(sky)}H${n1(w)}V${n1(h)}H0z` },
		{ role: 'road', d: strip(0, 1) },
		{
			role: 'marking',
			d: `${strip(0.04, 0.065)}${strip(0.935, 0.96)}${dashes
				.map(([from, to]) => strip(0.485, 0.515, from!, to!))
				.join('')}`
		},
		...near
	];
}

/** A running track, seen from the start line; `h` ends where the shelf begins. */
export function trackScene(w: number, h: number): ScenePart[] {
	const sky = h * 0.44;
	const far = w * 0.6;
	const lanes = Array.from({ length: 9 }, (_, i) => {
		const [a, b] = [far + (i - 4) * w * 0.022, far + (i - 4.8) * w * 0.27];
		return `M${n1(a - 0.6)} ${n1(sky)}H${n1(a + 0.6)}L${n1(b + 4)} ${n1(h)}H${n1(b - 4)}z`;
	}).join('');
	return [
		{
			role: 'sky',
			d: `M0 ${n1(sky - h * 0.05)}Q${n1(w * 0.2)} ${n1(sky - h * 0.11)} ${n1(w * 0.45)} ${n1(sky - h * 0.05)}T${n1(w)} ${n1(sky - h * 0.07)}V${n1(h)}H0z`
		},
		{ role: 'ground', d: `M0 ${n1(sky)}H${n1(w)}V${n1(h)}H0z` },
		{
			role: 'track',
			d: `M${n1(far - w * 0.088)} ${n1(sky)}H${n1(far + w * 0.088)}L${n1(far + w * 0.864)} ${n1(h)}H${n1(far - w * 1.296)}z`
		},
		{ role: 'lane', d: lanes }
	];
}
