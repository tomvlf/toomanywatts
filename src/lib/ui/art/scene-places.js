// SPDX-License-Identifier: Apache-2.0
// The places you ride and run through. Each kind of day has its own place, and the mountains in it are
// the steps of the workout: one top for every hard part, as wide as it lasts. A place paints itself in
// layers from far to near, so the page can let the near ones pass faster.
import { KIT } from './scene-kit.js';
import { SHEETS } from './scene-sheets.js';
import { STREET } from './scene-street.js';
import { SHORES } from './scene-waters.js';
import { P } from './places.js';

const {
	birch,
	birds,
	bush,
	cloud,
	dice,
	dot,
	fade,
	field,
	flowers,
	glass,
	glow,
	grass,
	hedge,
	hill,
	house,
	inside,
	lerp,
	mist,
	mix,
	mountain,
	oak,
	pine,
	poplar,
	poly,
	posts,
	range,
	road,
	shadow,
	sky,
	streaks,
	sun,
	village,
	waves,
	wood
} = KIT;
const { art, reeds, sheets, tops, water } = SHEETS;
const { crowd, gable, startArch, wallWithDoor } = STREET;
const { waterPlaces } = SHORES;

/** The mountains of the workout, the widest at the back. */
const peaks = (g, v, look) => {
	const list = tops(v).map((p, i) => ({ ...p, i }));
	list.sort((a, b) => b.half - a.half);
	for (const p of list)
		mountain(g, {
			x: p.x,
			top: p.y,
			base: v.hz + 16,
			left: p.half * (1.05 + 0.16 * (p.i % 2)),
			right: p.half * (1.2 - 0.16 * (p.i % 2)),
			seed: 5 + p.i * 7,
			...look
		});
};
/** Smaller mountains far behind, over the whole width. */
const behind = (g, v, { count = 6, high = 0.42, seed = 2, ...look }) => {
	const roll = dice(seed);
	const room = Math.min(v.hz - v.sky, v.w * 0.6, 300);
	const all = range(
		Math.round(count * Math.max(1, v.w / 620)),
		(i, n = Math.round(count * Math.max(1, v.w / 620))) => ({
			x: ((i + 0.5) / n + (roll() - 0.5) * 0.12) * v.w,
			high: room * high * (0.6 + roll() * 0.55),
			seed: seed + i * 5
		})
	);
	for (const m of all)
		mountain(g, {
			x: m.x,
			top: v.hz - m.high,
			base: v.hz + 14,
			left: m.high * 1.5 + 20,
			right: m.high * 1.6 + 20,
			seed: m.seed,
			rough: 0.9,
			...look
		});
};
/** The land between the horizon (0) and the far side of the road (1), at a place x. */
const between = (v, t) => (x) => lerp(v.hz, v.y(x) - 13 * v.k, t);
/** The sum of two lines. */
const plus = (f, g) => (x) => f(x) + g(x);

/** What grows in front of the road, close to us. */
const front = (g, v, { ground, blades, seed = 5, high = 20 }) => {
	const k = v.k / 1.9;
	/** The edge of the road on your side. */
	const y = (x) => v.y(x) + 11 * v.k;
	const { ctx } = g;
	hill(g, {
		y: plus(y, (x) => Math.sin(x * 0.05) * 1.2),
		colors: ground,
		foot: v.h + 4,
		seed,
		spots: 8,
		deep: 60
	});
	for (const [down, size, share] of [
		[2, 0.7, 1],
		[16, 1, 0.8],
		[34, 1.3, 0.7]
	])
		grass(g, {
			y: (x) => y(x) + down * k,
			low: 5 * k * size,
			high: high * k * size,
			colors: blades,
			count: Math.round((v.w / 2.3) * share),
			seed: seed + down,
			wide: 1.3 * size * k
		});
	ctx.globalAlpha = 1;
};
/** Places for flowers in the front: [x, y, height]. */
const beds = (v, count, seed, low, high, groups = 5) => {
	const roll = dice(seed);
	const k = v.k / 1.9;
	return range(Math.round(count * Math.max(1, v.w / 430)), (i) => {
		const u = groups ? ((i % groups) + 0.5) / groups + (roll() - 0.5) * 0.16 : roll();
		const x = u * v.w;
		return [x, v.y(x) + (17 + roll() * 26) * k + 11 * v.k * 0.3, lerp(low, high, roll()) * k];
	}).sort((a, b) => a[1] - b[1]);
};

