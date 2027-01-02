// SPDX-License-Identifier: Apache-2.0
// The Library: how hard is the land you move through, and how long is how far along the road you are.
// Stones beside the road count the hours. A worker paints the land (scene.js); this file measures the
// page and copies the land with you in it, so sliding costs almost nothing.
import { P } from './places.js';
import { SIDES } from './sides.js';
import { VIEW } from './scene-view.js';

const { clamp } = P;
/** The land for each effort. */
const PLACES = {
	ride: { easy: 'easy', medium: 'medium', hard: 'hard', 'all-out': 'allout' },
	run: { easy: 'easy', medium: 'medium', hard: 'run', 'all-out': 'allout' },
	swim: { easy: 'swim', medium: 'swimmedium', hard: 'swimhard', 'all-out': 'swimhard' },
	row: { easy: 'row', medium: 'rowmedium', hard: 'rowhard', 'all-out': 'rowhard' }
};
/** The sports with their own land and figure; another sport gets the one of the bike. */
const sportOf = (sport) => (Object.hasOwn(PLACES, sport) ? sport : 'ride');
/** The land of a sport and an effort. */
const place = (sport, effort) => PLACES[sportOf(sport)][effort];
/** The mountains behind the road, as many and as high as the effort: middle, half width and height. */
const PEAKS = {
	easy: [],
	medium: [[0.62, 0.3, 0.5]],
	hard: [
		[0.5, 0.14, 0.72],
		[0.82, 0.17, 1]
	],
	'all-out': [
		[0.34, 0.1, 0.7],
		[0.57, 0.1, 0.86],
		[0.84, 0.14, 1]
	]
};
/** How steep the road is. */
const STEEP = { easy: 0, medium: 0, hard: 0.11, 'all-out': 0.2 };
/** How big you are in each sport, and the room you need at both ends of the road. */
const [SIZE, ROOM] = [
	{ ride: 1, run: 1, swim: 0.84, row: 0.68 },
	{ ride: 88, run: 62, swim: 122, row: 150 }
];
/** The ground under a place. The pool has a light floor, and the white words need a darker one. */
const floorOf = (name) => (name === 'swim' ? '#0f6c8e' : VIEW.LOOKS[name].floor);

/** How far from the left the share `t` of the road is. */
const xOf = ({ view, edge }, t) => edge + (view.w - 2 * edge) * t;
/**
 * Measures the land for a page of `w` by `h` pixels above the bars, with the words down to `words`.
 * `stones` are the shares of the road where a stone stands.
 */
const stage = (sport, effort, { w, h, words, q, stones }) => {
	const own = sportOf(sport);
	const name = place(sport, effort);
	const [swims, water] = [own === 'swim', own === 'swim' || own === 'row'];
	const size = clamp(h / 420, 0.84, 1.55);
	let k = size * SIZE[own];
	let base = h - (swims ? 150 : water ? 76 : 56) * size;
	// Less deep water leaves the sky to the words; on land your head stays below them.
	if (swims) base = Math.max(base, Math.min(h - 64 * size, words + 34 * k + 112 * size));
	else k = Math.min(k, Math.max(0.55, (base - words + 12) / 178));
	const edge = Math.round(clamp(ROOM[own] * k, 56, w * 0.27));
	const view = {
		w,
		h: h + 24,
		q,
		k,
		base,
		cx: w / 2,
		slope: water ? 0 : Math.min(STEEP[effort], (92 * k) / w),
		roll: effort === 'medium' && !water ? 7 * k : 0,
		hz: base - (swims ? 34 : 77) * k,
		sky: words * 0.62,
		peaks: PEAKS[effort].map(([x, half, high]) => ({ x, half, h: high, hard: true }))
	};
	const floor = floorOf(name);
	const xs = stones.map((t) => xOf({ view, edge }, t));
	return {
		figure: SIDES.pose(own, effort === 'all-out' ? 'allout' : effort),
		water,
		edge,
		view,
		ink: VIEW.LOOKS[name].ink,
		sky: VIEW.LOOKS[name].sky,
		floor,
		scene: { place: name, view, stones: xs, water, red: water && effort === 'all-out', floor }
	};
};
/** Writes on the stones; `labels` are the words, in the order of the stones. */
const write = (ctx, { view, water, scene }, labels) => {
	ctx.textAlign = 'center';
	ctx.textBaseline = 'alphabetic';
	ctx.fillStyle = water ? '#ffffff' : '#3a2430';
	scene.stones.forEach((x, i) => {
		const { y, s } = VIEW.stoneAt(view, x, water);
		ctx.font = `800 ${13 * s}px Figtree, sans-serif`;
		ctx.fillText(labels[i], x, y - 40 * s * (water ? 0.22 : 0.2));
	});
};
/** The land with you at `x`. With a `phase` you are at that part of a turn, and `picture` is the sheet. */
const paint = (ctx, now, { layers, picture, labels, x, phase = null }) => {
	const { view: v, figure } = now;
	const [back, front] = layers;
	const high = front.height / v.q;
	ctx.drawImage(back, 0, 0, v.w, v.h);
	write(ctx, now, labels);
	SIDES.ride(ctx, v, { figure, picture, phase, x });
	ctx.drawImage(front, 0, v.h - high, v.w, high);
	if (figure === 'swim' && picture) SIDES.foam(ctx, x, v.base, v.k, phase ?? 0);
};

/** The Library's drawings. */
export const LIBRARY = { place, floorOf, stage, xOf, paint };
