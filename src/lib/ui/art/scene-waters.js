// SPDX-License-Identifier: Apache-2.0
// The places you swim and row in. Swimming is seen half above and half under the water; rowing lies on
// a water that mirrors its shores.
import { KIT } from './scene-kit.js';
import { SHEETS } from './scene-sheets.js';
import { P } from './places.js';
import { WATERS } from './waters.js';

const {
	birds,
	clamp,
	cloud,
	dice,
	dot,
	fade,
	fbm,
	glass,
	grass,
	hedge,
	hill,
	house,
	lerp,
	mix,
	mountain,
	oak,
	pine,
	poly,
	range,
	shadow,
	sky,
	streaks,
	sun,
	TAU,
	waves,
	wood
} = KIT;
const { art, reeds, sheets, tops, water } = SHEETS;

/* ---- under water ---- */
/** The web of light that the waves throw on the bottom or into the depth. */
const web = (g, x, y, w, h, color, { long = 46, flat = 0.5, share = 0.5, seed = 3 } = {}) => {
	const q = 1;
	const [W, H] = [Math.ceil(w * q), Math.ceil(h * q)];
	if (W < 2 || H < 2) return;
	const made = new ImageData(W, H);
	const [r, gr, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
	for (let j = 0; j < H; j++)
		for (let i = 0; i < W; i++) {
			const [u, t] = [i / q / long, j / q / (long * flat)];
			const a = fbm(u + 0.7 * fbm(u, t, seed, 2), t, seed + 4, 2);
			const line = 1 - Math.abs(2 * a - 1);
			const n = (j * W + i) * 4;
			made.data[n] = r;
			made.data[n + 1] = gr;
			made.data[n + 2] = b;
			made.data[n + 3] = 255 * share * clamp((line - 0.86) / 0.14) ** 1.5;
		}
	const c = new OffscreenCanvas(W, H);
	c.getContext('2d').putImageData(made, 0, 0);
	g.ctx.drawImage(c, x, y, w, h);
};
/** Rays of the sun that come down through the water. */
const rays = (g, v, top, foot, color, seed = 4, count = 9) => {
	const roll = dice(seed);
	range(count, () => {
		const x = (roll() * 1.3 - 0.1) * v.w;
		const wide = (8 + roll() * 26) * (v.w / 390) ** 0.5;
		const long = (foot - top) * (0.55 + roll() * 0.5);
		const lean = -long * 0.34;
		const made = g.ctx.createLinearGradient(0, top, 0, top + long);
		made.addColorStop(0, glass(color, 0.26));
		made.addColorStop(1, glass(color, 0));
		poly(
			g,
			[
				[x, top],
				[x + wide, top],
				[x + wide * 1.9 + lean, top + long],
				[x + lean, top + long]
			],
			made
		);
	});
};
/** One fish from the side; `s` is its length. */
const fish = (g, x, y, s, [back, belly, fin], flip = 1) => {
	const { ctx } = g;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s * flip, s);
	poly(
		g,
		[
			[-0.4, 0],
			[-0.66, -0.17],
			[-0.6, 0],
			[-0.66, 0.16]
		],
		fin
	);
	poly(
		g,
		[
			[-0.1, -0.14],
			[0.06, -0.26],
			[0.16, -0.13]
		],
		fin
	);
	ctx.fillStyle = belly;
	ctx.beginPath();
	ctx.moveTo(0.5, 0);
	ctx.quadraticCurveTo(0.2, -0.22, -0.1, -0.16);
	ctx.quadraticCurveTo(-0.34, -0.1, -0.44, 0);
	ctx.quadraticCurveTo(-0.3, 0.1, -0.1, 0.16);
	ctx.quadraticCurveTo(0.24, 0.2, 0.5, 0);
	ctx.fill();
	ctx.fillStyle = back;
	ctx.beginPath();
	ctx.moveTo(0.5, 0);
	ctx.quadraticCurveTo(0.2, -0.22, -0.1, -0.16);
	ctx.quadraticCurveTo(-0.34, -0.1, -0.44, 0);
	ctx.quadraticCurveTo(0, -0.06, 0.5, 0);
	ctx.fill();
	ctx.fillStyle = '#0c2430';
	dot(ctx, 0.33, -0.05, 0.028);
	ctx.fillStyle = glass('#ffffff', 0.7);
	dot(ctx, 0.338, -0.058, 0.01);
	ctx.restore();
};
/** A school of small fish that all go the same way. */
const school = (g, x, y, wide, high, s, colors, seed, count = 15) => {
	const roll = dice(seed);
	range(count, () => {
		const a = roll() * TAU;
		const r = Math.sqrt(roll());
		fish(
			g,
			x + Math.cos(a) * r * wide,
			y + Math.sin(a) * r * high,
			s * (0.8 + roll() * 0.5),
			colors,
			-1
		);
	});
};
/** Plants that sway on the bottom. */
const weeds = (g, list, colors, seed = 5) => {
	const roll = dice(seed);
	for (const [x, y, h] of list)
		range(5 + Math.floor(roll() * 4), (i) => {
			const px = x + (i - 3) * h * 0.06;
			const high = h * (0.5 + roll() * 0.6);
			const lean = (roll() - 0.3) * high * 0.34;
			const wide = h * 0.028 * (0.7 + roll() * 0.7);
			const { ctx } = g;
			ctx.fillStyle = colors[i % colors.length];
			ctx.beginPath();
			ctx.moveTo(px - wide, y);
			ctx.bezierCurveTo(
				px - wide * 2 + lean,
				y - high * 0.35,
				px + wide - lean * 0.6,
				y - high * 0.66,
				px + lean,
				y - high
			);
			ctx.bezierCurveTo(
				px + wide * 3 - lean * 0.6,
				y - high * 0.6,
				px + wide * 1.5 + lean,
				y - high * 0.35,
				px + wide,
				y
			);
			ctx.fill();
		});
};
/** Round stones on the bottom. */
const stones = (g, v, y, colors, seed) => {
	const roll = dice(seed);
	range(Math.round(v.w / 17), () => [roll() * v.w, roll()])
		.sort((a, b) => a[1] - b[1])
		.forEach(([x, t]) => {
			const r = (5 + t * 15) * (0.6 + roll() * 0.7);
			const py = y + t * 26;
			g.ctx.fillStyle = colors[0];
			dot(g.ctx, x, py, r, r * 0.56);
			g.ctx.fillStyle = colors[1];
			dot(g.ctx, x + r * 0.12, py - r * 0.13, r * 0.78, r * 0.36);
			g.ctx.fillStyle = colors[2];
			dot(g.ctx, x + r * 0.24, py - r * 0.25, r * 0.4, r * 0.15);
		});
};
/**
 * The line of the water in front of the glass: what you see through is the water, above it is the air.
 * It is painted over the swimmer, so the body under it takes the color of the water.
 */