export const PLACES = {
	/* ---- a hard day: the high mountains in evening light ---- */
	hard(v) {
		const s = sheets(v, 1);
		const look = { fog: '#f8b27a' };
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#ff9a52', '#ffb867', '#ffd58f', '#ffe9bb']);
		sun(g, v.w * 0.86, v.hz - 74, Math.min(34, v.w * 0.075), '#fff6d8', '#ffe59a');
		streaks(g, v.w, v.sky * 0.5, v.hz - 60, '#fff0cf', 4, 10);
		g = s.next(0.06);
		behind(g, v, {
			...look,
			count: 6,
			high: 0.5,
			seed: 3,
			tones: ['#d98a72', '#e79a74', '#f4b184', '#fdc795'],
			snow: ['#f3c3a0', '#fff0d6'],
			line: 0.34,
			mist: 0.9
		});
		peaks(g, v, {
			...look,
			tones: ['#7c2f3c', '#a8433c', '#e06c3e', '#f99c55'],
			snow: ['#e7a68c', '#fff6e4'],
			line: 0.3,
			mist: 0.55
		});
		mist(g, v.hz + 4, 26, '#ffcf98', 0.55);
		g = s.next(0.22);
		const w1 = waves(4, [
			[16, 120],
			[6, 43]
		]);
		const low = plus(between(v, 0.02), (x) => w1(x) - 4);
		hill(g, { y: low, colors: ['#b9523f', '#9a3f3e'], foot: v.h, edge: '#f0915c', deep: 60 });
		wood(g, {
			y: plus(low, () => 3),
			gap: 6.5,
			low: 11,
			high: 21,
			tones: ['#4f1f30', '#6f2b38', '#a04440'],
			seed: 6,
			deep: 9
		});
		const w2 = waves(9, [
			[10, 160],
			[4, 52]
		]);
		const mid = plus(between(v, 0.3), w2);
		g = s.next(0.4);
		hill(g, {
			y: mid,
			colors: ['#f6b355', '#d9813f', '#b65a3a'],
			foot: v.h,
			edge: '#ffdb8a',
			deep: 80,
			seed: 3
		});
		field(g, {
			y: mid,
			u0: v.w * 0.5,
			u1: v.w * 0.86,
			t0: 0.05,
			t1: 0.5,
			deep: 70,
			colors: ['#ffc86c', '#e89a47'],
			rows: 9,
			lean: 0.1
		});
		field(g, {
			y: mid,
			u0: -v.w * 0.05,
			u1: v.w * 0.24,
			t0: 0.05,
			t1: 0.42,
			deep: 66,
			colors: ['#e9964a', '#c97238'],
			rows: 8,
			lean: -0.2
		});
		const hut = {
			wall: '#ffe2b4',
			side: '#a8583e',
			roof: '#7a2f3a',
			dark: '#571f30',
			pane: '#ffd977'
		};
		house(g, v.w * 0.9, mid(v.w * 0.9) + 13, 22, hut);
		house(g, v.w * 0.08, mid(v.w * 0.08) + 10, 17, hut);
		const gold = ['#8a3a2c', '#b9552f', '#e58a37', '#ffbe5c'];
		for (const [u, t, h, n] of [
			[0.8, 12, 34, 1],
			[0.74, 20, 44, 2],
			[0.97, 26, 58, 3],
			[0.16, 16, 36, 4],
			[0.03, 28, 52, 5]
		])
			oak(g, v.w * u, mid(v.w * u) + t, h, gold, ['#4f2430', '#7d3c38'], n);
		wood(g, {
			y: plus(between(v, 0.62), w2),
			a: v.w * 0.55,
			b: v.w * 1.02,
			gap: 26,
			low: 44,
			high: 74,
			tones: ['#4a1c2e', '#6d2a38', '#96403f', '#c9633f'],
			seed: 12,
			deep: 16
		});
		wood(g, {
			y: plus(between(v, 0.66), w2),
			a: -10,
			b: v.w * 0.22,
			gap: 24,
			low: 46,
			high: 78,
			tones: ['#4a1c2e', '#6d2a38', '#96403f', '#c9633f'],
			seed: 15,
			deep: 14
		});
		g = s.next(1);
		hill(g, {
			y: between(v, 0.78),
			colors: ['#dc8a42', '#b65f38', '#7d3a38'],
			foot: v.h,
			edge: '#ffce7a',
			deep: 40,
			seed: 8
		});
		grass(g, {
			y: between(v, 0.84),
			low: 3,
			high: 9,
			colors: ['#f2ad57', '#a8553a', '#ffd07a'],
			count: v.w * 1.1,
			seed: 3,
			wide: 0.9
		});
		grass(g, {
			y: between(v, 1),
			low: 4,
			high: 13,
			colors: ['#e0974a', '#8a4036', '#ffcf78'],
			count: v.w * 0.9,
			seed: 4,
			wide: 1.1
		});
		posts(g, v);
		road(g, { ...v, tones: ['#5d4a62', '#8c7183', '#c39a92'], line: '#fff1dc' });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#7c3440', '#4c1d33', '#36142a'],
			blades: ['#98433f', '#6b2b3b', '#c7693f', '#48203a']
		});
		flowers(g, beds(v, 20, 4, 14, 26), {
			petals: ['#ffd36a', '#fff1d8', '#ff8f5a'],
			stem: '#8a4038',
			size: 3.1,
			heart: '#7a3a20'
		});
		return s;
	},

	/* ---- all out: the last steep part of a race, in red light ---- */
	allout(v) {
		const s = sheets(v, -1);
		const look = { fog: '#ffa07c' };
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#f2554f', '#ff7a5c', '#ffa873', '#ffdba6']);
		sun(g, v.w * 0.2, v.hz - 70, Math.min(34, v.w * 0.075), '#fff3cf', '#ffd489');
		streaks(g, v.w, v.sky * 0.5, v.hz - 60, '#ffe0bd', 14, 10);
		g = s.next(0.06);
		behind(g, v, {
			...look,
			count: 6,
			high: 0.5,
			seed: 31,
			tones: ['#cf5f5a', '#e0745f', '#f28c68', '#ffaa78'],
			snow: ['#f4b49c', '#ffe9d2'],
			line: 0.3,
			mist: 0.9
		});
		peaks(g, v, {
			...look,
			tones: ['#5d1630', '#8c2336', '#c63d3a', '#f0694a'],
			snow: ['#e79a94', '#fff1e4'],
			line: 0.36,
			mist: 0.5,
			steep: 0.8,
			rough: 1.2
		});
		mist(g, v.hz + 4, 24, '#ffb98c', 0.5);
		g = s.next(0.24);
		const w1 = waves(41, [
			[14, 120],
			[6, 42]
		]);
		const low = plus(between(v, 0.16), w1);
		hill(g, { y: low, colors: ['#b23a3a', '#7a2436'], foot: v.h, edge: '#ff8a5c', deep: 70 });
		wood(g, {
			y: plus(low, () => 4),
			gap: 9,
			low: 14,
			high: 30,
			tones: ['#3d1028', '#5c1a30', '#96303a', '#d85a44'],
			seed: 6,
			deep: 14
		});
		g = s.next(1);
		hill(g, {
			y: between(v, 0.62),
			colors: ['#c94f3c', '#8a2b38', '#5a1a30'],
			foot: v.h,
			edge: '#ffa468',
			deep: 50,
			seed: 8
		});
		grass(g, {
			y: between(v, 0.8),
			low: 3,
			high: 9,
			colors: ['#e87a4a', '#7c2636', '#ffb06c'],
			count: v.w,
			seed: 3,
			wide: 0.9
		});
		// People on both sides of the last part, closer together near the top.
		const side = (x) => v.y(x) - 15 * v.k;
		crowd(g, {
			y: (x) => side(x) - 9 * v.k,
			a: v.w * 0.44,
			b: v.w + 20,
			size: 0.56 * v.k,
			seed: 12,
			gap: 34
		});
		crowd(g, {
			y: (x) => side(x),
			a: v.w * 0.36,
			b: v.w + 20,
			size: 0.62 * v.k,
			seed: 15,
			gap: 39
		});
		for (const [u, color, n] of [
			[0.5, '#f6b53c', 0],
			[0.72, '#1d8388', 1],
			[0.93, '#ffffff', 2]
		]) {
			const [x, y] = [v.w * u, side(v.w * u) - 118 * v.k];
			g.ctx.fillStyle = '#4a1a28';
			g.ctx.fillRect(x, y - 46 * v.k, 2 * v.k, 120 * v.k);
			g.ctx.fillStyle = color;
			g.ctx.beginPath();
			g.ctx.moveTo(x + 2 * v.k, y - 46 * v.k);
			g.ctx.bezierCurveTo(
				x + 18 * v.k,
				y - (54 - n * 3) * v.k,
				x + 30 * v.k,
				y - 36 * v.k,
				x + 50 * v.k,
				y - 45 * v.k
			);
			g.ctx.lineTo(x + 48 * v.k, y - 16 * v.k);
			g.ctx.bezierCurveTo(
				x + 30 * v.k,
				y - 8 * v.k,
				x + 18 * v.k,
				y - 26 * v.k,
				x + 2 * v.k,
				y - 16 * v.k
			);
			g.ctx.fill();
		}
		grass(g, {
			y: (x) => side(x) + 2 * v.k,
			low: 3,
			high: 11,
			colors: ['#d4583f', '#5a1a30', '#ff9a5c'],
			count: v.w * 0.9,
			seed: 4,
			wide: 1
		});
		road(g, { ...v, tones: ['#4f3448', '#7c5664', '#b98078'], line: '#fff1dc' });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#6f1f34', '#40112a', '#2c0c22'],
			blades: ['#8c2b3a', '#521830', '#c64e40', '#34102a']
		});
		return s;
	},

	/* ---- a medium day: green hills in spring ---- */
	medium(v) {
		const s = sheets(v, 1);
		const look = { fog: '#d9efb4' };
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#93d1a0', '#bfe3a4', '#e2f1bd', '#f6fad9']);
		sun(g, v.w * 0.84, v.sky + 26, Math.min(26, v.w * 0.06), '#fffef0', '#fdffd9');
		cloud(g, v.w * 0.2, v.sky + (v.hz - v.sky) * 0.34, 78, '#ffffff', '#d5ead0', 3);
		cloud(g, v.w * 0.66, v.sky + (v.hz - v.sky) * 0.2, 54, '#ffffff', '#d5ead0', 8);
		g = s.next(0.06);
		behind(g, v, {
			...look,
			count: 6,
			high: 0.44,
			seed: 9,
			tones: ['#8fc4a0', '#a0d0a2', '#b8dfae', '#cdeab9'],
			mist: 0.95,
			steep: 1
		});
		peaks(g, v, {
			...look,
			tones: ['#2d6b55', '#3f8a59', '#67ab5a', '#93cb68'],
			mist: 0.62,
			steep: 1,
			rough: 0.8
		});
		// Woods climb up the sides of the tops.
		const roll = dice(14);
		for (const p of tops(v))
			range(Math.round(p.half * 0.42), () => {
				const u = (roll() * 2 - 1) * 0.86;
				const t = Math.abs(u) + roll() * (1 - Math.abs(u));
				return [p.x + u * p.half, p.y + p.high * Math.max(t, 0.22) + 6, 6 + roll() * 9];
			})
				.sort((a, b) => a[1] - b[1])
				.forEach(([x, y, h]) =>
					pine(g, x, Math.min(y, v.hz + 8), h, ['#235a48', '#2f7350', '#58994f'])
				);
		mist(g, v.hz + 4, 24, '#eef8cf', 0.6);
		g = s.next(0.22);
		const w1 = waves(3, [
			[15, 130],
			[5, 50]
		]);
		const low = plus(between(v, 0.02), (x) => w1(x) - 3);
		hill(g, { y: low, colors: ['#8fca5c', '#63ab4f'], foot: v.h, edge: '#dcf29a', deep: 60 });
		for (const [u0, u1, a, b, lean] of [
			[0.02, 0.2, '#f6d84f', '#dcb535', -0.3],
			[0.24, 0.42, '#7fbf55', '#63a648', 0],
			[0.47, 0.6, '#c6dd76', '#a5c45c', 0.1],
			[0.64, 0.86, '#f6d84f', '#dcb535', 0.3]
		])
			field(g, {
				y: low,
				u0: v.w * u0,
				u1: v.w * u1,
				t0: 0.08,
				t1: 0.5,
				deep: 52,
				colors: [a, b],
				rows: 10,
				lean,
				line: 0.8
			});
		hedge(
			g,
			[
				[v.w * 0.22, low(v.w * 0.22) + 5],
				[v.w * 0.19, low(v.w * 0.19) + 34]
			],
			5,
			['#2f7350', '#4d9450', '#7dbb55']
		);
		hedge(
			g,
			[
				[v.w * 0.45, low(v.w * 0.45) + 4],
				[v.w * 0.46, low(v.w * 0.46) + 32]
			],
			5,
			['#2f7350', '#4d9450', '#7dbb55']
		);
		village(g, v.w * 0.55, low(v.w * 0.55) + 6, 30);
		const leaves = ['#256a4c', '#388a50', '#62b04f', '#a4d65c'];
		for (const [u, t, h, n] of [
			[0.36, 9, 22, 1],
			[0.4, 12, 27, 2],
			[0.9, 12, 28, 3],
			[0.96, 15, 33, 4],
			[0.05, 11, 24, 5]
		])
			oak(g, v.w * u, low(v.w * u) + t, h, leaves, undefined, n);
		const w2 = waves(8, [
			[9, 170],
			[4, 56]
		]);
		const mid = plus(between(v, 0.42), w2);
		g = s.next(0.45);
		hill(g, {
			y: mid,
			colors: ['#a8da5f', '#6fb74f', '#4c9a49'],
			foot: v.h,
			edge: '#eefaa6',
			deep: 80,
			seed: 3
		});
		art(g, v.w * 0.87, mid(v.w * 0.87) + 9, 1.25, P.mill('#b9764a', '#74452f', '#fff8ea', 20));
		for (const [u, t, size, flip] of [
			[0.1, 20, 0.62, 1],
			[0.2, 27, 0.74, -1],
			[0.66, 22, 0.66, 1]
		]) {
			shadow(g, v.w * u, mid(v.w * u) + t, 13 * size);
			art(g, v.w * u, mid(v.w * u) + t, size * flip, P.cow());
		}
		for (const [u, t, h, n] of [
			[0.02, 30, 74, 6],
			[1.0, 34, 92, 8]
		])
			oak(g, v.w * u, mid(v.w * u) + t, h, leaves, undefined, n);
		g = s.next(1);
		hill(g, {
			y: between(v, 0.8),
			colors: ['#8fce55', '#5aa84c', '#37803f'],
			foot: v.h,
			edge: '#e3f79a',
			deep: 40,
			seed: 8
		});
		grass(g, {
			y: between(v, 0.86),
			low: 3,
			high: 9,
			colors: ['#a9dd63', '#4c9a49', '#d6f08a'],
			count: v.w * 1.1,
			seed: 3,
			wide: 0.9
		});
		grass(g, {
			y: between(v, 1),
			low: 4,
			high: 13,
			colors: ['#8fce55', '#3f8a45', '#cdea7c'],
			count: v.w * 0.9,
			seed: 4,
			wide: 1.1
		});
		posts(g, v);
		road(g, { ...v, tones: ['#6a7a78', '#93a29b', '#c3cdb9'] });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#4c9a49', '#22663c', '#174a30'],
			blades: ['#6db84f', '#2f7a42', '#a5d85f', '#1f5c38']
		});
		flowers(g, beds(v, 30, 4, 16, 34), {
			petals: ['#f2402e', '#ff5a3a', '#e6321f'],
			stem: '#2f7a42',
			size: 4.6
		});
		flowers(g, beds(v, 16, 9, 10, 20, 0), {
			petals: ['#ffffff', '#ffe768'],
			stem: '#3f8a45',
			size: 2.6,
			heart: '#f2b52c'
		});
		return s;
	},

	/* ---- an easy day: along the river ---- */
	easy(v) {
		const s = sheets(v, 1);
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#5cb4ea', '#8fd0f3', '#c8eafa', '#f1faf7']);
		sun(g, v.w * 0.82, v.sky + 30, Math.min(27, v.w * 0.062), '#fffdf0', '#fff6c9');
		cloud(g, v.w * 0.2, v.sky + (v.hz - v.sky) * 0.3, 96, '#ffffff', '#bfe0f0', 5);
		cloud(g, v.w * 0.62, v.sky + (v.hz - v.sky) * 0.56, 70, '#ffffff', '#cfe8f2', 2);
		cloud(g, v.w * 1.0, v.sky + (v.hz - v.sky) * 0.42, 84, '#ffffff', '#c5e3f0', 7);
		birds(
			g,
			[
				[v.w * 0.5, v.sky + 34],
				[v.w * 0.55, v.sky + 26],
				[v.w * 0.57, v.sky + 40]
			],
			'#3c7c9a',
			0.9
		);
		g = s.next(0.08);
		// A quiet day has low round hills, as high as the workout is hard.
		const w0 = waves(21, [
			[12, 190],
			[5, 70]
		]);
		/** How much the workout lifts the hills here. */
		const soft = (x) =>
			tops(v).reduce(
				(m, p) => Math.max(m, p.high * 0.42 * Math.exp(-(((x - p.x) / (p.half * 1.5)) ** 2))),
				0
			);
		hill(g, {
			y: (x) => v.hz - 14 - soft(x) + w0(x) * 0.7,
			colors: ['#a5d6c4', '#bfe5c8'],
			foot: v.hz + 12,
			edge: '#e6f8e4',
			deep: 60
		});
		hill(g, {
			y: (x) => v.hz - 4 - soft(x) * 0.5 + w0(x + 200) * 0.6,
			colors: ['#8ccb92', '#b0dfa4'],
			foot: v.hz + 12,
			edge: '#dcf5c4',
			deep: 40,
			seed: 5
		});
		wood(g, {
			y: (x) => v.hz - 3 - soft(x) * 0.5 + w0(x + 200) * 0.6,
			gap: 9,
			low: 7,
			high: 13,
			tones: ['#5fa887', '#74ba8c', '#93cf94', '#b3e09c'],
			kind: oak,
			seed: 4,
			deep: 6
		});
		g = s.next(0.2);
		const bank = lerp(v.hz, v.base - 13 * v.k, 0.16);
		hill(g, {
			y: (x) => v.hz + 2 + w0(x + 80) * 0.15,
			colors: ['#9fdb74', '#6dbf5a'],
			foot: bank + 2,
			edge: '#e6f9b4',
			deep: 30
		});
		field(g, {
			y: () => v.hz + 3,
			u0: v.w * 0.3,
			u1: v.w * 0.52,
			t0: 0.06,
			t1: 0.7,
			deep: 15,
			colors: ['#ffdf5a', '#e6bd3c'],
			rows: 9
		});
		village(g, v.w * 0.44, v.hz + 7, 42, { roof: '#e0684a', dark: '#b04a38' });
		const leaves = ['#236b52', '#2f8a5a', '#52ab60', '#92d06c'];
		const row = [
			[0.62, 62],
			[0.685, 72],
			[0.755, 84],
			[0.835, 98],
			[0.925, 114],
			[1.02, 130]
		];
		const small = Math.min(1, (v.hz - v.sky) / 190);
		row.forEach(([u, h], i) =>
			poplar(g, v.w * u, bank - 1 + i * 0.7, h * small, leaves, undefined, i + 1)
		);
		[
			[0.03, 40],
			[0.1, 32],
			[0.16, 27]
		].forEach(([u, h], i) => oak(g, v.w * u, bank, h, leaves, undefined, i + 3));
		// The river, with the trees and the sky in it.
		const shore = lerp(v.hz, v.base - 13 * v.k, 0.66);
		water(g, v, {
			top: bank,
			foot: shore + 6,
			colors: ['#a9dcf0', '#5fb4dc', '#3b93c6'],
			mirror: 0.5
		});
		art(g, v.w * 0.2, bank + (shore - bank) * 0.5, 0.95, P.barge());
		art(g, v.w * 0.76, bank + (shore - bank) * 0.8, 0.5, P.duck());
		art(g, v.w * 0.83, bank + (shore - bank) * 0.86, 0.42, P.duck('#8a6a4c', '#c6a27c'));
		g = s.next(1);
		hill(g, {
			y: between(v, 0.72),
			colors: ['#8fd163', '#55ad4f', '#2f8a4a'],
			foot: v.h,
			edge: '#dcf7a0',
			deep: 40,
			seed: 8
		});
		reeds(
			g,
			v,
			between(v, 0.76),
			[
				[0.0, 0.2],
				[0.72, 1]
			],
			46,
			6
		);
		grass(g, {
			y: between(v, 0.84),
			low: 3,
			high: 10,
			colors: ['#a9e070', '#479f4c', '#d4f494'],
			count: v.w * 1.1,
			seed: 3,
			wide: 0.9
		});
		grass(g, {
			y: between(v, 1),
			low: 4,
			high: 13,
			colors: ['#8fd163', '#3a8f48', '#cdee86'],
			count: v.w * 0.9,
			seed: 4,
			wide: 1.1
		});
		road(g, { ...v, tones: ['#b49a70', '#dcc79c', '#f4e7c6'], kind: 'sand' });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#4aa54f', '#1f7545', '#125539'],
			blades: ['#6cc055', '#2a8549', '#a8e06c', '#176040']
		});
		flowers(g, beds(v, 34, 4, 9, 20, 0), {
			petals: ['#ffffff', '#ffffff', '#ffe768'],
			stem: '#3a8f48',
			size: 3,
			heart: '#f5b62c'
		});
		flowers(g, beds(v, 12, 11, 18, 30), {
			petals: ['#4f7be0', '#6a92f0'],
			stem: '#2a8549',
			size: 3.6,
			heart: '#ffffff'
		});
		return s;
	},

	/* ---- a long day: lavender at sunset ---- */
	long(v) {
		const s = sheets(v, -1);
		const look = { fog: '#f6b9a0' };
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#e8788a', '#f9966f', '#ffbd80', '#ffe3af']);
		sun(g, v.w * 0.2, v.hz - 56, Math.min(38, v.w * 0.085), '#fff3cf', '#ffdc92');
		streaks(g, v.w, v.sky * 0.6, v.hz - 70, '#ffe2c0', 9, 11);
		g = s.next(0.06);
		behind(g, v, {
			...look,
			count: 6,
			high: 0.42,
			seed: 13,
			tones: ['#c58aa8', '#d59aa6', '#e9aea5', '#f8c5a8'],
			mist: 0.9,
			steep: 1.05
		});
		peaks(g, v, {
			...look,
			tones: ['#4b3577', '#684a93', '#9a68a8', '#d98f9f'],
			mist: 0.66,
			steep: 1.02,
			rough: 0.8
		});
		mist(g, v.hz + 4, 26, '#ffd3a8', 0.6);
		art(g, v.w * 0.37, v.sky + 44, Math.min(0.8, v.w / 500), P.hotAir());
		g = s.next(0.22);
		const w1 = waves(17, [
			[13, 150],
			[5, 52]
		]);
		const low = plus(between(v, 0.03), (x) => w1(x) - 3);
		hill(g, { y: low, colors: ['#b0708f', '#8a5688'], foot: v.h, edge: '#f7b49c', deep: 60 });
		for (const [u0, u1, a, b] of [
			[0.04, 0.3, '#f2b26c', '#d88f55'],
			[0.36, 0.55, '#9a6aa8', '#7f5496'],
			[0.62, 0.95, '#f2b26c', '#d88f55']
		])
			field(g, {
				y: low,
				u0: v.w * u0,
				u1: v.w * u1,
				t0: 0.1,
				t1: 0.46,
				deep: 50,
				colors: [a, b],
				rows: 10,
				line: 0.8
			});
		wood(g, {
			y: plus(low, () => 4),
			gap: 21,
			low: 9,
			high: 17,
			tones: ['#4a3468', '#5f4378', '#8a5a86', '#c27f8c'],
			kind: oak,
			seed: 8,
			deep: 8
		});
		house(g, v.w * 0.74, low(v.w * 0.74) + 12, 20, {
			wall: '#ffe3bd',
			side: '#c98a78',
			roof: '#b9574a',
			dark: '#8a3d4a'
		});
		const night = ['#2f2350', '#42316a', '#654581', '#a8698a'];
		[
			[0.82, 44],
			[0.86, 52],
			[0.9, 40]
		].forEach(([u, h], i) => poplar(g, v.w * u, low(v.w * u) + 14, h, night, undefined, i, 0.085));
		// Lavender in rows that run to the horizon.
		const start = between(v, 0.3);
		g = s.next(0.55);
		hill(g, {
			y: start,
			colors: ['#8b62b8', '#6a48a0', '#51378a'],
			foot: v.h,
			edge: '#e7a7c0',
			deep: 90,
			seed: 3
		});
		lavender(g, v, start, v.w * 0.42);
		[
			[0.03, 96],
			[0.97, 118],
			[1.05, 104]
		].forEach(([u, h], i) =>
			poplar(
				g,
				v.w * u,
				start(v.w * u) + 26,
				h * Math.min(1, v.k / 1.6),
				night,
				undefined,
				i + 5,
				0.085
			)
		);
		g = s.next(1);
		hill(g, {
			y: between(v, 0.86),
			colors: ['#a05f8c', '#6d4388', '#4a2f72'],
			foot: v.h,
			edge: '#f3a99c',
			deep: 40,
			seed: 8
		});
		grass(g, {
			y: between(v, 0.92),
			low: 3,
			high: 9,
			colors: ['#c98092', '#6d4388', '#f3b59a'],
			count: v.w,
			seed: 3,
			wide: 0.9
		});
		grass(g, {
			y: between(v, 1),
			low: 4,
			high: 12,
			colors: ['#b06f90', '#573a80', '#efa994'],
			count: v.w * 0.8,
			seed: 4,
			wide: 1.1
		});
		posts(g, v);
		road(g, { ...v, tones: ['#6a5578', '#97788e', '#cf9f9c'], line: '#fff0df' });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#553680', '#35215e', '#26184a'],
			blades: ['#7a4f94', '#432c70', '#b87594', '#33205c'],
			high: 16
		});
		flowers(g, beds(v, 64, 4, 26, 46, 0), {
			petals: ['#a07be6', '#8a62d8', '#bb9af2'],
			stem: '#5d4a86',
			size: 3.1,
			kind: 'spike'
		});
		return s;
	},

	/* ---- a run: heather and birches ---- */
	run(v) {
		const s = sheets(v, -1);
		const look = { fog: '#ffd3cf' };
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#ff9fb4', '#ffbcc0', '#ffd9cd', '#fff1e0']);
		sun(g, v.w * 0.78, v.hz - 92, Math.min(30, v.w * 0.07), '#fffaf0', '#fff0d2');
		cloud(g, v.w * 0.24, v.sky + (v.hz - v.sky) * 0.24, 80, '#fff6f0', '#ffc9c6', 4);
		cloud(g, v.w * 0.9, v.sky + (v.hz - v.sky) * 0.1, 60, '#fff6f0', '#ffc9c6', 6);
		g = s.next(0.06);
		behind(g, v, {
			...look,
			count: 6,
			high: 0.4,
			seed: 23,
			tones: ['#e59ab2', '#eda9b8', '#f7bec2', '#fdd3cd'],
			mist: 0.9,
			steep: 1
		});
		peaks(g, v, {
			...look,
			tones: ['#8c3f6f', '#b05381', '#d97796', '#f5a3a8'],
			snow: ['#eab4bf', '#fff4ec'],
			line: 0.16,
			mist: 0.6,
			steep: 0.95
		});
		mist(g, v.hz + 4, 26, '#ffe2d6', 0.65);
		g = s.next(0.22);
		const w1 = waves(31, [
			[13, 140],
			[5, 48]
		]);
		const low = plus(between(v, 0.03), (x) => w1(x) - 3);
		hill(g, { y: low, colors: ['#d77c9a', '#b85d88'], foot: v.h, edge: '#ffc0bd', deep: 60 });
		wood(g, {
			y: plus(low, () => 3),
			gap: 8,
			low: 10,
			high: 20,
			tones: ['#7f3a66', '#9b4a74', '#c66e88'],
			seed: 6,
			deep: 8
		});
		const mid = plus(
			between(v, 0.34),
			waves(36, [
				[9, 170],
				[4, 60]
			])
		);
		g = s.next(0.45);
		hill(g, {
			y: mid,
			colors: ['#f4bfa4', '#e59c98', '#c8729a'],
			foot: v.h,
			edge: '#fff0da',
			deep: 90,
			seed: 3
		});
		heather(g, v, (x, t) => lerp(mid(x) + 4, between(v, 0.84)(x), t), 90);
		// A sandy track goes up into the hills.
		const gold = ['#b5573f', '#dd7a44', '#f5a455', '#ffcf78'];
		[
			[0.05, 96, 1],
			[0.13, 78, 2],
			[0.94, 112, 3],
			[1.02, 90, 4],
			[0.84, 70, 5]
		].forEach(([u, h, n]) =>
			birch(g, v.w * u, mid(v.w * u) + 22 + (n % 2) * 9, h * Math.min(1.15, v.k / 1.5), gold, n)
		);
		g = s.next(1);
		hill(g, {
			y: between(v, 0.84),
			colors: ['#eab088', '#cf8086', '#a2527a'],
			foot: v.h,
			edge: '#ffe6c6',
			deep: 40,
			seed: 8
		});
		grass(g, {
			y: between(v, 0.92),
			low: 3,
			high: 10,
			colors: ['#f6cf9c', '#c46f80', '#ffe3b8'],
			count: v.w,
			seed: 3,
			wide: 0.9
		});
		grass(g, {
			y: between(v, 1),
			low: 4,
			high: 12,
			colors: ['#e8b68c', '#a75578', '#ffdcae'],
			count: v.w * 0.8,
			seed: 4,
			wide: 1.1
		});
		road(g, { ...v, tones: ['#c79478', '#f0cba6', '#fff0d6'], kind: 'sand' });
		s.road = s.list.length;
		g = s.next(1);
		front(g, v, {
			ground: ['#a14a78', '#6d2a5c', '#4c1c46'],
			blades: ['#bf6284', '#7f3668', '#eaa088', '#5d2451'],
			high: 16
		});
		heather(g, v, (x, t) => v.y(x) + 11 * v.k + 12 + t * 46, 46, 1.9);
		return s;
	},

	/* ---- a day off: the garden in the evening ---- */
	rest(v) {
		const s = sheets(v, 1);
		const { k } = v;
		let g = s.next(0);
		sky(g, v.w, v.base - 20 * k, ['#4c3fb0', '#7e68d0', '#bb97e2', '#f4bfd0']);
		const { ctx } = g;
		const roll = dice(8);
		range(Math.round(v.w / 7), () => {
			const r = 0.5 + roll() * 1.1;
			ctx.fillStyle = glass('#fff8e0', 0.35 + roll() * 0.6);
			dot(ctx, roll() * v.w, roll() ** 1.5 * (v.base - 120 * k), r);
		});
		const [mx, my, mr] = [
			v.w * 0.64,
			v.sky + 30 * Math.min(1.3, k),
			21 * Math.min(1.4, Math.max(1, k))
		];
		glow(g, mx, my, mr * 6, [
			[0, glass('#fff3cf', 0.5)],
			[0.3, glass('#fff3cf', 0.16)],
			[1, glass('#fff3cf', 0)]
		]);
		ctx.fillStyle = '#fff6d9';
		ctx.beginPath();
		ctx.arc(mx, my, mr, -1.9, 1.75);
		ctx.quadraticCurveTo(
			mx + mr * 0.62,
			my + mr * 0.1,
			mx + Math.cos(-1.9) * mr,
			my + Math.sin(-1.9) * mr
		);
		ctx.fill();
		streaks(g, v.w, v.sky + 20, v.base - 110 * k, '#f9cbe0', 3, 7);
		g = s.next(0.2);
		const far = v.base - 62 * k;
		const w0 = waves(5, [
			[14 * k, 190],
			[6, 60]
		]);
		hill(g, {
			y: (x) => far - 24 * k + w0(x),
			colors: ['#a284d6', '#8468c4'],
			foot: v.base,
			edge: '#e5b8dc',
			deep: 60
		});
		wood(g, {
			y: () => far - 2 * k,
			gap: 21 * k,
			low: 42 * k,
			high: 66 * k,
			tones: ['#3f2f86', '#5340a0', '#6f58b8', '#a77fca'],
			kind: oak,
			seed: 7,
			deep: 6
		});
		const lit = {
			wall: '#c9a8dc',
			side: '#7a5cae',
			roof: '#5a3f94',
			dark: '#402c78',
			pane: '#ffe08a'
		};
		house(g, v.w * 0.78, far + 6 * k, 62 * k, lit);
		glow(g, v.w * 0.78 + 30 * k, far - 14 * k, 44 * k, [
			[0, glass('#ffe08a', 0.4)],
			[1, glass('#ffe08a', 0)]
		]);
		// The hedge, and the lawn in front of it.
		hedge(
			g,
			range(9, (i) => [(i / 8) * (v.w + 20) - 10, far + 13 * k]),
			12 * k,
			['#3a2c80', '#4b3a96', '#7460bb'],
			5
		);
		g = s.next(1);
		/** The edge of the grass under the trees. */
		const lawn = (x) => far + 12 * k + Math.sin(x * 0.01) * 2;
		hill(g, {
			y: lawn,
			colors: ['#7f6ac6', '#5d49a8', '#3d2e80'],
			foot: v.h,
			edge: '#b99bdd',
			deep: 90,
			seed: 3
		});
		for (const t of [0.15, 0.4, 0.7, 1, 1.3])
			grass(g, {
				y: (x) => lawn(x) + t * 48 * k,
				low: 3 * k * (0.5 + t),
				high: 7 * k * (0.5 + t),
				colors: ['#8d78d2', '#4f3c98', '#a78fe0', '#3d2e80'],
				count: v.w * 0.6,
				seed: 20 + t * 10,
				wide: 0.9 * k * (0.5 + t)
			});
		// Two old trees carry the hammock.
		const bark = ['#2c1f5e', '#4a3786'];
		const leaves = ['#2d2270', '#40318c', '#5d49ab', '#8f74cc'];
		const reach = 166 * k;
		for (const side of [-1, 1]) {
			const x = v.cx + side * (reach + 9 * k);
			const y = v.base - 2 * k;
			shadow(g, x, y + 2 * k, 46 * k);
			const c = g.ctx;
			c.fillStyle = bark[0];
			c.beginPath();
			c.moveTo(x - 24 * k, y + 5 * k);
			c.quadraticCurveTo(x - 9 * k, y - 20 * k, x - 9 * k, y - 110 * k);
			c.quadraticCurveTo(x - 10 * k, y - 190 * k, x - 32 * k, y - 250 * k);
			c.lineTo(x + 32 * k, y - 250 * k);
			c.quadraticCurveTo(x + 9 * k, y - 190 * k, x + 9 * k, y - 110 * k);
			c.quadraticCurveTo(x + 9 * k, y - 18 * k, x + 24 * k, y + 5 * k);
			c.closePath();
			c.fill();
			c.save();
			c.clip();
			c.fillStyle = bark[1];
			for (let i = 0; i < 26; i++)
				dot(c, x + (4 + (i % 4) * 2.4) * k, y - i * 10 * k, (1.3 + (i % 3)) * k, 8 * k, 0.05);
			c.restore();
			// Ropes go around the stem.
			c.strokeStyle = '#f6e6ef';
			c.lineWidth = 2 * k;
			c.beginPath();
			for (const d of [0, 2.6]) {
				c.moveTo(x - 9.5 * k, y - (176 + d) * k);
				c.quadraticCurveTo(x, y - (172 + d) * k, x + 9.5 * k, y - (176 + d) * k);
			}
			c.stroke();
			grass(g, {
				a: x - 32 * k,
				b: x + 32 * k,
				y: () => y + 6 * k,
				low: 6 * k,
				high: 15 * k,
				colors: ['#8d78d2', '#3d2e80', '#6a55b4'],
				count: 50,
				seed: 4,
				wide: 1.3 * k
			});
		}
		/** The top of a big tree, in the colors of the night. */
		const crown = (x, y, r, seed) => bush(g, x, y, r, leaves, seed);
		for (const side of [-1, 1]) {
			const x = v.cx + side * (reach + 16 * k);
			crown(x + side * 30 * k, v.base - 232 * k, 74 * k, 3 + side);
			crown(x - side * 30 * k, v.base - 246 * k, 62 * k, 7 + side);
			crown(x + side * 8 * k, v.base - 282 * k, 78 * k, 11 + side);
		}
		s.road = s.list.length;
		// A string of lamps between the trees.
		g = s.next(1);
		const [x0, x1, y0, sag] = [
			v.cx - reach + 8 * k,
			v.cx + reach - 8 * k,
			v.base - 214 * k,
			30 * k
		];
		/** The rope with lamps: it hangs between the trees. */
		const line = (u) => [lerp(x0, x1, u), y0 + sag * 4 * u * (1 - u)];
		g.ctx.strokeStyle = '#2c1f5e';
		g.ctx.lineWidth = 1.2 * k;
		g.ctx.beginPath();
		range(25, (i) => (i ? g.ctx.lineTo(...line(i / 24)) : g.ctx.moveTo(...line(0))));
		g.ctx.stroke();
		range(9, (i) => {
			const [x, y] = line((i + 0.5) / 9);
			glow(g, x, y + 7 * k, 26 * k, [
				[0, glass('#ffdf8a', 0.75)],
				[0.35, glass('#ffc96a', 0.24)],
				[1, glass('#ffc96a', 0)]
			]);
			g.ctx.fillStyle = '#2c1f5e';
			g.ctx.fillRect(x - 1.7 * k, y, 3.4 * k, 4 * k);
			g.ctx.fillStyle = '#fff3c4';
			dot(g.ctx, x, y + 7.5 * k, 3.6 * k, 4.4 * k);
		});
		// A glass of lemonade on a tray, and shoes in the grass.
		const c = g.ctx;
		const gx = v.cx + 26 * k;
		shadow(g, gx, v.base + 1 * k, 15 * k);
		c.fillStyle = '#b5714e';
		dot(c, gx, v.base - 1.4 * k, 15 * k, 3.4 * k);
		c.fillStyle = '#e09a6b';
		dot(c, gx, v.base - 2.6 * k, 15 * k, 3.2 * k);
		c.fillStyle = glass('#ffffff', 0.5);
		c.fillRect(gx - 5 * k, v.base - 21 * k, 10 * k, 18 * k);
		c.fillStyle = '#ffc94d';
		c.fillRect(gx - 4.2 * k, v.base - 16 * k, 8.4 * k, 12.6 * k);
		c.fillStyle = '#ffe08f';
		c.fillRect(gx + 1.4 * k, v.base - 16 * k, 2.8 * k, 12.6 * k);
		c.strokeStyle = '#ff5f4a';
		c.lineWidth = 1.6 * k;
		c.beginPath();
		c.moveTo(gx - 1 * k, v.base - 6 * k);
		c.lineTo(gx + 5 * k, v.base - 29 * k);
		c.stroke();
		c.fillStyle = '#ffdf5a';
		dot(c, gx - 5 * k, v.base - 21 * k, 4 * k);
		c.fillStyle = '#fff3c0';
		dot(c, gx - 5 * k, v.base - 21 * k, 2.9 * k);
		front(
			g,
			{ ...v, y: () => v.base + 20 * k, k: k * 1.3 },
			{
				ground: ['#4a3890', '#33256f', '#241a58'],
				blades: ['#6a55b4', '#3d2e80', '#8d78d2', '#2d2168'],
				high: 18
			}
		);
		flowers(g, beds({ ...v, y: () => v.base + 22 * k, k: k * 1.5 }, 26, 4, 10, 22, 0), {
			petals: ['#ffffff', '#f3c6ff', '#ffe08a'],
			stem: '#5d49a8',
			size: 2.8,
			heart: '#ffc94d'
		});
		return {
			...s,
			extra: { figure: 'bike', x: v.cx + 62 * k, y: far + 34 * k, k: k * 0.5, at: s.road - 1 }
		};
	},

	/* ---- the day of the goal: the start ---- */
	goal(v) {
		const s = sheets(v, 1);
		const { k } = v;
		let g = s.next(0);
		sky(g, v.w, v.hz + 20, ['#58b0ea', '#96d3f5', '#d3eefb', '#f8fbf4']);
		cloud(g, v.w * 0.2, v.sky + 40, 92, '#ffffff', '#c5e3f2', 5);
		cloud(g, v.w * 0.8, v.sky + 62, 74, '#ffffff', '#c5e3f2', 9);
		g = s.next(0.3);
		const foot = v.base - 40 * k;
		const roll = dice(6);
		const colors = [
			['#f3c178', '#d99a53'],
			['#e98272', '#c55f54'],
			['#fbe6c2', '#dcc096'],
			['#8fc0b4', '#6a9c92'],
			['#f6a987', '#d5835f'],
			['#a9c4e4', '#7f9cc4'],
			['#f5d77a', '#d6b04c'],
			['#dd8f9c', '#b86a7a']
		];
		let x = -14;
		for (let i = 0; x < v.w; i++) {
			const wide = (56 + roll() * 20) * k * 0.62;
			gable(
				g,
				x,
				foot,
				wide,
				Math.min((112 + roll() * 44) * k, foot - v.sky + 30),
				colors[(i * 3 + 1) % 8],
				i
			);
			x += wide;
		}
		g = s.next(0.8);
		crowd(g, { y: v.base - 20 * k, a: -10, b: v.w + 10, size: 0.66 * k, seed: 3 });
		crowd(g, { y: v.base - 6 * k, a: -24, b: v.w + 24, size: 0.7 * k, seed: 8 });
		startArch(g, v);
		g = s.next(1);
		const c = g.ctx;
		// The fence with cloths on it, and the street.
		const top = v.base - 64 * k;
		const fence = v.base - 15 * k;
		c.fillStyle = '#8b98a4';
		c.fillRect(-4, top, v.w + 8, 2.4 * k);
		c.fillRect(-4, fence - 6 * k, v.w + 8, 2 * k);
		for (let bx = -20; bx < v.w; bx += 7.4 * k) c.fillRect(bx, top, 1.1 * k, fence - top - 4 * k);
		const cloths = ['#e5402f', '#12616b', '#ffffff', '#f6b53c'];
		for (let i = 0, bx = (v.cx % (96 * k)) - 96 * k; bx < v.w; i++, bx += 96 * k) {
			c.fillStyle = cloths[i % 4];
			c.fillRect(bx + 4 * k, top + 5 * k, 88 * k, fence - top - 16 * k);
			c.fillStyle = glass(i % 4 === 2 ? '#12344f' : '#ffffff', 0.9);
			for (let n = 0; n < 3; n++)
				poly(
					g,
					[
						[bx + (26 + n * 13) * k, top + 9 * k],
						[bx + (37 + n * 13) * k, top + (fence - top - 16 * k) / 2 + 5 * k],
						[bx + (26 + n * 13) * k, fence - 15 * k],
						[bx + (33 + n * 13) * k, fence - 15 * k],
						[bx + (44 + n * 13) * k, top + (fence - top - 16 * k) / 2 + 5 * k],
						[bx + (33 + n * 13) * k, top + 9 * k]
					],
					glass(i % 4 === 2 ? '#e5402f' : '#ffffff', 0.85)
				);
			c.fillStyle = '#5f6d79';
			c.fillRect(bx, top - 2 * k, 2.4 * k, fence - top + 4 * k);
		}
		c.fillStyle = fade(g, fence - 4 * k, v.h, ['#a7b0b8', '#8f99a3', '#6e7985', '#56616d']);
		c.fillRect(-4, fence - 3 * k, v.w + 8, v.h);
		c.fillStyle = '#c8ced3';
		c.fillRect(-4, fence - 3 * k, v.w + 8, 3.4 * k);
		for (let i = 0; i < v.w * 2; i++) {
			const t = roll();
			c.fillStyle = glass(roll() > 0.5 ? '#3f4954' : '#ffffff', 0.14);
			dot(c, roll() * v.w, lerp(fence + 2, v.h, t), 0.7 + t * 1.4, 0.4 + t * 0.6);
		}
		// The start line lies across the street in front of the wheel.
		const lx = v.cx + 62 * k;
		poly(
			g,
			[
				[lx - 1 * k, fence + 1 * k],
				[lx + 12 * k, fence + 1 * k],
				[lx - 30 * k, v.h],
				[lx - 70 * k, v.h]
			],
			'#ffffff'
		);
		range(5, () => {
			const [px, py] = [roll() * v.w, lerp(fence + 20 * k, v.h, roll())];
			range(3, (i) => {
				c.fillStyle = ['#e5402f', '#f6b53c', '#1d8388', '#ffffff'][Math.floor(roll() * 4)];
				c.fillRect(px + i * 13, py + roll() * 9, 3.4, 2);
			});
		});
		s.road = s.list.length;
		return s;
	},

	/* ---- the first day: your bike at the front door ---- */
	new(v) {
		const s = sheets(v, 1);
		const g = s.next(1);
		wallWithDoor(g, v);
		s.road = s.list.length;
		return s;
	},
	...waterPlaces
};

