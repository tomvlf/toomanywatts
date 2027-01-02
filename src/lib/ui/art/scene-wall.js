// SPDX-License-Identifier: Apache-2.0
// The old stone wall that the bottles of the Time machine stand on. Only the worker uses this file.
import { KIT } from './scene-kit.js';

const { dice, dot, flowers, glass, grass, lerp, mix, range } = KIT;

/** An old stone wall from `top` to the foot of the picture, with moss, grass and flowers. */
const wall = (
	g,
	v,
	top,
	{
		stones = ['#cfc7b4', '#bdb49f', '#ddd6c5', '#aaa18e'],
		leaf = ['#6db84f', '#2f7a42', '#a5d85f']
	} = {}
) => {
	const { ctx } = g;
	const roll = dice(23);
	const s = Math.min(1.5, Math.max(1, v.w / 430));
	const dark = mix(stones[3], '#2b2338', 0.5);
	ctx.fillStyle = dark;
	ctx.fillRect(-4, top, v.w + 8, v.h - top + 4);
	/** Draws one stone with its light top and dark foot. */
	const block = (x, y, w, h, color) => {
		ctx.fillStyle = mix(color, '#2b2338', 0.24);
		ctx.beginPath();
		ctx.roundRect(x, y, w, h, 4.5 * s);
		ctx.fill();
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.roundRect(x + 0.6, y, w - 1.4, h - 2.6 * s, 4 * s);
		ctx.fill();
		ctx.fillStyle = glass('#ffffff', 0.34);
		ctx.beginPath();
		ctx.roundRect(x + 3 * s, y + 1.2, w - 7 * s, 1.8 * s, s);
		ctx.fill();
		range(4, () => {
			ctx.fillStyle = glass(roll() > 0.5 ? '#ffffff' : '#3a3248', 0.12);
			dot(
				ctx,
				x + 5 + roll() * (w - 10),
				y + 4 + roll() * (h - 10),
				1 + roll() * 4 * s,
				0.8 + roll() * 1.6 * s
			);
		});
	};
	let y = top + 15 * s;
	while (y < v.h) {
		const h = (16 + roll() * 7) * s;
		let x = -roll() * 30;
		while (x < v.w) {
			const w = (26 + roll() * 40) * s;
			block(x, y, w - 2.2, h - 2, stones[Math.floor(roll() * 4)]);
			x += w;
		}
		y += h;
	}
	// Flat stones on top; here the bottles stand.
	let x = -20;
	while (x < v.w) {
		const w = (64 + roll() * 46) * s;
		block(x, top - 3 * s, w - 1.6, 19 * s, mix(stones[2], '#ffffff', 0.25));
		x += w;
	}
	range(9, () => {
		const mx = roll() * v.w;
		ctx.fillStyle = glass(leaf[1], 0.55);
		dot(ctx, mx, top + (16 + roll() * 30) * s, (5 + roll() * 9) * s, (2 + roll() * 3) * s);
		ctx.fillStyle = glass(leaf[2], 0.55);
		dot(ctx, mx + 2, top + (14 + roll() * 26) * s, (3 + roll() * 5) * s, (1 + roll() * 2) * s);
	});
	return s;
};
/** Grass and flowers in the corners of the wall. */
const corners = (g, v, top, { leaf, petals }) => {
	const roll = dice(4);
	for (const [a, b] of [
		[-4, v.w * 0.1],
		[v.w * 0.93, v.w + 4]
	]) {
		grass(g, {
			a,
			b,
			y: () => top + 3,
			low: 9,
			high: 30,
			colors: leaf,
			count: 60,
			seed: 8 + a,
			wide: 1.5
		});
		flowers(
			g,
			range(5, () => [lerp(a, b, roll()), top + 3, 16 + roll() * 20]),
			{ petals, stem: leaf[1], size: 4.2, heart: '#f2b52c' }
		);
	}
};

/** The wall and what grows in its corners. */
export const WALL = { wall, corners };