const surface = (g, v, { veil, bright, seed = 2 }) => {
	const { ctx } = g;
	const w1 = waves(seed, [
		[5, 130],
		[2.4, 46]
	]);
	/** The surface of the water right before you, with its small waves. */
	const y = (x) => v.base + w1(x);
	const p = new Path2D();
	p.moveTo(-4, v.h + 4);
	for (let x = -4; x <= v.w + 4; x += 3) p.lineTo(x, y(x));
	p.lineTo(v.w + 4, v.h + 4);
	p.closePath();
	ctx.fillStyle = fade(g, v.base - 6, v.h, veil);
	ctx.fill(p);
	// The thick edge of the water: light, dark, light.
	for (const [from, to, color, a] of [
		[-2.2, 1, '#ffffff', 0.92],
		[1, 4.4, bright, 0.85],
		[4.4, 6, '#ffffff', 0.4]
	]) {
		ctx.globalAlpha = a;
		ctx.fillStyle = color;
		ctx.beginPath();
		for (let x = -4; x <= v.w + 4; x += 3) ctx.lineTo(x, y(x) + from + Math.sin(x * 0.07) * 0.5);
		for (let x = v.w + 4; x >= -4; x -= 3) ctx.lineTo(x, y(x) + to + Math.sin(x * 0.045 + 2) * 1.3);
		ctx.closePath();
		ctx.fill();
	}
	ctx.globalAlpha = 1;
};
/** The surface between the horizon and the glass. */
const sheet = (g, v, top, colors, seed = 5) =>
	water(g, v, { top, foot: v.base + 8, colors, mirror: 0.42, seed });