/* ---- what only some places have ---- */
/** Rows of lavender that come together at the horizon. */
function lavender(g, v, y, mid) {
	const { ctx } = g;
	const deep = v.base - 13 * v.k - y(mid);
	const roll = dice(5);
	const rows = Math.round(v.w / 15);
	/** A place in the field: `u` across it, and `t` from the far edge to the near one. */
	const at = (u, t) => {
		const x = mid + (u - mid) * (0.34 + t * 2.1);
		return [x, lerp(y(x) + 2, v.y(x) - 11 * v.k, t ** 1.15)];
	};
	inside(
		g,
		(() => {
			const p = new Path2D();
			p.moveTo(-4, v.h);
			for (let x = -4; x < v.w + 4; x += 4) p.lineTo(x, y(x) + 2);
			p.lineTo(v.w + 4, v.h);
			return p;
		})(),
		() => {
			for (let t = 0; t <= 1; t += 2.6 / deep / (0.5 + t))
				for (let r = -rows; r < rows * 2; r++) {
					const [x, py] = at((r / rows) * v.w, t);
					if (x < -12 || x > v.w + 12) continue;
					const size = 1.4 + t * 6.4;
					ctx.fillStyle = mix('#3f2a78', '#4d3390', roll());
					dot(ctx, x + size * 0.3, py + size * 0.5, size * 1.15, size * 0.6);
					ctx.fillStyle = mix('#7a55c4', '#9a78e0', roll());
					dot(ctx, x, py, size, size * 0.62);
					ctx.fillStyle = mix('#c79cf0', '#f3b3cf', roll());
					dot(ctx, x - size * 0.3, py - size * 0.3, size * 0.5, size * 0.28);
				}
		}
	);
}
/** Heather: low purple cushions, larger close by. `at(x, t)` is the height for t from far to near. */
function heather(g, v, at, count, size = 1) {
	const { ctx } = g;
	const roll = dice(44);
	range(Math.round(count * Math.max(1, v.w / 430)), () => [
		roll() * v.w * 1.06 - v.w * 0.03,
		roll()
	])
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, t]) => {
			const y = at(x, t);
			const r = (5 + t * 13) * size * (0.7 + roll() * 0.6);
			ctx.fillStyle = glass('#4c1438', 0.22);
			dot(ctx, x - r * 0.3 * g.sun, y, r * 1.3, r * 0.22);
			// A round cushion, then small twigs of flowers, lighter on top and on the side of the sun.
			ctx.fillStyle = '#7f2d69';
			ctx.beginPath();
			ctx.ellipse(x, y, r, r * 0.66, 0, Math.PI, 0);
			ctx.ellipse(x, y, r, r * 0.14, 0, 0, Math.PI);
			ctx.fill();
			const many = Math.round(16 + r * 1.5);
			for (let i = 0; i < many; i++) {
				const a = Math.PI * (0.03 + 0.94 * roll());
				const far = Math.sqrt(roll());
				const [ux, uy] = [Math.cos(a) * far, Math.sin(a) * far];
				const light = uy * 0.75 + ux * 0.35 * g.sun + (roll() - 0.5) * 0.35;
				ctx.fillStyle =
					light > 0.72
						? '#ffb3cd'
						: light > 0.45
							? '#ec7fb0'
							: light > 0.18
								? '#c8539a'
								: '#9c3a80';
				const s = Math.max(0.9, r * 0.13);
				dot(ctx, x + ux * r, y - uy * r * 0.72 - s * 0.4, s * 0.72, s * 1.25, ux * 0.6);
			}
		});
}

/** The parts of a landscape that the lands of the goals use too. */
export const GROUND = { behind, peaks, between, plus, front, beds };
