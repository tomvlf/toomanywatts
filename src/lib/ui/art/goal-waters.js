// SPDX-License-Identifier: Apache-2.0
// The waters of the goals: the outdoor pool, the lake and the sea to swim in, and the three rowing
// courses, in the colors of their Coach road. Each has an air, a far shore, a near shore and its water;
// the card of a goal and the long wave of its season are painted from the same one (goal-scene.js).
import { KIT } from './scene-kit.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { STREET } from './scene-street.js';
import { THINGS } from './goal-things.js';
import { P } from './places.js';
import { WATERS } from './waters.js';

const { clamp, cloud, dot, fade, glass, hedge, hill, lerp, mix, oak, range, shadow, streaks } = KIT;
const { sun, waves, wood } = KIT;
const { LAKES, distant, firs, cottage, headland, meadowBank, sail } = SHORES;
const { art } = SHEETS;

/** Two clouds of a fair day. */
const fair = (g, v, dark) => {
	const room = v.hz - v.sky;
	cloud(g, v.w * 0.2, v.sky + Math.max(36, room * 0.3), 72, '#ffffff', dark, 3);
	cloud(g, v.w * 0.72, v.sky + Math.max(27, room * 0.14), 54, '#ffffff', dark, 8);
};
/** Cabins in bright colors with a deck of warm stone and parasols before them. */
const cabins = (g, v, deck) => {
	const { ctx } = g;
	range(Math.ceil(v.w / 30) + 1, (i) => {
		const x = i * 30 - 8;
		const color = ['#e5533f', '#1d8388', '#f6b53c', '#ffffff'][i % 4];
		ctx.fillStyle = color;
		ctx.fillRect(x, deck - 42, 26, 40);
		ctx.fillStyle = glass('#12344f', 0.16);
		ctx.fillRect(x, deck - 42, 8, 40);
		range(4, (n) => ctx.fillRect(x + 6.5 * n, deck - 42, 1, 40));
		ctx.fillStyle = mix(color, '#12344f', 0.34);
		ctx.fillRect(x + 7, deck - 31, 12, 29);
		for (const [far, tone] of [
			[29, '#fff6e6'],
			[13, '#e6d6c0']
		])
			KIT.poly(
				g,
				[
					[x - 3, deck - 41],
					[x + 13, deck - 56],
					[x + far, deck - 41]
				],
				tone
			);
	});
	ctx.fillStyle = fade(g, deck - 4, deck + 12, ['#f3e4cd', '#dcc7aa']);
	ctx.fillRect(-4, deck - 4, v.w + 8, 16);
	range(Math.ceil(v.w / 74), (i) => {
		const x = 34 + i * 74;
		shadow(g, x, deck + 2, 15);
		art(g, x, deck + 2, 0.95, WATERS.parasol(['#e8483f', '#1d8388', '#f6b53c'][i % 3], '#fff6ea'));
	});
};