/* ---- shores ---- */
const LEAVES = ['#1f6650', '#2f8658', '#56ab5c', '#9ad26a'];
const cabin = {
	wall: '#c27a4c',
	side: '#7f4630',
	roof: '#5b3a34',
	dark: '#3f2724',
	pane: '#ffe08a'
};
/** A buoy on the water; its colors are its shade and its light side. */
const buoy = (g, x, y, s, [dark, light] = ['#d4441f', '#ff7a3c']) => {
	const { ctx } = g;
	ctx.fillStyle = glass('#0d3c52', 0.3);
	dot(ctx, x, y + s * 0.06, s * 0.9, s * 0.16);
	ctx.save();
	ctx.beginPath();
	ctx.rect(x - s * 2, y - s * 3, s * 4, s * 3 + 1);
	ctx.clip();
	ctx.fillStyle = dark;
	dot(ctx, x, y - s * 0.44, s * 0.72);
	ctx.fillStyle = light;
	dot(ctx, x + s * 0.12 * g.sun, y - s * 0.54, s * 0.56);
	ctx.fillStyle = glass('#ffffff', 0.9);
	ctx.fillRect(x - s * 0.7, y - s * 0.56, s * 1.4, s * 0.18);
	ctx.restore();
};
/** A weeping willow. */
const willow = (g, x, y, h, seed = 3) => {
	const { ctx } = g;
	const roll = dice(seed);
	ctx.strokeStyle = '#4f3a2c';
	ctx.lineCap = 'round';
	ctx.lineWidth = h * 0.07;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.quadraticCurveTo(x + h * 0.02, y - h * 0.4, x + h * 0.1, y - h * 0.7);
	ctx.stroke();
	['#2c7d55', '#48a05c', '#74c065', '#b3e07e'].forEach((color, n) => {
		ctx.strokeStyle = color;
		ctx.lineWidth = Math.max(1, h * 0.014);
		ctx.beginPath();
		for (let i = 0; i < 74 - n * 13; i++) {
			const u = roll() * 2 - 1;
			const px = x + h * 0.08 + u * h * 0.5;
			const top = y - h * (0.97 - 0.42 * u * u) + n * h * 0.01;
			const long = h * (0.34 + roll() * 0.42) * (1 - n * 0.1);
			ctx.moveTo(px, top);
			ctx.quadraticCurveTo(
				px + u * h * 0.1,
				top + long * 0.4,
				px + u * h * 0.13 + Math.sin(i) * h * 0.012,
				Math.min(y + 2, top + long)
			);
		}
		ctx.stroke();
		ctx.fillStyle = color;
		range(20 - n * 4, () => {
			const u = roll() * 2 - 1;
			dot(
				ctx,
				x + h * 0.08 + u * h * 0.42 + n * h * 0.02,
				y - h * (0.93 - 0.36 * u * u) - n * h * 0.012,
				h * 0.09,
				h * 0.055
			);
		});
	});
};
/** The mountains of the workout above a water. */
const shoreTops = (g, v, look) => {
	for (const [i, p] of tops(v).entries())
		mountain(g, {
			x: p.x,
			top: p.y,
			base: v.hz + 12,
			left: p.half * 1.1,
			right: p.half * 1.16,
			seed: 4 + i * 9,
			...look
		});
};
/** Low mountains far behind the water. */
const distant = (g, v, look, high, seed) => {
	const roll = dice(seed);
	const n = Math.round(5 * Math.max(1, v.w / 600));
	range(n, (i) => {
		const m = high * (0.6 + roll() * 0.6);
		mountain(g, {
			x: ((i + 0.5) / n + (roll() - 0.5) * 0.1) * v.w,
			top: v.hz - m,
			base: v.hz + 10,
			left: m * 1.7 + 24,
			right: m * 1.6 + 24,
			seed: seed + i * 3,
			...look
		});
	});
};
/** A few birds in the sky. */
const birdsAt = (g, v, x, color) =>
	birds(
		g,
		[
			[x, v.sky + 30],
			[x + 20, v.sky + 22],
			[x + 27, v.sky + 36]
		],
		color,
		0.9
	);

