// SPDX-License-Identifier: Apache-2.0
// The bottles of the Time machine: how high a bottle is, is how fit you are; how full it is, is how
// fresh. The page paints them itself, so they follow the finger that slides through the year.
import { D } from './draw.js';
import { P } from './places.js';

const { dice } = D;
const { range } = P;
/** The value a share of the way from `a` to `b`. */
const lerp = (a, b, share) => a + (b - a) * share;
/** The same color, but see-through: 0 is invisible and 1 is solid. */
const glass = (color, share) =>
	color +
	Math.round(share * 255)
		.toString(16)
		.padStart(2, '0');
/** A round spot, or a flat one. */
const spot = (ctx, x, y, rx, ry = rx) => {
	ctx.beginPath();
	ctx.ellipse(x, y, rx, ry, 0, 0, 7);
	ctx.fill();
};
/** Colors that change from top to bottom. */
const down = (ctx, y0, y1, colors) => {
	const made = ctx.createLinearGradient(0, y0, 0, y1);
	colors.forEach((color, i) => made.addColorStop(i / (colors.length - 1), color));
	return made;
};
/** Colors that change from left to right, each at its own place. */
const across = (ctx, x0, x1, stops) => {
	const made = ctx.createLinearGradient(x0, 0, x1, 0);
	for (const [at, color] of stops) made.addColorStop(at, color);
	return made;
};
/** The outline in hundredths of the height: a wide foot, a waist for your hand, and a shoulder. */
const body = (ctx) => {
	ctx.beginPath();
	ctx.moveTo(-17, -1);
	ctx.bezierCurveTo(-19, -2, -19.5, -4, -19.5, -6);
	ctx.lineTo(-19.5, -40);
	ctx.bezierCurveTo(-19.5, -45, -16.4, -46, -16.4, -50);
	ctx.bezierCurveTo(-16.4, -54, -19.5, -55, -19.5, -60);
	ctx.lineTo(-19.5, -68);
	ctx.bezierCurveTo(-19.5, -75, -14, -78, -13.5, -81);
	ctx.lineTo(13.5, -81);
	ctx.bezierCurveTo(14, -78, 19.5, -75, 19.5, -68);
	ctx.lineTo(19.5, -60);
	ctx.bezierCurveTo(19.5, -55, 16.4, -54, 16.4, -50);
	ctx.bezierCurveTo(16.4, -46, 19.5, -45, 19.5, -40);
	ctx.lineTo(19.5, -6);
	ctx.bezierCurveTo(19.5, -4, 19, -2, 17, -1);
	ctx.quadraticCurveTo(0, 2.4, -17, -1);
	ctx.closePath();
};
/** A bottle `high` pixels high with its foot on [x, y]; `full` is from 0 to 1. */
const paint = (ctx, x, y, high, full) => {
	const s = high / 100;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s, s);
	// Its shadow falls away from the sun.
	ctx.fillStyle = glass('#1b1030', 0.28);
	spot(ctx, -9, -0.4, 31, 3.4);
	ctx.fillStyle = glass('#1b1030', 0.34);
	spot(ctx, -1, 0, 20, 2.4);
	body(ctx);
	ctx.fillStyle = across(ctx, -20, 20, [
		[0, '#a9c9d3'],
		[0.14, '#d6e9ee'],
		[0.5, '#f7fcfc'],
		[0.8, '#ffffff'],
		[0.93, '#cfe3e9'],
		[1, '#9dbfca']
	]);
	ctx.fill();
	ctx.save();
	body(ctx);
	ctx.clip();
	// The water, seen through the plastic.
	/** The height of the water. */
	const top = lerp(-5, -78, full);
	ctx.fillStyle = across(ctx, -20, 20, [
		[0, '#0d4fa6'],
		[0.16, '#1f7bdc'],
		[0.55, '#3a9ff2'],
		[0.82, '#7cc8ff'],
		[0.94, '#3b9bee'],
		[1, '#1763bb']
	]);
	ctx.fillRect(-20, top, 40, 90);
	ctx.fillStyle = down(ctx, top, 2, [
		glass('#9fdcff', 0.35),
		glass('#0a3f8f', 0.05),
		glass('#06296a', 0.5)
	]);
	ctx.fillRect(-20, top, 40, 90);
	ctx.fillStyle = '#b8e6ff';
	spot(ctx, 0, top, 19.5, 2.5);
	ctx.fillStyle = '#6fc0fb';
	spot(ctx, 0, top + 0.5, 17.5, 1.7);
	const roll = dice(5);
	range(12, () => {
		const by = lerp(top + 5, -4, roll());
		ctx.fillStyle = glass('#ffffff', 0.35 + roll() * 0.3);
		if (top < -10) spot(ctx, -14 + roll() * 28, by, 0.4 + roll() * 0.9);
	});
	// Rings in the plastic.
	for (const ring of [-49, -52, -46]) {
		ctx.fillStyle = glass('#12324a', 0.13);
		ctx.fillRect(-20, ring, 40, 1);
		ctx.fillStyle = glass('#ffffff', 0.5);
		ctx.fillRect(-20, ring + 1, 40, 0.6);
	}
	// The print: two lines and the sign of the app.
	ctx.fillStyle = across(ctx, -20, 20, [
		[0, '#a8281f'],
		[0.3, '#e23b30'],
		[0.8, '#ff6b52'],
		[1, '#b52e24']
	]);
	ctx.fillRect(-20, -70, 40, 4.2);
	ctx.fillStyle = across(ctx, -20, 20, [
		[0, '#b97a17'],
		[0.3, '#f2aa35'],
		[0.8, '#ffd277'],
		[1, '#bd8020']
	]);
	ctx.fillRect(-20, -65, 40, 2);
	ctx.strokeStyle = '#ffffff';
	ctx.lineWidth = 6.4;
	ctx.lineJoin = ctx.lineCap = 'round';
	/** Draws the letter W as a line. */
	const sign = () => {
		ctx.beginPath();
		ctx.moveTo(-10.5, -35);
		ctx.lineTo(-6, -20);
		ctx.lineTo(0, -30);
		ctx.lineTo(6, -20);
		ctx.lineTo(10.5, -35);
		ctx.stroke();
	};
	sign();
	ctx.strokeStyle = '#12324a';
	ctx.lineWidth = 3.6;
	sign();
	// Light along both sides.
	ctx.fillStyle = glass('#ffffff', 0.62);
	ctx.beginPath();
	ctx.roundRect(11.2, -40, 2.6, 33, 1.3);
	ctx.roundRect(11.2, -77, 2.6, 17, 1.3);
	ctx.fill();
	ctx.fillStyle = glass('#ffffff', 0.3);
	ctx.beginPath();
	ctx.roundRect(-16.4, -39, 1.4, 31, 0.7);
	ctx.fill();
	// How full it is.
	ctx.fillStyle = glass('#12324a', 0.34);
	range(6, (i) => ctx.fillRect(14.5, -12 - i * 10.5, i % 2 ? 3 : 5, 0.7));
	ctx.restore();
	// The cap and the mouth.
	ctx.fillStyle = across(ctx, -16, 16, [
		[0, '#0c1f2b'],
		[0.2, '#274554'],
		[0.55, '#35596a'],
		[0.8, '#6b8f9e'],
		[0.92, '#2c4b59'],
		[1, '#0f2430']
	]);
	ctx.beginPath();
	ctx.roundRect(-15.4, -89, 30.8, 9.6, [3, 3, 1.4, 1.4]);
	ctx.fill();
	ctx.fillStyle = glass('#071219', 0.32);
	range(13, (i) => ctx.fillRect(-14.4 + i * 2.3, -87.4, 0.7, 7));
	ctx.fillStyle = across(ctx, -10, 10, [
		[0, '#0c1f2b'],
		[0.3, '#35596a'],
		[0.75, '#7fa3b1'],
		[1, '#14303d']
	]);
	ctx.beginPath();
	ctx.moveTo(-11.5, -88.6);
	ctx.bezierCurveTo(-11, -92, -6, -92, -5.6, -94);
	ctx.lineTo(5.6, -94);
	ctx.bezierCurveTo(6, -92, 11, -92, 11.5, -88.6);
	ctx.fill();
	ctx.fillStyle = across(ctx, -6, 6, [
		[0, '#b8740f'],
		[0.3, '#f2a52c'],
		[0.75, '#ffd98a'],
		[1, '#c98a24']
	]);
	ctx.beginPath();
	ctx.roundRect(-4.4, -100, 8.8, 6.6, [2.2, 2.2, 0.6, 0.6]);
	ctx.fill();
	ctx.fillStyle = '#8f5a10';
	spot(ctx, 0, -99.6, 2, 0.6);
	ctx.restore();
	// Drops of cold water on a bottle that is full.
	if (full > 0.5)
		range(16, () => {
			const [dx, dy] = [(roll() * 2 - 1) * 17, -6 - roll() * 32];
			ctx.fillStyle = glass('#ffffff', 0.6);
			spot(ctx, x + dx * s, y + dy * s, 0.5 * s, 0.75 * s);
		});
};
/** The bottle. */
export const FLASK = { paint };
