// SPDX-License-Identifier: Apache-2.0
// One lane of the pool page, seen from above: water with the light dancing in it, tiles, the dark line
// on the bottom and a rope of floats along the lower edge. Only a worker uses this file; you swim over
// it in a picture of your own.
import { KIT } from './scene-kit.js';
import { SHORES } from './scene-waters.js';

const { dice, dot, fade, glass, lerp, mix, range } = KIT;
/** The water of the lane where you are, and of the other lanes: top, middle and foot. */
const WATER = { near: ['#7fe0e6', '#9cebeb', '#7ddde6'], calm: ['#4dbccc', '#68cbd5', '#54c0cf'] };
/** The colors of the floats, by lane. */
const FLOATS = [
	['#ee4b39', '#fffaf2'],
	['#2a6fc4', '#fffaf2'],
	['#f4a91f', '#fffaf2']
];
/** How much room the rope takes at the foot of a lane. */
const ROPE = 9;

/** A line that the water bends a little. */
const bent = (ctx, points, color, wide) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = wide;
	ctx.beginPath();
	points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
	ctx.stroke();
};
/** The tiles on the bottom. */
const tiles = (ctx, w, h, size) => {
	/** How far the water moves a place on the bottom. */
	const shift = (x, y) =>
		Math.sin(x * 0.045 + y * 0.09) * 1.7 + Math.sin(x * 0.019 - y * 0.05) * 1.3;
	const white = glass('#ffffff', 0.2);
	for (let y = size * 0.6; y < h; y += size)
		bent(
			ctx,
			range(Math.ceil(w / 9) + 2, (i) => [i * 9, y + shift(i * 9, y)]),
			white,
			1
		);
	for (let x = size * 0.4; x < w; x += size)
		bent(
			ctx,
			range(Math.ceil(h / 6) + 2, (i) => [x + shift(i * 6 + 40, x), i * 6]),
			white,
			1
		);
};
/** The dark line in the middle of the lane; it fades away under the words on the left. */
const middle = (ctx, w, y, thick) => {
	const made = ctx.createLinearGradient(0, 0, w, 0);
	made.addColorStop(0.5, glass('#0f5d7c', 0));
	made.addColorStop(0.78, glass('#0f5d7c', 0.62));
	made.addColorStop(1, glass('#0f5d7c', 0.7));
	/** One edge of the line, bent by the water. */
	const edge = (up) =>
		range(Math.ceil(w / 8) + 2, (i) => [
			i * 8,
			y + up * thick * 0.5 + Math.sin(i * 0.5 + up) * 0.9 + Math.sin(i * 0.17) * 1.3
		]);
	ctx.fillStyle = made;
	ctx.beginPath();
	for (const [x, py] of [...edge(-1), ...edge(1).reverse()]) ctx.lineTo(x, py);
	ctx.closePath();
	ctx.fill();
};
/** The rope: round floats on a wire, with their shadow on the water. */
const rope = (ctx, w, y, colors, seed) => {
	const [long, high] = [9.4, 7.4];
	/** The rope moves a little with the water. */
	const at = (x) => y + Math.sin(x * 0.021 + seed * 1.7) * 0.8;
	ctx.fillStyle = glass('#0b4a63', 0.26);
	for (let x = -4; x < w + long; x += long + 1.2) {
		ctx.beginPath();
		ctx.roundRect(x + 2, at(x) - high / 2 + 3.4, long, high, 3);
		ctx.fill();
	}
	ctx.fillStyle = '#e9f3f5';
	ctx.fillRect(0, y - 0.9, w, 1.8);
	for (let x = -4, i = 0; x < w + long; x += long + 1.2, i++) {
		const color = colors[Math.floor((i + seed * 3) / 6) % 2];
		const top = at(x) - high / 2;
		const round = ctx.createLinearGradient(0, top, 0, top + high);
		round.addColorStop(0, mix(color, '#ffffff', 0.25));
		round.addColorStop(0.3, mix(color, '#ffffff', 0.5));
		round.addColorStop(0.5, color);
		round.addColorStop(1, mix(color, '#12344f', 0.42));
		ctx.fillStyle = round;
		ctx.beginPath();
		ctx.roundRect(x, top, long, high, 2.6);
		ctx.fill();
		ctx.fillStyle = glass('#12344f', 0.2);
		ctx.fillRect(x + long * 0.66, top + 0.6, 1, high - 1.2);
	}
};
/** The whole lane, `w` by `h` pixels; `at` counts the lanes and `near` is the one where you swim. */
const lane = ({ w, h, q, at, near, line }) => {
	const canvas = new OffscreenCanvas(
		Math.max(1, Math.round(w * q)),
		Math.max(1, Math.round(h * q))
	);
	const ctx = canvas.getContext('2d');
	ctx.scale(q, q);
	const g = { ctx, sun: 1, q, w, h };
	const deep = Math.max(1, h - ROPE);
	ctx.fillStyle = fade(g, 0, h, WATER[near ? 'near' : 'calm']);
	ctx.fillRect(0, 0, w, h);
	tiles(ctx, w, h, near ? 24 : 18);
	middle(ctx, w, line, near ? 13 : 8);
	SHORES.web(g, 0, 0, w, h, '#ffffff', {
		long: near ? 74 : 54,
		flat: 0.72,
		share: near ? 0.7 : 0.5,
		seed: 3 + at * 5
	});
	const roll = dice(at + 20);
	range(Math.round((w * h) / 2600), () => {
		const [x, y] = [roll() * w, lerp(2, deep - 4, roll())];
		ctx.fillStyle = glass('#ffffff', 0.3 + roll() * 0.4);
		dot(ctx, x, y, 2 + roll() * 6, 0.5 + roll() * 0.6);
	});
	// The rope of the lane above throws its shadow here; the first lane lies along the edge.
	ctx.fillStyle = fade(g, 0, 7, [glass('#0b4a63', at ? 0.22 : 0.34), glass('#0b4a63', 0)]);
	ctx.fillRect(0, 0, w, 7);
	rope(ctx, w, h - ROPE / 2 - 0.4, FLOATS[at % FLOATS.length], at);
	return canvas;
};

/** The painting of a lane. */
export const POOLLANE = { lane };