/* ---- swimming ---- */
/** The air and the shore of the pool on Home: trees, cabins in bright colors and a deck. */
const LIDO = {
	/** A fair day with two clouds. */
	air(g, v) {
		sky(g, v.w, v.hz + 10, ['#58b9ea', '#93d6f5', '#d2f0fb', '#f6fcf6']);
		sun(g, v.w * 0.82, v.sky + 34, 26, '#fffdf0', '#fff6c9');
		cloud(g, v.w * 0.24, v.sky + (v.hz - v.sky) * 0.34, 88, '#ffffff', '#c5e5f2', 5);
		cloud(g, v.w * 0.62, v.sky + (v.hz - v.sky) * 0.16, 56, '#ffffff', '#c5e5f2', 2);
	},
	/** Trees, a hedge, and cabins on a deck with parasols. */
	shore(g, v) {
		const deck = v.hz - 2;
		wood(g, {
			y: () => deck - 12,
			gap: 24,
			low: 52,
			high: 84,
			tones: LEAVES,
			kind: oak,
			seed: 9,
			deep: 5
		});
		hedge(
			g,
			[
				[-10, deck - 5],
				[v.w + 10, deck - 5]
			],
			11,
			['#1f6650', '#2f8658', '#6fbb5c'],
			4
		);
		// Cabins in bright colors, then the deck.
		const cabins = Math.ceil(v.w / 30);
		range(cabins, (i) => {
			const x = i * 30 + 2;
			if (x > v.w * 0.44 && x < v.w * 0.7) return;
			const color = ['#e5533f', '#1d8388', '#f6b53c', '#ffffff'][i % 4];
			g.ctx.fillStyle = color;
			g.ctx.fillRect(x, deck - 42, 26, 40);
			g.ctx.fillStyle = glass('#12344f', 0.16);
			g.ctx.fillRect(x, deck - 42, 8, 40);
			for (let n = 0; n < 4; n++) g.ctx.fillRect(x + 6.5 * n, deck - 42, 1, 40);
			g.ctx.fillStyle = mix(color, '#12344f', 0.34);
			g.ctx.fillRect(x + 7, deck - 31, 12, 29);
			poly(
				g,
				[
					[x - 3, deck - 41],
					[x + 13, deck - 56],
					[x + 29, deck - 41]
				],
				'#fff6e6'
			);
			poly(
				g,
				[
					[x - 3, deck - 41],
					[x + 13, deck - 56],
					[x + 13, deck - 41]
				],
				'#e6d6c0'
			);
		});
		g.ctx.fillStyle = fade(g, deck - 4, v.hz + 12, ['#f3e4cd', '#dcc7aa']);
		g.ctx.fillRect(-4, deck - 4, v.w + 8, 16);
		range(Math.ceil(v.w / 74), (i) => {
			const x = 34 + i * 74;
			shadow(g, x, deck + 2, 15);
			art(
				g,
				x,
				deck + 2,
				0.95,
				WATERS.parasol(['#e8483f', '#1d8388', '#f6b53c'][i % 3], '#fff6ea')
			);
		});
	}
};
/** The outdoor pool, with cabins and trees on the far side, under a sky of these colors. */
const pool = (v, look = LIDO) => {
	const s = sheets(v, 1);
	const { k } = v;
	look.air(s.next(0), v);
	look.shore(s.next(0.3), v, v.hz + 4);
	let g = s.next(0.6);
	g.ctx.fillStyle = '#fffdf6';
	g.ctx.fillRect(-4, v.hz + 7, v.w + 8, 5);
	g.ctx.fillStyle = '#4fb6cf';
	g.ctx.fillRect(-4, v.hz + 12, v.w + 8, 4);
	v.seen = s.list;
	sheet(g, v, v.hz + 15, ['#8fdfea', '#3fb7d4', '#2a9cc4'], 5);
	// Ropes with floats beside the lane.
	for (const [t, r] of [
		[0.34, 2.1],
		[0.74, 3.6]
	]) {
		const y = lerp(v.hz + 15, v.base, t);
		for (let x = -4, i = 0; x < v.w + 6; x += r * 2.5, i++) {
			g.ctx.fillStyle = Math.floor(i / 5) % 2 ? '#ffffff' : '#ef4a38';
			dot(g.ctx, x, y, r * 1.15, r * 0.8);
		}
		g.ctx.fillStyle = glass('#ffffff', 0.5);
		g.ctx.fillRect(-4, y - r * 0.5, v.w + 8, 0.8);
	}
	g = s.next(1);
	const { ctx } = g;
	// Under water: the tiled wall behind and the bottom with its dark line.
	const floor = Math.min(v.h - 20, v.base + 128 * k);
	ctx.fillStyle = fade(g, v.base, floor, ['#63d0e2', '#3bb4d2', '#2a98c2']);
	ctx.fillRect(-4, v.base, v.w + 8, floor - v.base + 2);
	ctx.strokeStyle = glass('#ffffff', 0.17);
	ctx.lineWidth = 1;
	ctx.beginPath();
	for (let x = (v.cx % 17) - 17; x < v.w + 8; x += 17) {
		ctx.moveTo(x, v.base);
		ctx.lineTo(x, floor);
	}
	for (let y = v.base + 9; y < floor; y += 17) {
		ctx.moveTo(-4, y);
		ctx.lineTo(v.w + 4, y);
	}
	ctx.stroke();
	ctx.fillStyle = fade(g, floor, v.h, ['#3aaecb', '#63cbdd', '#85dbe6']);
	ctx.fillRect(-4, floor, v.w + 8, v.h - floor + 4);
	const line = [floor + (v.h - floor) * 0.3, floor + (v.h - floor) * 0.52];
	ctx.fillStyle = glass('#0f4a72', 0.82);
	ctx.fillRect(-4, line[0], v.w + 8, line[1] - line[0]);
	web(g, 0, v.base, v.w, floor - v.base, '#ffffff', { long: 60, flat: 0.6, share: 0.34 });
	web(g, 0, floor, v.w, v.h - floor, '#ffffff', { long: 70, flat: 0.3, share: 0.75, seed: 9 });
	rays(g, v, v.base, floor, '#ffffff', 4, 8);
	s.road = s.list.length;
	g = s.next(1);
	surface(g, v, {
		veil: [glass('#5fd0e6', 0.2), glass('#2fa9cf', 0.24), glass('#2fa9cf', 0)],
		bright: '#37b4d2'
	});
	return s;
};
/** What a green lake looks like, and the sea in the evening for a hard day. */
const LAKES = {
	green: {
		/** Soft green light with one cloud. */
		air(g, v) {
			sky(g, v.w, v.hz + 10, ['#8fd0a8', '#bde4b0', '#e3f3c8', '#fafbe4']);
			sun(g, v.w * 0.82, v.sky + 28, 25, '#fffef2', '#fdffd9');
			cloud(g, v.w * 0.2, v.sky + (v.hz - v.sky) * 0.28, 82, '#ffffff', '#d3ead4', 3);
		},
		/** Low mountains, closer on both sides. */
		far(g, v) {
			distant(
				g,
				v,
				{ tones: ['#8cc0a8', '#9fcfae', '#b6debb', '#cbe9c4'], fog: '#e0f1c6', mist: 0.9 },
				62,
				12
			);
			shoreTops(g, v, {
				tones: ['#245f55', '#357f5a', '#5ba45c', '#8cc868'],
				fog: '#cfe8b4',
				mist: 0.55,
				steep: 1,
				rough: 0.8
			});
			climbing(g, v, ['#1b4f48', '#2a6c52', '#4f954f']);
		},
		/** The far side of the lake. */
		shore(g, v, y) {
			firs(g, v, y, ['#184a42', '#256650', '#3f8a54', '#7dbb5c'], 0.72);
			cottage(g, v.w * 0.7, y);
		},
		water: ['#b5e0c0', '#56b0a4', '#2a8a8c'],
		deep: ['#4db3a6', '#25867f', '#135f62', '#0b4448'],
		bed: ['#1d7672', '#125a5c'],
		plants: ['#1f8a66', '#3aa872', '#16705c'],
		floor: ['#136462', '#0b4448'],
		rocks: ['#0e4c4e', '#1c6c66', '#44957e'],
		rays: '#f2ffd9',
		/** What swims below you. */
		fish(g, v) {
			school(
				g,
				v.w * 0.72,
				v.base + 80 * v.k,
				58,
				18,
				13,
				['#4f9a92', '#c9f0de', '#3a807c'],
				5,
				15
			);
			fish(g, v.w * 0.2, v.base + 106 * v.k, 52, ['#2c6a5a', '#a9cf8e', '#c96a4a'], 1);
		},
		glass: {
			veil: [glass('#4bb0a2', 0.2), glass('#1f7f7a', 0.34), glass('#135f62', 0)],
			bright: '#33968c',
			seed: 2
		}
	},
	sea: {
		/** The sun goes down. */
		air(g, v) {
			sky(g, v.w, v.hz + 10, ['#ff8a76', '#ffa983', '#ffcf9f', '#ffeecb']);
			sun(g, v.w * 0.16, v.hz - 40, 30, '#fff6d8', '#ffe2a4');
			streaks(g, v.w, v.sky * 0.5, v.hz - 50, '#fff0dc', 6, 10);
		},
		/** The coast in the evening light. */
		far(g, v) {
			distant(
				g,
				v,
				{ tones: ['#d98a88', '#e59c90', '#f2b39c', '#fac7a8'], fog: '#ffc9a2', mist: 0.9 },
				46,
				7
			);
			// The rocks of the coast, one for every hard part.
			shoreTops(g, v, {
				tones: ['#a8596a', '#d4827a', '#f3c0a0', '#fff0d8'],
				fog: '#f9bd98',
				mist: 0.5,
				steep: 0.92,
				rough: 1.15
			});
		},
		/** What stands at the coast and sails before it. */
		shore(g, v, y) {
			headland(g, v.w * 0.86, y + 1);
			sail(g, v.w * 0.3, y + 7, 30);
			sail(g, v.w * 0.44, y + 3, 17);
		},
		water: ['#ffb694', '#4f9fb8', '#226f97'],
		deep: ['#3f9fc0', '#1f719c', '#124b78', '#0b3257'],
		bed: ['#1c6590', '#124b78'],
		plants: ['#1f7f8c', '#2f9f9a', '#176a80'],
		floor: ['#14507c', '#0b3257'],
		rocks: ['#0d3c62', '#1a5a84', '#3a86a8'],
		rays: '#ffe9cf',
		/** What swims below you. */
		fish(g, v) {
			school(
				g,
				v.w * 0.66,
				v.base + 84 * v.k,
				62,
				20,
				15,
				['#ff9a5a', '#ffd9a0', '#ff7a4a'],
				5,
				13
			);
			school(
				g,
				v.w * 0.14,
				v.base + 104 * v.k,
				42,
				14,
				10,
				['#8fd0e6', '#d6f1fa', '#6fb4d2'],
				9,
				12
			);
		},
		glass: {
			veil: [glass('#3b93b8', 0.22), glass('#1a6590', 0.34), glass('#124b78', 0)],
			bright: '#2f86ac',
			seed: 7
		}
	}
};
/** Woods that climb up the sides of the tops. */
function climbing(g, v, tones) {
	const roll = dice(5);
	for (const p of tops(v))
		range(Math.round(p.half * 0.5), () => {
			const u = (roll() * 2 - 1) * 0.9;
			return [
				p.x + u * p.half,
				p.y + p.high * Math.max(0.24, Math.abs(u) + roll() * (1 - Math.abs(u))) + 5,
				6 + roll() * 9
			];
		})
			.sort((a, b) => a[1] - b[1])
			.forEach(([x, y, h]) => pine(g, x, Math.min(y, v.hz + 4), h, tones));
}
/** Pines along the shore, with an open place at `free`, a share of the width. */
function firs(g, v, y, tones, free) {
	wood(g, {
		y: () => y,
		gap: 12,
		low: 20,
		high: 46,
		tones,
		seed: 6,
		deep: 3,
		free: (x) => Math.abs(x - v.w * free) > 26
	});
}
/** A cottage at the water, with a landing stage. */
function cottage(g, x, y) {
	house(g, x, y + 2, 25, cabin);
	g.ctx.fillStyle = '#7f4630';
	g.ctx.fillRect(x - 8, y + 1, 54, 2.6);
	range(5, (i) => g.ctx.fillRect(x - 6 + i * 12, y + 2, 1.8, 7));
}
/** A rocky point with a lighthouse. */
function headland(g, x, y) {
	mountain(g, {
		x,
		top: y - 26,
		base: y + 4,
		left: 70,
		right: 80,
		seed: 8,
		tones: ['#5f2f4a', '#82435a', '#b0616a', '#dd8d7c'],
		fog: '#f2a98c',
		mist: 0.1,
		steep: 0.6
	});
	tower(g, x + 2, y - 22, 62);
}
/** Open water with its land behind and its depth under it; `look` is one of LAKES, or the water of a goal. */
const lake = (v, look) => {
	const s = sheets(v, look.side ?? 1);
	const { k } = v;
	look.air(s.next(0), v);
	look.far(s.next(0.06), v);
	look.shore(s.next(0.24), v, v.hz + 5);
	let g = s.next(0.6);
	v.seen = s.list;
	sheet(g, v, v.hz + 7, look.water, 5);
	look.afloat?.(g, v);
	buoy(g, v.w * 0.84, lerp(v.hz + 7, v.base, 0.62), 9 * Math.max(1, k * 0.7));
	buoy(g, v.w * 0.6, lerp(v.hz + 7, v.base, 0.2), 4.4);
	g = s.next(1);
	const { ctx } = g;
	ctx.fillStyle = fade(g, v.base, v.h, look.deep);
	ctx.fillRect(-4, v.base, v.w + 8, v.h);
	web(g, 0, v.base, v.w, 90 * k, '#ffffff', { long: 74, flat: 0.34, share: 0.24, seed: 8 });
	// Dark ridges under water, then plants, stones and fish.
	const bed = Math.min(v.h - 26, v.base + 150 * k);
	const w1 = waves(8, [
		[22, 170],
		[9, 60]
	]);
	hill(g, { y: (x) => bed - 46 + w1(x), colors: look.bed, foot: v.h, deep: 60 });
	const roll = dice(31);
	weeds(
		g,
		range(Math.round(v.w / 34), () => [
			roll() * v.w,
			bed - 12 + roll() * 12,
			(44 + roll() * 62) * Math.max(0.8, k * 0.7)
		]),
		look.plants,
		5
	);
	hill(g, {
		y: (x) => bed - 4 + w1(x + 300) * 0.5,
		colors: look.floor,
		foot: v.h,
		deep: 60,
		seed: 4
	});
	stones(g, v, bed + 2, look.rocks, 8);
	rays(g, v, v.base, bed, look.rays, 6, 10);
	look.fish(g, v);
	s.road = s.list.length;
	g = s.next(1);
	surface(g, v, look.glass);
	return s;
};
/** A lighthouse. */
const tower = (g, x, y, h) => {
	const { ctx } = g;
	const w = h * 0.13;
	for (let i = 0; i < 5; i++) {
		const [a, b] = [i / 5, (i + 1) / 5];
		/** The half width of the tower at a share of its height. */
		const at = (t) => w * (1 - t * 0.34);
		const color = i % 2 ? '#e5533f' : '#fff6ea';
		poly(
			g,
			[
				[x - at(a), y - h * 0.78 * a],
				[x + at(a), y - h * 0.78 * a],
				[x + at(b), y - h * 0.78 * b],
				[x - at(b), y - h * 0.78 * b]
			],
			mix(color, '#5f2f4a', 0.28)
		);
		poly(
			g,
			[
				[x - at(a) * 0.1, y - h * 0.78 * a],
				[x - at(a), y - h * 0.78 * a],
				[x - at(b), y - h * 0.78 * b],
				[x - at(b) * 0.1, y - h * 0.78 * b]
			],
			color
		);
	}
	ctx.fillStyle = '#3b2a44';
	ctx.fillRect(x - w * 0.86, y - h * 0.81, w * 1.72, h * 0.035);
	ctx.fillStyle = '#ffe79a';
	ctx.fillRect(x - w * 0.46, y - h * 0.91, w * 0.92, h * 0.1);
	poly(
		g,
		[
			[x - w * 0.62, y - h * 0.91],
			[x + w * 0.62, y - h * 0.91],
			[x, y - h]
		],
		'#b93a30'
	);
};
/** A small sailing boat. */
const sail = (g, x, y, h) => {
	const { ctx } = g;
	ctx.fillStyle = glass('#0d3c52', 0.24);
	dot(ctx, x, y + 1, h * 0.5, h * 0.06);
	poly(
		g,
		[
			[x + h * 0.02, y - h],
			[x + h * 0.02, y - h * 0.16],
			[x + h * 0.46, y - h * 0.16]
		],
		'#fffaf0'
	);
	poly(
		g,
		[
			[x - h * 0.03, y - h * 0.9],
			[x - h * 0.03, y - h * 0.16],
			[x - h * 0.32, y - h * 0.16]
		],
		'#f3cdb0'
	);
	ctx.fillStyle = '#5b3a34';
	ctx.fillRect(x - h * 0.02, y - h, h * 0.03, h * 0.9);
	poly(
		g,
		[
			[x - h * 0.42, y - h * 0.12],
			[x + h * 0.5, y - h * 0.12],
			[x + h * 0.34, y],
			[x - h * 0.32, y]
		],
		'#c9432f'
	);
	poly(
		g,
		[
			[x - h * 0.42, y - h * 0.12],
			[x + h * 0.5, y - h * 0.12],
			[x + h * 0.47, y - h * 0.08],
			[x - h * 0.4, y - h * 0.08]
		],
		'#ffffff'
	);
};

