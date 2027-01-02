// SPDX-License-Identifier: Apache-2.0
// What only stands in the lands of the goals: a city, a bridge, palm trees, the stand beside a rowing
// course, a map pin, a whale and fireworks. Like the rest of the landscapes they are painted on a canvas.
import { KIT } from './scene-kit.js';

const { TAU, clamp, dice, dot, fade, glass, glow, inside, lerp, mix, poly, range, shadow } = KIT;

/** A rounded box. */
const block = (ctx, x, y, w, h, r, color) => {
	ctx.fillStyle = color;
	ctx.beginPath();
	ctx.roundRect(x, y, w, h, r);
	ctx.fill();
};
/**
 * The towers of a city between `a` and `b`, standing on `y`: a side in the light and one in the shade,
 * rows of windows, and mist at the foot. `tones` go from the light side to the dark one.
 */
const skyline = (
	g,
	{ y, a = -10, b = g.w + 10, low, high, tones, pane, lit = 0.3, fog, seed = 3, wide = 26 }
) => {
	const { ctx } = g;
	const roll = dice(seed);
	const top = y - high * 1.3;
	for (let x = a; x < b;) {
		const w = wide * (0.7 + roll() * 0.8);
		const middle = 1 - Math.abs((x + w / 2 - (a + b) / 2) / ((b - a) / 2)) * 0.35;
		const h = lerp(low, high, roll() ** 1.4) * middle;
		const split = g.sun > 0 ? w * 0.36 : w * 0.64;
		const [light, dark] = [tones[0], tones[1]];
		ctx.fillStyle = g.sun > 0 ? dark : light;
		ctx.fillRect(x, y - h, split + 0.5, h + 4);
		ctx.fillStyle = g.sun > 0 ? light : dark;
		ctx.fillRect(x + split, y - h, w - split, h + 4);
		const kind = Math.floor(roll() * 5);
		if (kind === 0) {
			// A pointed roof.
			poly(
				g,
				[
					[x, y - h + 0.5],
					[x + split, y - h - w * 0.6],
					[x + w, y - h + 0.5]
				],
				tones[2]
			);
		} else if (kind === 1) {
			ctx.fillStyle = tones[2];
			ctx.fillRect(x + w * 0.3, y - h - 5, w * 0.34, 5.5);
			ctx.fillRect(x + w * 0.46, y - h - 16, 1.4, 12);
		} else if (kind === 2) {
			ctx.fillStyle = tones[2];
			dot(ctx, x + w / 2, y - h + 0.5, w * 0.36, w * 0.3);
			ctx.fillRect(x + w / 2 - 0.7, y - h - w * 0.5, 1.4, w * 0.3);
		}
		const [step, size] = [w / Math.max(2, Math.round(w / 6.5)), 2.1];
		for (let wy = y - h + 6; wy < y - 5; wy += 6.4)
			for (let wx = x + step / 2; wx < x + w - 1; wx += step) {
				const bright = roll() < lit;
				ctx.fillStyle = bright ? pane[0] : pane[1];
				ctx.fillRect(wx - size / 2, wy, size, 3);
			}
		x += w + (roll() > 0.7 ? 2 + roll() * 8 : 0);
	}
	if (fog) {
		ctx.fillStyle = fade(g, top, y + 4, [
			[0, glass(fog, 0)],
			[0.4, glass(fog, 0.1)],
			[1, glass(fog, 0.72)]
		]);
		ctx.fillRect(a, top, b - a, y - top + 4);
	}
};
/** A church with a tall spire, `h` pixels high. */
const church = (g, x, y, h, [wall, side, roof, dark], pane = '#5b3a34') => {
	const { ctx } = g;
	const w = h * 0.17;
	// The nave.
	ctx.fillStyle = side;
	ctx.fillRect(x + w * 0.5, y - h * 0.24, h * 0.42, h * 0.24);
	poly(
		g,
		[
			[x + w * 0.5, y - h * 0.24],
			[x + w * 0.9, y - h * 0.38],
			[x + w * 0.5 + h * 0.4, y - h * 0.38],
			[x + w * 0.5 + h * 0.45, y - h * 0.24]
		],
		roof
	);
	range(4, (i) => {
		ctx.fillStyle = pane;
		ctx.beginPath();
		ctx.roundRect(x + w * 0.8 + i * h * 0.088, y - h * 0.18, h * 0.034, h * 0.12, h * 0.02);
		ctx.fill();
	});
	// The tower.
	ctx.fillStyle = wall;
	ctx.fillRect(x - w / 2, y - h * 0.58, w, h * 0.58);
	ctx.fillStyle = glass(dark, 0.26);
	ctx.fillRect(g.sun > 0 ? x - w / 2 : x, y - h * 0.58, w / 2, h * 0.58);
	ctx.fillStyle = mix(wall, '#ffffff', 0.35);
	ctx.fillRect(x - w * 0.58, y - h * 0.6, w * 1.16, h * 0.022);
	poly(
		g,
		[
			[x - w * 0.56, y - h * 0.6],
			[x, y - h],
			[x, y - h * 0.6]
		],
		g.sun > 0 ? dark : roof
	);
	poly(
		g,
		[
			[x, y - h * 0.6],
			[x, y - h],
			[x + w * 0.56, y - h * 0.6]
		],
		g.sun > 0 ? roof : dark
	);
	for (const at of [0.5, 0.36]) {
		ctx.fillStyle = pane;
		ctx.beginPath();
		ctx.roundRect(x - w * 0.13, y - h * at, w * 0.26, h * 0.075, w * 0.13);
		ctx.fill();
	}
	ctx.fillStyle = '#ffd36a';
	ctx.fillRect(x - 0.6, y - h * 1.05, 1.2, h * 0.06);
};
/** A stone bridge with round arches over the water, its road on `y` and its feet on `foot`. */
const bridge = (g, { y, foot, a, b, arches = 3, colors: [light, mid, dark] }) => {
	const { ctx } = g;
	const span = (b - a) / arches;
	const rise = foot - y;
	const path = new Path2D();
	path.moveTo(a, y);
	path.lineTo(b, y);
	path.lineTo(b, foot);
	for (let i = arches - 1; i >= 0; i--) {
		const [from, to] = [a + (i + 0.9) * span, a + (i + 0.1) * span];
		path.lineTo(from, foot);
		path.bezierCurveTo(from, y + rise * 0.16, to, y + rise * 0.16, to, foot);
	}
	path.lineTo(a, foot);
	path.closePath();
	ctx.fillStyle = fade(g, y, foot, [mix(light, '#ffffff', 0.12), light, mid]);
	ctx.fill(path);
	inside(g, path, () => {
		const roll = dice(4);
		range(Math.round((b - a) / 7), () => {
			ctx.fillStyle = glass(roll() > 0.5 ? dark : '#ffffff', 0.14);
			ctx.fillRect(lerp(a, b, roll()), lerp(y, foot, roll()), 5 + roll() * 7, 2.6);
		});
		range(arches, (i) => {
			// The thickness of each arch, in the shade.
			const [from, to] = [a + (i + 0.1) * span, a + (i + 0.9) * span];
			ctx.strokeStyle = glass(dark, 0.55);
			ctx.lineWidth = Math.max(1.6, rise * 0.1);
			ctx.beginPath();
			ctx.moveTo(from, foot);
			ctx.bezierCurveTo(from, y + rise * 0.16, to, y + rise * 0.16, to, foot);
			ctx.stroke();
		});
	});
	block(ctx, a - 3, y - rise * 0.13, b - a + 6, rise * 0.17, 1.5, mix(light, '#ffffff', 0.3));
	ctx.fillStyle = glass(dark, 0.3);
	ctx.fillRect(a - 3, y + rise * 0.03, b - a + 6, 1.4);
	range(arches + 1, (i) => {
		const x = a + i * span;
		ctx.fillStyle = dark;
		ctx.fillRect(x - 0.8, y - rise * 0.62, 1.6, rise * 0.5);
		glow(g, x, y - rise * 0.64, 7, [
			[0, glass('#ffe9a8', 0.7)],
			[1, glass('#ffe9a8', 0)]
		]);
		ctx.fillStyle = '#fff3c4';
		dot(ctx, x, y - rise * 0.64, 2);
	});
};
/** A palm tree that bends in the wind, `h` pixels high. */
const palm = (g, x, y, h, leaves, [dark, light], lean = 0.16, seed = 2) => {
	const { ctx } = g;
	const roll = dice(seed);
	shadow(g, x, y, h * 0.3);
	const [tx, ty] = [x + h * lean, y - h * 0.78];
	/** A place on the stem. */
	const at = (t) => [x + h * lean * t ** 1.8, y - h * 0.78 * t];
	for (let i = 0; i < 26; i++) {
		const [[ax, ay], [bx, by]] = [at(i / 26), at((i + 1) / 26)];
		const wide = lerp(h * 0.05, h * 0.026, i / 26);
		ctx.lineCap = 'butt';
		ctx.strokeStyle = i % 2 ? dark : mix(dark, light, 0.55);
		ctx.lineWidth = wide;
		ctx.beginPath();
		ctx.moveTo(ax, ay + 0.6);
		ctx.lineTo(bx, by - 0.6);
		ctx.stroke();
	}
	// The leaves at the back first; each is a bent rib with fingers hanging from it.
	const ribs = [-2.9, -0.25, -2.45, -0.72, -3.25, 0.12, -2.02, -1.12, -1.57];
	ribs.forEach((turn, n) => {
		const a = turn + (roll() - 0.5) * 0.14;
		const long = h * (0.36 + roll() * 0.08);
		const [ex, ey] = [tx + Math.cos(a) * long, ty + Math.sin(a) * long * 0.62 + long * 0.34];
		const [mx, my] = [tx + Math.cos(a) * long * 0.6, ty + Math.sin(a) * long * 0.9 - long * 0.16];
		const color = leaves[Math.min(leaves.length - 1, 1 + Math.floor((n / ribs.length) * 3))];
		/** A place along the rib. */
		const rib = (t) => [
			(1 - t) ** 2 * tx + 2 * t * (1 - t) * mx + t * t * ex,
			(1 - t) ** 2 * ty + 2 * t * (1 - t) * my + t * t * ey
		];
		for (const [side, tone] of [
			[-1, mix(color, leaves[0], 0.45)],
			[1, color]
		]) {
			ctx.fillStyle = tone;
			ctx.beginPath();
			ctx.moveTo(tx, ty);
			for (let i = 1; i <= 11; i++) {
				const t = i / 11;
				const [px, py] = rib(t);
				const hang = h * 0.1 * Math.sin(Math.PI * clamp(t * 0.86 + 0.1, 0, 1));
				ctx.lineTo(px + side * hang * 0.26, py + hang * (side > 0 ? 1 : 0.62));
				ctx.lineTo(px, py);
			}
			for (let i = 11; i >= 0; i--) ctx.lineTo(...rib(i / 11));
			ctx.fill();
		}
		ctx.strokeStyle = leaves.at(-1);
		ctx.lineWidth = Math.max(0.7, h * 0.009);
		ctx.beginPath();
		ctx.moveTo(tx, ty);
		ctx.quadraticCurveTo(mx, my, ex, ey);
		ctx.stroke();
	});
	ctx.fillStyle = '#7a4a2c';
	for (const [dx, dy] of [
		[-0.026, 0.02],
		[0.022, 0.026],
		[0, 0.04]
	])
		dot(ctx, tx + dx * h, ty + dy * h, h * 0.021);
};
/** The stand beside a rowing course: rows of people under a roof, `w` pixels wide. */
const stand = (g, x, y, w, [roof, dark, post]) => {
	const { ctx } = g;
	const h = w * 0.34;
	const roll = dice(8);
	ctx.fillStyle = mix(post, '#33424e', 0.3);
	ctx.fillRect(x - w / 2, y - h * 0.66, w, h * 0.66);
	const rows = 4;
	range(rows, (row) => {
		const foot = y - h * 0.58 + (row / rows) * h * 0.52;
		ctx.fillStyle = row % 2 ? mix(post, '#33424e', 0.16) : post;
		ctx.fillRect(x - w / 2, foot + h * 0.06, w, h * 0.1);
		const size = h * 0.05;
		range(Math.floor(w / (size * 2.5)), (i) => {
			const px = x - w / 2 + size * 1.4 + i * size * 2.5;
			ctx.fillStyle = ['#e5402f', '#f6b53c', '#1d8388', '#3f6fd0', '#ffffff', '#7a4fc0'][
				Math.floor(roll() * 6)
			];
			block(ctx, px - size, foot, size * 2, size * 2.4, size * 0.8, ctx.fillStyle);
			ctx.fillStyle = ['#f0c29c', '#c98d68', '#8a5a3f', '#f6d3b4'][Math.floor(roll() * 4)];
			dot(ctx, px, foot - size * 0.5, size * 0.82);
		});
	});
	range(5, (i) => {
		ctx.fillStyle = '#f2f6f7';
		ctx.fillRect(x - w / 2 + (w * i) / 4 - 1, y - h, 2, h);
	});
	poly(
		g,
		[
			[x - w * 0.55, y - h * 0.88],
			[x - w * 0.47, y - h * 1.16],
			[x + w * 0.47, y - h * 1.16],
			[x + w * 0.55, y - h * 0.88]
		],
		roof
	);
	poly(
		g,
		[
			[x - w * 0.55, y - h * 0.88],
			[x + w * 0.55, y - h * 0.88],
			[x + w * 0.54, y - h * 0.8],
			[x - w * 0.54, y - h * 0.8]
		],
		dark
	);
	range(3, (i) => {
		const px = x + (i - 1) * w * 0.34;
		ctx.fillStyle = '#f2f6f7';
		ctx.fillRect(px, y - h * 1.5, 1.4, h * 0.36);
		poly(
			g,
			[
				[px + 1, y - h * 1.5],
				[px + w * 0.075, y - h * 1.43],
				[px + 1, y - h * 1.34]
			],
			['#f6b53c', '#e5402f', '#1d8388'][i]
		);
	});
};
/** A round map pin that stands on the ground, `h` pixels high. */
const pin = (g, x, y, h) => {
	const { ctx } = g;
	const r = h * 0.32;
	const cy = y - h + r;
	ctx.fillStyle = glass('#1c1030', 0.24);
	dot(ctx, x - g.sun * h * 0.06, y, r * 0.62, r * 0.17);
	const path = new Path2D();
	path.moveTo(x, y);
	path.bezierCurveTo(x - r * 0.25, y - h * 0.3, x - r, cy + r * 0.9, x - r, cy);
	path.arc(x, cy, r, Math.PI, 0);
	path.bezierCurveTo(x + r, cy + r * 0.9, x + r * 0.25, y - h * 0.3, x, y);
	const body = ctx.createRadialGradient(
		x + r * 0.34 * g.sun,
		cy - r * 0.4,
		r * 0.1,
		x,
		cy + r * 0.3,
		r * 1.9
	);
	body.addColorStop(0, '#ff8a70');
	body.addColorStop(0.35, '#ec3f2e');
	body.addColorStop(1, '#9c1b1e');
	ctx.fillStyle = body;
	ctx.fill(path);
	ctx.fillStyle = glass('#7a1216', 0.35);
	dot(ctx, x, cy + r * 0.05, r * 0.48);
	ctx.fillStyle = '#fffaf0';
	dot(ctx, x, cy, r * 0.44);
	ctx.fillStyle = glass('#ffffff', 0.55);
	dot(ctx, x + r * 0.5 * g.sun, cy - r * 0.56, r * 0.2, r * 0.13, 0.7 * g.sun);
};
/** A white sign with a number on it, on a post beside the road; `h` is its height. */
const sign = (g, x, y, h, text, color) => {
	const { ctx } = g;
	shadow(g, x, y, h * 0.2);
	ctx.fillStyle = '#dfe6e8';
	ctx.fillRect(x - h * 0.03, y - h * 0.7, h * 0.06, h * 0.7);
	ctx.fillStyle = '#aab7bd';
	ctx.fillRect(g.sun > 0 ? x - h * 0.03 : x, y - h * 0.7, h * 0.03, h * 0.7);
	block(ctx, x - h * 0.42, y - h, h * 0.84, h * 0.42, h * 0.07, '#ffffff');
	block(ctx, x - h * 0.385, y - h * 0.965, h * 0.77, h * 0.35, h * 0.05, color);
	ctx.fillStyle = '#ffffff';
	ctx.font = `800 ${h * 0.29}px Figtree, system-ui, sans-serif`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(text, x, y - h * 0.785);
};
/** Stars, more of them high in the sky. */
const stars = (g, w, [top, foot], count, seed = 5) => {
	const roll = dice(seed);
	range(count, () => {
		g.ctx.fillStyle = `rgb(255 255 255/${0.35 + roll() * 0.6})`;
		dot(g.ctx, roll() * w, lerp(top, foot, roll() ** 1.6), 0.5 + roll() * 0.9);
	});
};
/** A moon that is not full, with light around it. */
const moon = (g, x, y, r, color, dark) => {
	const { ctx } = g;
	glow(g, x, y, r * 3.4, [
		[0, glass(color, 0.34)],
		[0.5, glass(color, 0.1)],
		[1, glass(color, 0)]
	]);
	ctx.save();
	ctx.beginPath();
	ctx.arc(x, y, r, 0, TAU);
	ctx.clip();
	ctx.fillStyle = color;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
	ctx.fillStyle = glass(dark, 0.9);
	dot(ctx, x - r * 0.5, y - r * 0.28, r * 0.94);
	ctx.restore();
};
/** One burst of fireworks. */
const burst = (g, x, y, r, color, seed = 1) => {
	const { ctx } = g;
	const roll = dice(seed);
	glow(g, x, y, r * 1.3, [
		[0, glass(color, 0.4)],
		[1, glass(color, 0)]
	]);
	range(18, (i) => {
		const a = (i / 18) * TAU + roll() * 0.14;
		const far = r * (0.8 + roll() * 0.3);
		ctx.strokeStyle = glass(color, 0.9);
		ctx.lineWidth = Math.max(0.8, r * 0.05);
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(x + Math.cos(a) * r * 0.24, y + Math.sin(a) * r * 0.24);
		ctx.quadraticCurveTo(
			x + Math.cos(a) * far * 0.7,
			y + Math.sin(a) * far * 0.7,
			x + Math.cos(a) * far,
			y + Math.sin(a) * far + r * 0.12
		);
		ctx.stroke();
		ctx.fillStyle = '#ffffff';
		dot(ctx, x + Math.cos(a) * far, y + Math.sin(a) * far + r * 0.12, Math.max(0.7, r * 0.05));
	});
};
/** A whale under water, `s` pixels long, with its belly in the light from above. */
const whale = (g, x, y, s, [back, belly]) => {
	const { ctx } = g;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s / 100, s / 100);
	const body = new Path2D(
		'M48 2C44 -12 26 -18 6 -16C-14 -14 -28 -6 -40 -1C-44 -8 -52 -12 -58 -11C-56 -5 -53 -1 -48 2C-54 5 -57 10 -58 15C-50 15 -44 10 -40 5C-26 12 -6 17 14 15C34 13 46 10 48 2z'
	);
	ctx.fillStyle = back;
	ctx.fill(body);
	ctx.save();
	ctx.clip(body);
	ctx.fillStyle = belly;
	ctx.beginPath();
	ctx.moveTo(50, 1);
	ctx.bezierCurveTo(30, 9, 6, 6, -20, 7);
	ctx.lineTo(-10, 22);
	ctx.lineTo(50, 22);
	ctx.closePath();
	ctx.fill();
	ctx.strokeStyle = glass(back, 0.5);
	ctx.lineWidth = 0.8;
	range(6, (i) => {
		ctx.beginPath();
		ctx.moveTo(46 - i * 2, 6 + i * 1.4);
		ctx.quadraticCurveTo(24 - i * 3, 11 + i * 1.4, 2, 9 + i * 1.5);
		ctx.stroke();
	});
	ctx.fillStyle = glass('#ffffff', 0.2);
	dot(ctx, 10, -13, 30, 3.4, 0.05);
	ctx.restore();
	ctx.fillStyle = mix(back, '#000000', 0.18);
	ctx.beginPath();
	ctx.moveTo(18, 8);
	ctx.bezierCurveTo(12, 18, 4, 25, -4, 27);
	ctx.bezierCurveTo(-3, 19, 2, 12, 8, 7);
	ctx.fill();
	ctx.fillStyle = '#ffffff';
	dot(ctx, 36, 1, 1.5);
	ctx.fillStyle = '#10202c';
	dot(ctx, 36.3, 1, 0.9);
	ctx.restore();
};

