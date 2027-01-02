// SPDX-License-Identifier: Apache-2.0
// The part of a route that you chose, on the painted land of route-land.js: what you leave out lies under
// a haze, a flag stands at both ends, and you ride between them. It is drawn again whenever a handle moves.
import { SIDES } from './sides.js';

/** A flag on a pole with its foot on [x, y]; it waves to the right, or with `side` -1 to the left. */
const flag = (ctx, x, y, s, side, [light, mid, dark]) => {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s, s);
	ctx.fillStyle = 'rgb(20 60 50/.35)';
	ctx.beginPath();
	ctx.ellipse(3, 0.6, 6, 1.5, 0, 0, 7);
	ctx.fill();
	const pole = ctx.createLinearGradient(-1.3, 0, 1.3, 0);
	pole.addColorStop(0, '#2c3a40');
	pole.addColorStop(0.6, '#93a3aa');
	pole.addColorStop(1, '#46565d');
	ctx.fillStyle = pole;
	ctx.fillRect(-1.2, -32, 2.4, 32);
	ctx.scale(side, 1);
	const cloth = ctx.createLinearGradient(0, 0, 22, 0);
	cloth.addColorStop(0, mid);
	cloth.addColorStop(0.24, light);
	cloth.addColorStop(0.52, dark);
	cloth.addColorStop(0.8, light);
	cloth.addColorStop(1, mid);
	ctx.fillStyle = cloth;
	ctx.beginPath();
	ctx.moveTo(1, -31);
	ctx.bezierCurveTo(8, -34.5, 13, -27, 22, -31);
	ctx.lineTo(18, -24);
	ctx.lineTo(22, -17);
	ctx.bezierCurveTo(13, -13, 8, -20.5, 1, -17);
	ctx.closePath();
	ctx.fill();
	ctx.fillStyle = '#ffd45e';
	ctx.beginPath();
	ctx.arc(0, -33, 2.1, 0, 7);
	ctx.fill();
	ctx.restore();
};
/**
 * Draws the stretch from `a` to `b` over the land. `list` holds the heights of the route as points, `way`
 * is the middle of the road, and `you` is your picture; without it the road stays empty.
 */
const part = (ctx, { w, h, list, way, a, b }, you) => {
	ctx.clearRect(0, 0, w, h);
	const s = Math.min(1.8, Math.max(0.8, Math.min(w / 390, h / 400)));
	/** How high the route lies at a place. */
	const height = (x) => {
		const i = list.findIndex(([at]) => at >= x);
		if (i <= 0) return list[i < 0 ? list.length - 1 : 0][1];
		const [[x0, y0], [x1, y1]] = [list[i - 1], list[i]];
		return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
	};
	// The haze over the land that you leave out.
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, Math.max(0, a), h);
	ctx.rect(b, 0, Math.max(0, w - b), h);
	ctx.clip();
	ctx.beginPath();
	ctx.moveTo(-2, h);
	ctx.lineTo(-2, height(0) - 2.4 * s);
	for (const [x, y] of list) ctx.lineTo(x, y - 2.4 * s);
	ctx.lineTo(w + 2, height(w) - 2.4 * s);
	ctx.lineTo(w + 2, h);
	ctx.fillStyle = 'rgb(255 221 130/.66)';
	ctx.fill();
	ctx.restore();
	for (const [x, side, colors] of [
		[a, 1, ['#ffffff', '#e9eff0', '#bccbd0']],
		[b, -1, ['#ff6a50', '#e23a2a', '#a92418']]
	]) {
		// A line of dots goes down to the handle on the road.
		ctx.strokeStyle = 'rgb(255 250 236/.95)';
		ctx.lineWidth = 1.7 * s;
		ctx.lineCap = 'round';
		ctx.setLineDash([0.1, 4.6 * s]);
		ctx.beginPath();
		ctx.moveTo(x, height(x) + 5 * s);
		ctx.lineTo(x, way - 20);
		ctx.stroke();
		ctx.setLineDash([]);
		flag(ctx, x, height(x), s, side, colors);
	}
	if (!you || b - a < 110 * s) return;
	const k = 0.38 * s;
	const x = Math.min(Math.max(a + (b - a) * 0.36, a + 48 * s), Math.max(a + 48 * s, b - 48 * s));
	SIDES.ride(
		ctx,
		{ w, k, cx: x, base: way + 2.4 * s, slope: 0, roll: 0 },
		{ figure: 'steady', picture: you }
	);
};

/** The live part of the picture of a route. */
export const ROUTES = { part };