/** Every water. The first three are for swimmers, the others for rowers. */
export const GOALWATERS = {
	/* ---- 1,500 m in the outdoor pool ---- */
	swim1500: {
		sport: 'swim',
		/** A fair day. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#7ed6d9', '#8fdfe0', '#c9f1ec', '#f4fcf2']);
			sun(g, v.w * 0.84, v.sky + 24, 24, '#fffdf0', '#fff6c9');
			fair(g, v, '#bfe8e6');
		},
		far: () => undefined,
		/** Trees, a hedge, and cabins on a deck with parasols. */
		shore(g, v, y) {
			// The trees and the cabins stay below the words, however little room there is.
			const size = clamp((v.hz - v.sky - 4) / 122, 0.3, 1);
			const [small, room] = [
				{ ...g, w: v.w / size, x1: v.w / size + 2 },
				{ ...v, w: v.w / size }
			];
			g.ctx.save();
			g.ctx.translate(0, y);
			g.ctx.scale(size, size);
			wood(small, {
				y: () => -14,
				gap: 24,
				low: 52,
				high: 84,
				tones: ['#1f6650', '#2f8658', '#56ab5c', '#9ad26a'],
				kind: oak,
				seed: 9,
				deep: 5
			});
			hedge(
				small,
				[
					[-10, -8],
					[room.w + 10, -8]
				],
				11,
				['#1f6650', '#2f8658', '#6fbb5c'],
				4
			);
			cabins(small, room, -6);
			g.ctx.restore();
		},
		water: ['#a9eef0', '#4fd0d8', '#1fa3b4', '#16798c']
	},
	/* ---- 3 km in a mountain lake ---- */
	open3: {
		sport: 'swim',
		...LAKES.green,
		/** A clear day with two clouds. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#8ac6f2', '#9fd2f5', '#cfe9fa', '#f6fbf6']);
			sun(g, v.w * 0.8, v.sky + 22, 24, '#fffdf0', '#fff6c9');
			fair(g, v, '#c3ddf2');
		},
		/** Mountains with snow. */
		far(g, v) {
			distant(
				g,
				v,
				{
					tones: ['#9cb8dc', '#b0c9e6', '#c8dbf0', '#dfeaf6'],
					snow: ['#dbe7f5', '#ffffff'],
					line: 0.4,
					fog: '#d6e7f5',
					mist: 0.9
				},
				Math.min(96, (v.hz - v.sky) * 0.5),
				12
			);
			SHORES.shoreTops(
				g,
				{ ...v, peaks: PAIR },
				{
					tones: ['#4a6ba0', '#6a8dbf', '#9db9dc', '#d3e0f0'],
					snow: ['#c3d5ec', '#ffffff'],
					line: 0.56,
					fog: '#cfe2f0',
					mist: 0.55
				}
			);
		},
		/** A wood of firs with a cottage. */
		shore(g, v, y) {
			firs(g, v, y, ['#17504e', '#256a5c', '#3f8d68', '#83bd72'], 0.72);
			cottage(g, v.w * 0.7, y);
		},
		water: ['#bfe2f2', '#55aecb', '#2789b0'],
		deep: ['#48a9c6', '#1f83a8', '#13608a', '#0c4468'],
		bed: ['#1b7496', '#13597c'],
		plants: ['#1f8f86', '#37ac94', '#15756f'],
		floor: ['#145f82', '#0c4468'],
		rocks: ['#0f4a6a', '#1b6a8c', '#4298b4'],
		rays: '#f2ffff',
		glass: {
			veil: [glass('#48aacb', 0.2), glass('#1c7ca2', 0.34), glass('#13608a', 0)],
			bright: '#2f93b8',
			seed: 2
		}
	},
	/* ---- 5 km in the sea at sunset ---- */
	open5: {
		sport: 'swim',
		...LAKES.sea,
		/** The sun goes down behind long thin clouds. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#ff9560', '#ff9f6b', '#ffc795', '#ffeaca']);
			sun(g, v.w * 0.3, v.hz - 14, 30, '#fff3c4', '#ffdc90');
			streaks(g, v.w, v.sky * 0.5, v.hz - 50, '#fff0dc', 6, 9);
		},
		/** The coast in the evening light. */
		far(g, v) {
			distant(
				g,
				v,
				{ tones: ['#c9788a', '#dc8f8e', '#efab98', '#fbc6a6'], fog: '#ffc39a', mist: 0.9 },
				Math.min(52, (v.hz - v.sky) * 0.34),
				7
			);
		},
		/** A lighthouse on a rock, and two sailing boats. */
		shore(g, v, y) {
			headland(g, v.w * 0.88, y + 1);
			sail(g, v.w * 0.14, y + 7, 30);
			sail(g, v.w * 0.52, y + 3, 17);
		},
		water: ['#ffb083', '#8f7aa4', '#3c5f94'],
		deep: ['#5876ac', '#33598f', '#23507f', '#123459'],
		bed: ['#2f5c92', '#214b7c'],
		plants: ['#2f7f9c', '#419fae', '#24688a'],
		floor: ['#214f80', '#123459'],
		rocks: ['#173f68', '#2a6390', '#4a8fb4'],
		/** A whale below you, and the fish of the sea. */
		fish(g, v) {
			THINGS.whale(g, v.w * 0.62, Math.min(v.h - 34, v.base + 92 * v.k), 118, [
				'#173a62',
				'#8fb4d2'
			]);
			LAKES.sea.fish(g, { ...v, w: v.w * 0.7 });
		},
		glass: {
			veil: [glass('#5a79ad', 0.22), glass('#33598f', 0.34), glass('#23507f', 0)],
			bright: '#4a6aa4',
			seed: 7
		}
	},
	/* ---- 2,000 m with a stand full of people ---- */
	row2000: {
		sport: 'row',
		/** A clear day with two clouds. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#6ab7ee', '#7ec3f2', '#bfe2f8', '#f3fbf6']);
			sun(g, v.w * 0.8, v.sky + 22, 25, '#fffdf0', '#fff6c9');
			fair(g, v, '#bcdcf2');
		},
		/** A low green hill. */
		far(g, v) {
			const wave = waves(14, [
				[14, 180],
				[6, 70]
			]);
			hill(g, {
				y: (x) => v.hz - 26 + wave(x),
				colors: ['#9fd8b4', '#b9e6c0'],
				foot: v.hz + 10,
				edge: '#e6f9e0',
				deep: 60
			});
		},
		/** A meadow with trees, and the stand full of people. */
		shore(g, v, y) {
			meadowBank(g, v, y);
			THINGS.stand(g, v.w * 0.5, y + 3, Math.min(150, v.w * 0.5, (v.hz - v.sky) * 1.5), [
				'#e5402f',
				'#a82a20',
				'#dfe8ec'
			]);
		},
		water: ['#a8dcf6', '#4fa4e4', '#2a76c6', '#1c59a5'],
		/** The course: two lines of small floats. */
		afloat(g, v, y) {
			for (const [t, r] of [
				[0.22, 1.3],
				[0.44, 1.9]
			])
				range(Math.ceil(v.w / (r * 13)), (i) => {
					g.ctx.fillStyle = i % 4 ? '#ffffff' : '#ef4a38';
					dot(g.ctx, i * r * 13, lerp(y, v.base, t), r * 1.2, r * 0.8);
				});
		},
		dark: '#123f7c'
	},
	/* ---- 6 km on the river through the town ---- */
	head: {
		sport: 'row',
		/** The low sun of an autumn day. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#ffbe66', '#ffc778', '#ffdca2', '#fff3d6']);
			sun(g, v.w * 0.82, v.sky + 30, 27, '#fff8dc', '#ffeab0');
			streaks(g, v.w, v.sky * 0.5, v.hz - 60, '#fff3da', 8, 8);
		},
		/** A hill behind the town. */
		far(g, v) {
			const wave = waves(14, [
				[12, 170],
				[5, 64]
			]);
			hill(g, {
				y: (x) => v.hz - 34 + wave(x),
				colors: ['#f0b47c', '#e8a570'],
				foot: v.hz + 10,
				edge: '#ffe0b0',
				deep: 60
			});
		},
		/** Old houses with a church, and a bridge along the river. */
		shore(g, v, y) {
			const high = Math.min(58, (v.hz - v.sky) * 0.5);
			const walls = [
				['#f2c48a', '#cf9560'],
				['#d9745a', '#ab4f40'],
				['#f7deb0', '#d8b07c'],
				['#c9605a', '#984240'],
				['#eaa27a', '#c07654']
			];
			THINGS.church(g, v.w * 0.68, y, high * 1.9, ['#f7deb0', '#d9a06c', '#8f3f3a', '#67292c']);
			range(Math.ceil(v.w / (high * 0.44)) + 1, (i) =>
				STREET.gable(
					g,
					i * high * 0.44 - 6,
					y - 1,
					high * 0.44,
					high * (0.94 + ((i * 5) % 4) * 0.1),
					walls[i % 5],
					i + 3
				)
			);
			THINGS.bridge(g, {
				y: y - high * 0.26,
				foot: y + 4,
				a: -12,
				b: v.w + 12,
				arches: Math.max(3, Math.round(v.w / 88)),
				colors: ['#f0c48c', '#c98a5c', '#7a4a3c']
			});
		},
		water: ['#ffd9a0', '#a9b08c', '#4d8f92', '#1f5f6c'],
		afloat: (g, v, y) => art(g, v.w * 0.2, lerp(y, v.base, 0.32), 0.5, P.duck()),
		dark: '#154752'
	},
	/* ---- a half marathon in the boat, at night ---- */
	rowhalf: {
		sport: 'row',
		side: -1,
		/** Stars, the moon and fireworks. */
		air(g, v) {
			THINGS.calm(g, v, v.hz + 10, ['#232264', '#2f2d7a', '#5a479c', '#a56fb4']);
			THINGS.stars(g, v.w, [v.sky, v.hz - 20], 54);
			THINGS.moon(g, v.w * 0.16, v.sky + 24, 15, '#fff3cf', '#2f2d7a');
			const room = v.hz - v.sky;
			THINGS.burst(g, v.w * 0.62, v.sky + room * 0.16, 17, '#ffb0d0', 3);
			THINGS.burst(g, v.w * 0.84, v.sky + room * 0.34, 13, '#ffe08a', 7);
		},
		/** The towers of the city with their windows lit. */
		far(g, v) {
			THINGS.skyline(g, {
				y: v.hz + 4,
				low: 22,
				high: Math.min(96, (v.hz - v.sky) * 0.6),
				tones: ['#4b3f94', '#352c78', '#2a2264'],
				pane: ['#ffdf7e', '#5a4ba6'],
				lit: 0.46,
				fog: '#7a559e',
				seed: 8,
				wide: 24
			});
		},
		/** Dark trees with lamps between them. */
		shore(g, v, y) {
			wood(g, {
				y: () => y - 1,
				gap: 15,
				low: 16,
				high: 27,
				tones: ['#1c1a52', '#282568', '#3d3886', '#6a5bb0'],
				kind: oak,
				seed: 5,
				deep: 3
			});
			range(Math.ceil(v.w / 46), (i) => {
				const x = 20 + i * 46;
				g.ctx.fillStyle = '#1c1a52';
				g.ctx.fillRect(x - 0.7, y - 15, 1.4, 16);
				KIT.glow(g, x, y - 16, 9, [
					[0, glass('#ffe08a', 0.75)],
					[1, glass('#ffe08a', 0)]
				]);
				g.ctx.fillStyle = '#fff3c4';
				dot(g.ctx, x, y - 16, 1.8);
			});
		},
		water: ['#a078bc', '#5a4ca6', '#332f82', '#1d2058'],
		dark: '#12143f'
	}
};
/** Two tops behind a lake. */
const PAIR = [
	{ x: 0.26, half: 0.12, h: 0.92, hard: true },
	{ x: 0.62, half: 0.08, h: 0.66, hard: false },
	{ x: 0.92, half: 0.1, h: 0.96, hard: true }
];
