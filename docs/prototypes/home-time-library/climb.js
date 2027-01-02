// SPDX-License-Identifier: Apache-2.0
// The climbs of the Time machine: one big mountain with its road, hairpin after hairpin to the top.
import {
	cloud,
	dice,
	ease,
	fade,
	flowers,
	glass,
	grass,
	hill,
	lerp,
	mist,
	mountain,
	oak,
	pine,
	poly,
	poplar,
	range,
	sky,
	streaks,
	sun,
	village,
	waves,
	wood
} from './scenery.js';
import { sheets } from './sheets.js';

/** How round the mountain is: more than 1 gives a broad top with room for two riders. */
const STEEP = 1.42;
/** The look of each mountain. `turns` is how many hairpins you see, `wide` how broad it is. */
const LOOKS = {
	ventoux: {
		sky: ['#8fb7ef', '#c3cdf5', '#f6d9e2', '#ffeeda'],
		fog: '#f3dcea',
		far: ['#a9a6d8', '#bcb4e0', '#d2c5e8', '#e6d5ec'],
		tones: ['#a58f9c', '#c4b0ae', '#e6d6c6', '#fff6e6'],
		wood: [['#2e5a58', '#3e7763', '#67a070', '#9cc47e'], 0.46],
		road: ['#6d6a80', '#98959f', '#fff8ea'],
		near: ['#9a7bc9', '#6f52a6', '#4b3580'],
		blades: ['#a688d8', '#5c4494', '#c9aef0'],
		flower: ['#b394ee', '#9a78e0', '#cdb6fa'],
		ink: '#241b52',
		floor: '#35246a',
		turns: 6,
		wide: 1.16,
		top: 'mast'
	},
	alpe: {
		sky: ['#58a4ee', '#84c0f3', '#bfe1f9', '#eef8fb'],
		fog: '#cfe7f3',
		far: ['#6f93c2', '#86a9d2', '#a8c6e4', '#cbe0f1'],
		snow: ['#c4d9ee', '#ffffff'],
		tones: ['#24604f', '#35805a', '#63ab5c', '#a0d26b'],
		wood: [['#17493f', '#236350', '#3c8a58', '#6fb562'], 0.3],
		road: ['#5b6a78', '#8d9aa3', '#fffbea'],
		near: ['#57ab57', '#2b7a4b', '#155240'],
		blades: ['#7cc963', '#2b7a4b', '#b4e47a'],
		flower: ['#ffffff', '#ffe768', '#ff8f6a'],
		ink: '#06264d',
		floor: '#0f4438',
		turns: 8,
		wide: 1,
		top: 'village'
	},
	galibier: {
		sky: ['#8c90ea', '#a79be8', '#d8b2e2', '#ffdcd2'],
		fog: '#dcbfe6',
		far: ['#7d76c4', '#9488d2', '#b6a0de', '#d8bde8'],
		snow: ['#b9a9e6', '#fff6fb'],
		tones: ['#41357f', '#5d4c9f', '#8f74bf', '#cfa0cc'],
		wood: [['#2b2361', '#3c3179', '#5d4b9c', '#8a6fb8'], 0.66],
		road: ['#5a5180', '#9187ae', '#fff2ea'],
		near: ['#7d62b4', '#523d8d', '#33246a'],
		blades: ['#9a7ecb', '#48357f', '#c9a4de'],
		flower: ['#ffffff', '#ffd0e0', '#ffe08a'],
		line: 0.42,
		ink: '#1c164c',
		floor: '#241a55',
		turns: 6,
		wide: 1.04,
		top: 'flag'
	},
	huy: {
		sky: ['#f79a5c', '#ffbb74', '#ffdb9c', '#fff0cf'],
		fog: '#ffd9a4',
		far: ['#e2a07a', '#ebb288', '#f5c89b', '#fddcb0'],
		tones: ['#9a5a34', '#c57f3c', '#e6a94c', '#fbd070'],
		wood: [['#7f4a2c', '#a8663a', '#d49445', '#f5c45c'], 0.16],
		road: ['#6b5a66', '#a08a8c', '#fff6e2'],
		near: ['#d9913f', '#a75f34', '#6d3630'],
		blades: ['#f0b55a', '#96502f', '#ffd585'],
		flower: ['#e23b30', '#ff6a4a', '#fff1d8'],
		ink: '#43180f',
		floor: '#54262a',
		turns: 4,
		wide: 1.5,
		low: 0.7,
		top: 'church'
	}
};
/** Everything about the road up: where it is at a share of the way, and how wide. */
const roadUp = ({ x, top, base, half, turns, seed }) => {
	const roll = dice(seed);
	const high = base - top;
	const points = range(turns + 1, (i) => {
		const v = 0.97 * (1 - i / turns) ** 1.08;
		const reach = half * v ** (1 / STEEP);
		const side = i === turns ? 0 : (i % 2 ? 1 : -1) * (0.5 + roll() * 0.12);
		return { x: x + reach * side * (i ? 1 : 0.9), y: top + high * v + (i === turns ? 2 : 0), v };
	});
	const long = points
		.slice(1)
		.map((p, i) => Math.hypot(p.x - points[i].x, (p.y - points[i].y) * 2));
	const all = long.reduce((a, b) => a + b, 0);
	return {
		points,
		wide: (v) => lerp(4.4, 15, v) * Math.min(1.4, high / 300),
		/** The place at a share of the way up, and which way you go there. */
		at(share) {
			let rest = share * all;
			for (let i = 0; i < long.length; i++) {
				if (rest <= long[i] || i === long.length - 1) {
					const t = Math.min(1, rest / long[i]);
					const [a, b] = [points[i], points[i + 1]];
					return {
						x: lerp(a.x, b.x, t),
						y: lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * 3,
						v: lerp(a.v, b.v, t),
						way: Math.sign(b.x - a.x) || 1
					};
				}
				rest -= long[i];
			}
		}
	};
};
const pave = (g, road, [dark, mid, light]) => {
	const { ctx } = g;
	ctx.lineJoin = ctx.lineCap = 'round';
	const pass = (color, size, down = 0) => {
		ctx.strokeStyle = color;
		for (let i = 1; i < road.points.length; i++) {
			const [a, b] = [road.points[i - 1], road.points[i]];
			// Every part is narrower at its far end.
			for (let s = 0; s < 8; s++) {
				const [t0, t1] = [s / 8, (s + 1) / 8];
				const v = lerp(a.v, b.v, (t0 + t1) / 2);
				ctx.lineWidth = size(road.wide(v));
				ctx.beginPath();
				const y = (t) => lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * 3 + down * road.wide(v);
				ctx.moveTo(lerp(a.x, b.x, t0), y(t0));
				ctx.lineTo(lerp(a.x, b.x, t1), y(t1));
				ctx.stroke();
			}
		}
	};
	pass(glass('#1b1030', 0.22), (w) => w + 3, 0.62);
	pass(mid, (w) => w + 1, 0.3);
	pass(light, (w) => w + 2);
	pass(dark, (w) => w * 0.82);
	pass(mid, (w) => w * 0.5, -0.1);
	ctx.setLineDash([5, 7]);
	pass(glass('#ffffff', 0.85), (w) => Math.max(0.5, w * 0.07));
	ctx.setLineDash([]);
};
const onTop = (g, kind, x, y, s, look) => {
	const { ctx } = g;
	const white = {
		wall: '#ffffff',
		side: '#c9c3d6',
		roof: '#d8604a',
		dark: '#9c3f3a',
		pane: '#ffe08a'
	};
	if (kind === 'mast') {
		ctx.fillStyle = '#d5cbd8';
		ctx.fillRect(x - 15 * s, y - 15 * s, 30 * s, 17 * s);
		ctx.fillStyle = '#fffaf2';
		ctx.fillRect(x - 4 * s, y - 15 * s, 19 * s, 17 * s);
		ctx.fillStyle = '#8aa0bd';
		range(3, (i) => ctx.fillRect(x + (-1 + i * 5) * s, y - 10 * s, 3 * s, 4 * s));
		poly(
			g,
			[
				[x - 4.6 * s, y - 15 * s],
				[x + 4.6 * s, y - 15 * s],
				[x + 2.6 * s, y - 42 * s],
				[x - 2.6 * s, y - 42 * s]
			],
			'#fffaf2'
		);
		poly(
			g,
			[
				[x - 4.6 * s, y - 15 * s],
				[x, y - 15 * s],
				[x, y - 42 * s],
				[x - 2.6 * s, y - 42 * s]
			],
			'#cfc6d6'
		);
		range(5, (i) => {
			ctx.fillStyle = i % 2 ? '#ffffff' : '#e5503c';
			ctx.fillRect(x - 1.3 * s, y - (72 - i * 6) * s, 2.6 * s, 6 * s);
		});
		return;
	}
	if (kind === 'village') village(g, x, y + 3 * s, 32 * s, white, 5);
	if (kind === 'church')
		village(g, x, y + 3 * s, 46 * s, { ...white, roof: '#7a5a66', dark: '#4f3a48' }, 7);
	ctx.fillStyle = look.ink;
	const px = x + (kind === 'flag' ? 0 : 30 * s);
	ctx.fillRect(px - 1, y - 40 * s, 2.2, 46 * s);
	ctx.fillStyle = '#ff6a3c';
	ctx.beginPath();
	ctx.moveTo(px + 1, y - 40 * s);
	ctx.bezierCurveTo(px + 10 * s, y - 45 * s, px + 16 * s, y - 34 * s, px + 27 * s, y - 39 * s);
	ctx.lineTo(px + 26 * s, y - 23 * s);
	ctx.bezierCurveTo(px + 16 * s, y - 18 * s, px + 10 * s, y - 29 * s, px + 1, y - 24 * s);
	ctx.fill();
};
/** Paints a climb. Gives back the place on the road for a share of the way up. */
export const paintClimb = (v, name) => {
	const look = LOOKS[name];
	const s = sheets(v, 1);
	const g = s.next(0);
	const { ctx } = g;
	const { w, h } = v;
	const size = Math.min(1.5, Math.max(0.3, Math.min(w / 390, h / 560)));
	const base = h - 46 * size;
	const hz = base - 74 * size;
	sky(g, w, hz + 30, look.sky);
	sun(g, w * 0.86, v.sky + 40 * size, 19 * size, '#fffdf0', '#fff3c4');
	cloud(g, w * 0.14, v.sky + 66 * size, 74 * size, '#ffffff', look.far[3], 4);
	cloud(g, w * 0.96, v.sky + 128 * size, 64 * size, '#ffffff', look.far[3], 8);
	streaks(g, w, v.sky + 20, hz - 80, '#ffffff', 5, 5);
	const roll = dice(name.length * 9);
	range(7, (i) => {
		const high = (90 + roll() * 90) * size * (look.low ? 0.6 : 1);
		mountain(g, {
			x: ((i + 0.5) / 7 + (roll() - 0.5) * 0.08) * w,
			top: hz - high,
			base: hz + 30,
			left: high * 1.25,
			right: high * 1.3,
			seed: 3 + i * 5,
			tones: look.far,
			snow: look.snow,
			line: 0.42,
			fog: look.fog,
			mist: 0.9
		});
	});
	mist(g, hz + 6, 30 * size, look.fog, 0.7);
	// The mountain itself.
	const top = v.sky + (look.low ? (base - v.sky) * (1 - look.low) : 136 * size);
	const high = base - top;
	const half = Math.min(w * 0.78, high * 1.06) * look.wide;
	const x = w * 0.54;
	mountain(g, {
		x,
		top,
		base: base + 30 * size,
		left: half,
		right: half,
		seed: 5,
		tones: look.tones,
		snow: look.line ? look.snow : undefined,
		line: look.line,
		fog: look.fog,
		mist: 0.24,
		steep: STEEP,
		rough: 0.5
	});
	const way = roadUp({
		x,
		top,
		base: base + 6 * size,
		half: half * 0.94,
		turns: look.turns,
		seed: name.length
	});
	const near = (px, py) => {
		let best = 999;
		for (let i = 1; i < way.points.length; i++) {
			const [a, b] = [way.points[i - 1], way.points[i]];
			const [dx, dy] = [b.x - a.x, b.y - a.y];
			const t = Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy)));
			best = Math.min(best, Math.hypot(px - a.x - dx * t, py - a.y - dy * t));
		}
		return best;
	};
	pave(g, way, look.road);
	// Woods, thicker to the foot; nothing stands on the road.
	const [tones, from] = look.wood;
	const list = range(230, () => {
		const t = lerp(from, 1, roll() ** 0.75);
		const u = (roll() * 2 - 1) * 0.97;
		return [
			x + u * half * t ** (1 / STEEP),
			top + high * t,
			lerp(8, 23, t) * size * (0.75 + roll() * 0.5)
		];
	})
		.filter(([px, py, tall]) => {
			// A tree may reach over the road behind it only a little.
			const here = (py - top) / high;
			return (
				near(px, py) > way.wide(here) * 0.8 + 2 && near(px, py - tall * 0.8) > way.wide(here) * 0.6
			);
		})
		.sort((a, b) => a[1] - b[1]);
	list.forEach(([px, py, tall], i) =>
		name === 'huy'
			? oak(g, px, py, tall * 1.1, tones, undefined, i)
			: pine(g, px, py, tall, tones, i)
	);
	// What stands on the top, a little to the right of where you arrive.
	const aside = { mast: 58, village: 66, church: 72, flag: 50 }[look.top] * size;
	const broad = { village: 50, church: 66 }[look.top] ?? 0;
	onTop(
		g,
		look.top,
		x + aside,
		top + high * ((aside + broad * size) / half) ** STEEP + 2 * size,
		size,
		look
	);
	// The land in front.
	const w1 = waves(12, [
		[10 * size, 190],
		[4, 60]
	]);
	const y1 = (px) =>
		base - 12 * size + w1(px) + 14 * size * ease(0.2, 1, Math.abs(px / w - 0.5) * 2) * -1;
	hill(g, {
		y: y1,
		colors: look.near,
		foot: h + 4,
		edge: look.blades[2],
		deep: 50 * size,
		seed: 4
	});
	wood(g, {
		y: (px) => y1(px) + 6 * size,
		a: -6,
		b: w * 0.3,
		gap: 19 * size,
		low: 26 * size,
		high: 54 * size,
		tones,
		seed: 3,
		deep: 14 * size,
		kind: name === 'huy' ? oak : pine
	});
	wood(g, {
		y: (px) => y1(px) + 6 * size,
		a: w * 0.74,
		b: w + 8,
		gap: 19 * size,
		low: 26 * size,
		high: 54 * size,
		tones,
		seed: 9,
		deep: 14 * size,
		kind: name === 'huy' ? oak : pine
	});
	if (name === 'ventoux')
		[0.35, 0.39, 0.66].forEach((u, i) =>
			poplar(g, w * u, y1(w * u) + 14 * size, (44 + i * 8) * size, tones, undefined, i, 0.085)
		);
	range(3, (i) =>
		grass(g, {
			y: (px) => y1(px) + (16 + i * 14) * size,
			low: 4 * size,
			high: (9 + i * 4) * size,
			colors: look.blades,
			count: w * 0.8,
			seed: i + 3,
			wide: (0.9 + i * 0.3) * size
		})
	);
	flowers(
		g,
		range(Math.round(w / 9), () => {
			const px = roll() * w;
			return [px, y1(px) + (20 + roll() * 36) * size, (8 + roll() * 12) * size];
		}).sort((a, b) => a[1] - b[1]),
		{
			petals: look.flower,
			stem: look.near[1],
			size: 2.5 * size,
			kind: name === 'ventoux' ? 'spike' : 'round'
		}
	);
	ctx.fillStyle = fade(g, h - 26 * size, h, [glass(look.floor, 0), look.floor]);
	ctx.fillRect(0, h - 26 * size, w, 30 * size);
	return { v, list: s.list, road: 1, ink: look.ink, floor: look.floor, way, size };
};