/**
 * The arch over the finish, blown up with air: two legs, a bar with a chequered band, and small flags.
 * `size` is its height, and [x, y] the middle between its feet.
 */
const arch = (g, x, y, size, [color, dark]) => {
	const { ctx, sun: s } = g;
	const [half, leg] = [size * 0.5, size * 0.17];
	shadow(g, x - half, y, leg * 0.9);
	shadow(g, x + half, y, leg * 0.9);
	const path = new Path2D();
	path.moveTo(x - half - leg / 2, y);
	path.lineTo(x - half - leg / 2, y - size * 0.72);
	path.quadraticCurveTo(x - half - leg / 2, y - size, x - half + leg * 0.9, y - size);
	path.lineTo(x + half - leg * 0.9, y - size);
	path.quadraticCurveTo(x + half + leg / 2, y - size, x + half + leg / 2, y - size * 0.72);
	path.lineTo(x + half + leg / 2, y);
	path.lineTo(x + half - leg / 2, y);
	path.lineTo(x + half - leg / 2, y - size * 0.66);
	path.quadraticCurveTo(x + half - leg / 2, y - size * 0.74, x + half - leg, y - size * 0.74);
	path.lineTo(x - half + leg, y - size * 0.74);
	path.quadraticCurveTo(x - half + leg / 2, y - size * 0.74, x - half + leg / 2, y - size * 0.66);
	path.lineTo(x - half + leg / 2, y);
	path.closePath();
	ctx.fillStyle = fade(g, y - size, y, [mix(color, '#ffffff', 0.22), color, dark]);
	ctx.fill(path);
	KIT.inside(g, path, () => {
		// Each leg is round: light on the side of the sun, dark on the other.
		for (const at of [x - half, x + half]) {
			ctx.fillStyle = glass(dark, 0.5);
			ctx.fillRect(s > 0 ? at - leg / 2 : at + leg * 0.2, y - size * 0.8, leg * 0.3, size);
			ctx.fillStyle = glass('#ffffff', 0.34);
			ctx.fillRect(at + (s > 0 ? 0.16 : -0.3) * leg, y - size * 0.8, leg * 0.14, size);
		}
		ctx.fillStyle = glass('#ffffff', 0.3);
		ctx.fillRect(x - half, y - size * 0.975, half * 2, size * 0.035);
		ctx.fillStyle = glass(dark, 0.5);
		ctx.fillRect(x - half, y - size * 0.775, half * 2, size * 0.05);
	});
	// The chequered band on the bar.
	const [wide, tile] = [half * 1.3, size * 0.056];
	ctx.fillStyle = '#ffffff';
	ctx.fillRect(x - wide / 2, y - size * 0.93, wide, tile * 2);
	ctx.fillStyle = '#1b2430';
	range(Math.round(wide / tile), (i) =>
		ctx.fillRect(x - wide / 2 + i * tile, y - size * 0.93 + (i % 2) * tile, tile, tile)
	);
	for (const way of [-1, 1]) {
		const [fx, fy] = [x + way * half * 0.86, y - size];
		ctx.fillStyle = '#eef2f4';
		ctx.fillRect(fx - size * 0.01, fy - size * 0.24, size * 0.02, size * 0.25);
		KIT.poly(
			g,
			[
				[fx, fy - size * 0.24],
				[fx + size * 0.19, fy - size * 0.18],
				[fx, fy - size * 0.11]
			],
			way < 0 ? '#ffd36a' : '#ffffff'
		);
	}
};

/**
 * The sky down to `foot`. Behind the words, above `v.sky`, it stays between its first two colors, so they
 * are easy to read; the light at the horizon comes below them.
 */
const calm = (g, v, foot, colors) => {
	const last = colors.length - 1;
	const words = clamp(v.sky / foot, 1 / last, 0.86);
	KIT.sky(
		g,
		v.w,
		foot,
		colors.map((color, i) => [i < 2 ? i * words : lerp(words, 1, (i - 1) / (last - 1)), color])
	);
};

/** Everything other drawings take from here. */
export const THINGS = {
	arch,
	calm,
	skyline,
	church,
	bridge,
	palm,
	stand,
	pin,
	sign,
	stars,
	moon,
	burst,
	whale
};
