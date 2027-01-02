// SPDX-License-Identifier: Apache-2.0
// What the places on land and on the water share: the sheets they paint on, the mountains of the
// workout, water that mirrors the land, and reeds.
import { dice, dot, fade, glass, lerp } from './scenery.js';
import { paintArt } from '../figures-3d/paint.js';

/** A drawing of the app's own art kit, with its foot on [x, y]. */
export const art = (g, x, y, size, drawing, color) => {
	g.ctx.save();
	g.ctx.translate(x, y);
	g.ctx.scale(size, Math.abs(size));
	paintArt(g.ctx, drawing, color);
	g.ctx.restore();
};
/** The sheets of a place. `v` is the view: see home.js. */
export const sheets = (v, side = 1) => {
	const list = [];
	return {
		list,
		/** A new sheet; `depth` is how fast it passes: 0 stands still, 1 goes as fast as the road. */
		next(depth) {
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(v.w * v.q);
			canvas.height = Math.round(v.h * v.q);
			const ctx = canvas.getContext('2d');
			ctx.scale(v.q, v.q);
			list.push({ depth, canvas });
			return { ctx, q: v.q, w: v.w, h: v.h, sun: side, x0: -2, x1: v.w + 2 };
		}
	};
};
/** The mountains of the workout. They are never steeper than real ones, however narrow the page is. */
export const tops = (v) => {
	const room = Math.min(v.hz - v.sky - 20, v.w * 0.62, 330);
	return v.peaks.map((p) => {
		const high = Math.max(38, room * p.h);
		const half = Math.max(p.half * v.w * 1.25 + high * 0.34, high * 0.66);
		return { x: p.x * v.w, y: v.hz - high, half, high, label: p.label };
	});
};
/** Water with the land above it mirrored in it, broken by small waves. */
export function water(g, v, { top, foot, colors, mirror = 0.5, seed = 6, light = '#ffffff' }) {
	const { ctx, q } = g;
	ctx.fillStyle = fade(g, top, foot, colors);
	ctx.fillRect(-4, top, v.w + 8, foot - top);
	if (mirror) {
		// Take what was painted so far, turn it over and shift it line by line.
		const high = Math.round((foot - top) * q);
		const copy = new OffscreenCanvas(ctx.canvas.width, Math.max(1, Math.round(top * q)));
		const c = copy.getContext('2d');
		for (const sheet of v.seen ?? []) c.drawImage(sheet.canvas, 0, 0);
		c.drawImage(ctx.canvas, 0, 0);
		ctx.save();
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		const line = Math.round(top * q);
		for (let i = 0; i < high; i += 1) {
			const t = i / high;
			const from = Math.round(line - 1 - i * 1.5);
			if (from < 0) break;
			const shift = Math.sin(i * 0.9 + Math.sin(i * 0.23) * 3) * (0.6 + t * 5) * q * 0.5;
			ctx.globalAlpha = mirror * (1 - t * 0.55);
			ctx.drawImage(copy, 0, from, copy.width, 1, shift, line + i, copy.width, 1);
		}
		ctx.restore();
	}
	const roll = dice(seed);
	const many = Math.round((v.w * (foot - top)) / 190);
	for (let i = 0; i < many; i++) {
		const t = roll() ** 0.8;
		const x = roll() * v.w;
		const y = lerp(top + 1, foot, t);
		const long = (5 + 26 * t) * (0.5 + roll());
		ctx.fillStyle = glass(roll() > 0.45 ? light : colors.at(-1), 0.24 + roll() * 0.3);
		dot(ctx, x, y, long / 2, 0.45 + t * 1.1);
	}
	ctx.fillStyle = glass(light, 0.6);
	ctx.fillRect(-4, top, v.w + 8, 0.9);
}
/** Reeds with brown heads, in stretches of the width. */
export function reeds(g, v, y, parts, high, seed) {
	const { ctx } = g;
	const roll = dice(seed);
	const k = v.k / 1.7;
	for (const [a, b] of parts)
		for (let i = 0; i < (b - a) * v.w * 0.42; i++) {
			const x = lerp(a, b, roll()) * v.w;
			const h = high * k * (0.5 + roll() * 0.6);
			const lean = (roll() - 0.35) * h * 0.24;
			const foot = y(x) + roll() * 7;
			ctx.strokeStyle = ['#2f8a52', '#57ad58', '#9ad069'][i % 3];
			ctx.lineWidth = 1.5 * k;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(x, foot);
			ctx.quadraticCurveTo(x + lean * 0.2, foot - h * 0.6, x + lean, foot - h);
			ctx.stroke();
			if (i % 5 === 0) {
				ctx.fillStyle = '#7c4a2c';
				dot(ctx, x + lean * 0.94, foot - h * 0.95, 2 * k, 6.5 * k, 0.1);
				ctx.fillStyle = '#a8693f';
				dot(ctx, x + lean * 0.94 + 0.6 * k, foot - h * 0.96, 0.8 * k, 5 * k, 0.1);
			}
		}
}