/* ---- rowing ---- */
/** The front of a water: lilies and reeds in a corner, and a long wave behind the boat. */
const near = (g, v, { dark, plants = true }) => {
	const { ctx } = g;
	const made = ctx.createLinearGradient(0, v.base + 26 * v.k, 0, v.h);
	made.addColorStop(0, glass(dark, 0));
	made.addColorStop(1, glass(dark, 0.75));
	ctx.fillStyle = made;
	ctx.fillRect(-4, v.base + 26 * v.k, v.w + 8, v.h);
	if (!plants) return;
	const y = Math.min(v.h - 12, v.base + 74 * v.k);
	reeds(
		g,
		v,
		() => y,
		[
			[-0.02, 0.1],
			[0.92, 1.03]
		],
		74,
		9
	);
	for (const [u, d, r] of [
		[0.16, -4, 15],
		[0.24, 3, 11],
		[0.84, -2, 14],
		[0.78, 5, 10]
	]) {
		const [x, py] = [v.w * u, y + d];
		ctx.fillStyle = '#1f6a4c';
		dot(ctx, x, py + 1.5, r, r * 0.34);
		ctx.fillStyle = '#4ca45c';
		ctx.beginPath();
		ctx.moveTo(x, py);
		ctx.ellipse(x, py, r, r * 0.32, 0, 0.25, TAU - 0.1);
		ctx.fill();
		if (r > 13) {
			for (const [color, n, size] of [
				['#f6b7cf', 7, 1],
				['#fff3f6', 5, 0.66]
			]) {
				ctx.fillStyle = color;
				range(n, (i) => {
					const a = Math.PI * (1 + (i + 0.5) / n);
					dot(
						ctx,
						x + Math.cos(a) * r * 0.3 * size,
						py - r * 0.16 + Math.sin(a) * r * 0.34 * size,
						r * 0.13,
						r * 0.26,
						a + Math.PI / 2
					);
				});
			}
			ctx.fillStyle = '#ffc94d';
			dot(ctx, x, py - r * 0.24, r * 0.12);
		}
	}
};
/** A wooden boathouse at the water. */
const boathouse = (g, x, y, s) => {
	house(g, x, y, s, {
		wall: '#c9553f',
		side: '#96392e',
		roof: '#5b3a34',
		dark: '#3f2724',
		pane: '#ffe6b0',
		wide: 1.9,
		chimney: false
	});
	poly(
		g,
		[
			[x - s * 0.9, y],
			[x + s * 2.3, y],
			[x + s * 2.1, y + s * 0.1],
			[x - s * 0.8, y + s * 0.1]
		],
		'#a87a58'
	);
};
/** What the rowing waters look like: a calm river, a green lake and a mountain lake. */
const ROWS = {
	river: {
		/** A fair day. */
		air(g, v) {
			sky(g, v.w, v.hz + 10, ['#8fd3c2', '#bfe8cf', '#e4f6da', '#fbfbe6']);
			fair(g, v);
		},
		/** The land behind the river. */
		far(g, v) {
			const w0 = waves(14, [
				[16, 180],
				[6, 70]
			]);
			const rise = Math.max(0, ...tops(v).map((p) => p.high)) * 0.34;
			hill(g, {
				y: (x) => v.hz - 16 - rise + w0(x),
				colors: ['#9fd8b4', '#b9e6c0'],
				foot: v.hz + 10,
				edge: '#e6f9e0',
				deep: 60
			});
			hill(g, {
				y: (x) => v.hz - 8 - rise * 0.4 + w0(x + 150) * 0.7,
				colors: ['#7fc88c', '#a4dba0'],
				foot: v.hz + 10,
				edge: '#d7f5c4',
				deep: 40
			});
		},
		/** A meadow with trees, and a willow over the water. */
		shore(g, v, y) {
			meadowBank(g, v, y);
			boathouse(g, v.w * 0.72, y + 2, 34);
			willow(g, v.w * 0.1, y + 4, 92, 3);
		},
		water: ['#bfe8d2', '#5cb7ac', '#2b8a90', '#17666f'],
		afloat: (g, v, y) => art(g, v.w * 0.24, lerp(y, v.base, 0.34), 0.5, P.duck()),
		dark: '#0f5058',
		plants: true
	},
	lake: {
		/** A fresh day in spring. */
		air(g, v) {
			sky(g, v.w, v.hz + 10, ['#a8d878', '#cdea9c', '#eaf6c4', '#fafbe2']);
			fair(g, v);
		},
		/** The land behind the lake. */
		far(g, v) {
			distant(
				g,
				v,
				{ tones: ['#94c48c', '#a8d298', '#bfe0a8', '#d2ebb4'], fog: '#e2f2bc', mist: 0.9 },
				74,
				12
			);
			shoreTops(g, v, {
				tones: ['#2a6a4c', '#3c8a50', '#68ad54', '#9fd066'],
				fog: '#d6ebb0',
				mist: 0.55,
				steep: 1,
				rough: 0.8
			});
		},
		/** The far side of the lake. */
		shore(g, v, y) {
			spruces(g, v, y, ['#1d5540', '#2c744c', '#4c9850', '#8fc65c']);
			boathouse(g, v.w * 0.74, y + 2, 30);
		},
		water: ['#cdeaa6', '#57ad86', '#26806f', '#165c58'],
		dark: '#0e4a48',
		plants: true
	},
	mountain: {
		side: -1,
		/** A cool morning. */
		air(g, v) {
			sky(g, v.w, v.hz + 10, ['#6f8fe8', '#a3aaf0', '#dcbfe8', '#ffd9cf']);
			sun(g, v.w * 0.2, v.hz - 70, 26, '#fff6e6', '#ffe0c4');
			streaks(g, v.w, v.sky * 0.6, v.hz - 60, '#ffe6ea', 5, 9);
		},
		/** High mountains with snow. */
		far(g, v) {
			distant(
				g,
				v,
				{ tones: ['#9a9be0', '#aeaae8', '#c8b9ec', '#e2c8ea'], fog: '#e6c8e6', mist: 0.9 },
				96,
				5
			);
			shoreTops(g, v, {
				tones: ['#33357f', '#4a4a9f', '#7a6cc0', '#c793c8'],
				snow: ['#b5b2ea', '#fff3ef'],
				line: 0.4,
				fog: '#cfb2e2',
				mist: 0.5
			});
		},
		/** The woods at their feet. */
		shore(g, v, y) {
			spruces(g, v, y, ['#23285f', '#33397a', '#4f52a0', '#8c77bf']);
			house(g, v.w * 0.76, y + 2, 24, {
				wall: '#d7a9b8',
				side: '#5d4a92',
				roof: '#3a3478',
				dark: '#2a2862',
				pane: '#ffe08a'
			});
		},
		water: ['#e0bfe0', '#7f8fdc', '#3f5cba', '#2a3f94'],
		dark: '#1c2c72'
	}
};
/** The sun, the clouds and the birds of a fair day. */
function fair(g, v) {
	sun(g, v.w * 0.3, v.sky + 26, 27, '#fffef0', '#fffbd2');
	cloud(g, v.w * 0.78, v.sky + (v.hz - v.sky) * 0.24, 82, '#ffffff', '#cfe9dc', 4);
	cloud(g, v.w * 0.08, v.sky + (v.hz - v.sky) * 0.44, 60, '#ffffff', '#cfe9dc', 9);
	birdsAt(g, v, v.w * 0.62, '#3f7f78');
}
/** Broad trees and grass along the water. */
function meadowBank(g, v, y, tones = LEAVES) {
	wood(g, { y: () => y - 4, gap: 15, low: 22, high: 42, tones, kind: oak, seed: 5, deep: 3 });
	grass(g, {
		y: () => y + 2,
		low: 3,
		high: 8,
		colors: ['#8fd163', '#479f4c', '#c4ec86'],
		count: v.w,
		seed: 4,
		wide: 0.9
	});
}
/** Pines along the water, with an open place for a house. */
function spruces(g, v, y, tones) {
	wood(g, {
		y: () => y,
		gap: 11,
		low: 18,
		high: 44,
		tones,
		seed: 6,
		deep: 3,
		free: (x) => Math.abs(x - v.w * 0.77) > 30
	});
}
/** A rowing water; `look` is one of ROWS, or the water of a goal. */
const rowing = (v, look) => {
	const s = sheets(v, look.side ?? 1);
	look.air(s.next(0), v);
	look.far(s.next(0.06), v);
	const y = v.hz + 6;
	look.shore(s.next(0.24), v, y);
	let g = s.next(0.7);
	v.seen = s.list;
	water(g, v, { top: y + 2, foot: v.h + 2, colors: look.water, mirror: 0.55, seed: 7 });
	look.afloat?.(g, v, y);
	buoy(g, v.w * 0.1, lerp(y, v.base, 0.5), 6);
	buoy(g, v.w * 0.93, lerp(y, v.base, 0.5), 6);
	s.road = s.list.length;
	g = s.next(1);
	near(g, v, { dark: look.dark, plants: !!look.plants });
	return s;
};

const waterPlaces = {
	swim: (v) => pool(v),
	swimmedium: (v) => lake(v, LAKES.green),
	swimhard: (v) => lake(v, LAKES.sea),
	row: (v) => rowing(v, ROWS.river),
	rowmedium: (v) => rowing(v, ROWS.lake),
	rowhard: (v) => rowing(v, ROWS.mountain)
};

/** Everything other drawings take from here. */
export const SHORES = {
	web,
	LAKES,
	sail,
	tower,
	buoy,
	distant,
	shoreTops,
	climbing,
	firs,
	cottage,
	headland,
	meadowBank,
	willow,
	boathouse,
	pool,
	lake,
	rowing,
	waterPlaces
};
