// SPDX-License-Identifier: Apache-2.0
// The lands of the goals on the road: where the gran fondo, the marathon or your own route takes you.
// Each has an air, something far away and ground to ride on, in the colors of its Coach road. The card
// of a goal and the hill of its season are painted from the same land (goal-scene.js).
import { KIT } from './scene-kit.js';
import { GROUND } from './scene-places.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { STREET } from './scene-street.js';
import { THINGS } from './goal-things.js';
import { P } from './places.js';
import { WATERS } from './waters.js';

const {
	birds,
	bush,
	clamp,
	cloud,
	dot,
	fade,
	field,
	glass,
	hill,
	house,
	lerp,
	mist,
	mountain,
	oak,
	pine,
	poplar,
	range,
	shadow,
	streaks,
	sun,
	village,
	waves,
	wood
} = KIT;
const { behind, peaks, between, plus } = GROUND;
const { art } = SHEETS;

/** The sky with a sun, and clouds or the long streaks of an evening. */
const air = (g, v, { colors, light, clouds, lines, flock, at = [0.8, 0.5], r = 27 }) => {
	const room = v.hz - v.sky;
	THINGS.calm(g, v, v.hz + 20, colors);
	sun(g, v.w * at[0], v.sky + room * at[1], Math.min(r, v.w * 0.07), ...light);
	if (lines) streaks(g, v.w, v.sky * 0.5, v.hz - 50, lines, 4, 9);
	for (const [u, t, size, seed] of clouds ? clouds.list : [])
		// Never as high as the words above the land.
		cloud(
			g,
			v.w * u,
			v.sky + Math.max(size * 0.5, room * t),
			size,
			clouds.light,
			clouds.dark,
			seed
		);
	if (flock)
		birds(
			g,
			[
				[v.w * 0.4, v.sky + room * 0.2],
				[v.w * 0.4 + 20, v.sky + room * 0.2 - 8],
				[v.w * 0.4 + 29, v.sky + room * 0.2 + 6]
			],
			flock,
			0.9
		);
};
/** Three clouds, as most days have them. */
const CLOUDS = [
	[0.2, 0.34, 74, 3],
	[0.64, 0.12, 54, 8],
	[1.0, 0.5, 66, 5]
];
/** Two tops in the middle distance, for the lands with mountains. */
const TOPS = [
	{ x: 0.3, half: 0.1, h: 0.86, hard: true },
	{ x: 0.74, half: 0.08, h: 1, hard: true }
];
/** Mountains behind, two tops before them and mist at their feet. */
const range2 = (g, v, { back, tops, snow, line, fog, steep = 1, rough = 1 }) => {
	behind(g, v, {
		count: 6,
		high: 0.46,
		seed: 9,
		tones: back,
		snow,
		line: line && line * 0.9,
		fog,
		mist: 0.9,
		steep
	});
	peaks(g, { ...v, peaks: TOPS }, { tones: tops, snow, line, fog, mist: 0.55, steep, rough });
	mist(g, v.hz + 4, 24, fog, 0.55);
};
/** A small house for the colors of a land. */
const home = (wall, side, roof, dark, pane = '#ffe08a') => ({ wall, side, roof, dark, pane });
/** Cows or sheep in a meadow; each is [share of the width, depth, size, way]. */
const herd = (g, v, y, list) => {
	for (const [u, t, size, way] of list) {
		shadow(g, v.w * u, y(v.w * u) + t, 13 * size);
		art(g, v.w * u, y(v.w * u) + t, size * way, P.cow());
	}
};
/** A parasol on the beach with its shadow. */
const parasol = (g, x, y, size, colors) => {
	shadow(g, x, y, 15 * size);
	art(g, x, y, size, WATERS.parasol(...colors));
};
/** Trees of one kind at some places: each is [share of the width, depth, height, number]. */
const stand = (g, v, y, kind, tones, list) => {
	for (const [u, t, h, n] of list)
		kind(g, v.w * u, y(v.w * u) + t, h * v.tall, tones, ...(kind === pine ? [n] : [undefined, n]));
};
/** Light on the slopes that face the sun and shade on the others, over the top of the hill. */
const relief = (g, line, { dark, light, deep }) => {
	for (let x = -3; x < g.w + 3; x += 3) {
		const lean = clamp((line(x + 16) - line(x - 16)) / 32, -0.8, 0.8) * g.sun;
		if (Math.abs(lean) < 0.03) continue;
		// A slope that goes down to the side of the sun lies in the light.
		const color = lean > 0 ? light : dark;
		const a = Math.abs(lean) * 0.32;
		g.ctx.fillStyle = fade(g, line(x), line(x) + deep, [glass(color, a), glass(color, 0)]);
		g.ctx.fillRect(x, line(x) - 1, 3.1, deep + 1);
	}
};
/** The low land under the mountains, with its fields and a wood on the crest. */
const plain = (g, v, { ground, crops = [], trees }, seed = 3) => {
	const wave = waves(seed, [
		[13, 140],
		[5, 50]
	]);
	const y = plus(between(v, 0.02), (x) => wave(x) - 3);
	hill(g, { y, colors: ground.slice(0, 2), foot: v.h, edge: ground[2], deep: 60 });
	for (const [u0, u1, color, line, lean = 0] of crops)
		field(g, {
			y,
			u0: v.w * u0,
			u1: v.w * u1,
			t0: 0.08,
			t1: 0.5,
			deep: 50,
			colors: [color, line],
			rows: 9,
			lean,
			line: 0.8
		});
	if (trees)
		wood(g, {
			y: plus(y, () => 4),
			gap: trees.gap ?? 9,
			low: trees.low ?? 10,
			high: trees.high ?? 19,
			tones: trees.tones,
			kind: trees.kind ?? pine,
			seed: 6,
			deep: 8
		});
	return y;
};

/**
 * Every land: `air` and `far` fill the sky and the horizon, `low` the plain before it, `things` stand on
 * the meadow beside the road. The colors of the meadow are `meadow` (light, middle, dark, edge), those
 * of the trees go from dark to light, and `front` is the ground at your side of the road.
 */
export const GOALLANDS = {
	/* ---- the gran fondo: mountains in the light of the evening ---- */
	fondo: {
		side: 1,
		slope: 0.1,
		air: (g, v) =>
			air(g, v, {
				colors: ['#ffc066', '#ffd08a', '#ffdf9f', '#fff0c8'],
				light: ['#fff8dc', '#ffe9a6'],
				lines: '#fff3d4',
				at: [0.86, 0.5],
				r: 32
			}),
		/** High mountains with the last sun on them, and a balloon. */
		far(g, v) {
			range2(g, v, {
				back: ['#dd9476', '#eaa47a', '#f5bb8a', '#fdcc9b'],
				tops: ['#7c2f3c', '#a8433c', '#e06c3e', '#f99c55'],
				snow: ['#e7a68c', '#fff6e4'],
				line: 0.3,
				fog: '#f8b27a'
			});
			art(g, v.w * 0.52, v.sky + (v.hz - v.sky) * 0.3, 0.5 * v.tall, P.hotAir());
		},
		low: {
			ground: ['#b9523f', '#9a3f3e', '#f0915c'],
			trees: { tones: ['#4f1f30', '#6f2b38', '#a04440'] }
		},
		meadow: ['#f6b355', '#d9813f', '#b65a3a', '#ffdb8a'],
		trees: { kind: pine, tones: ['#4a1c2e', '#6d2a38', '#96403f', '#c9633f'] },
		/** Two fields, a hut and two trees in the colors of autumn. */
		things(g, v, y) {
			// On the hill of a season a field would stand upright.
			for (const [u0, u1, a, b] of v.season
				? []
				: [
						[0.46, 0.84, '#ffc86c', '#e89a47'],
						[-0.05, 0.24, '#e9964a', '#c97238']
					])
				field(g, {
					y,
					u0: v.w * u0,
					u1: v.w * u1,
					t0: 0.05,
					t1: 0.46,
					deep: 62,
					colors: [a, b],
					rows: 9
				});
			const hut = home('#ffe2b4', '#a8583e', '#7a2f3a', '#571f30', '#ffd977');
			house(g, v.w * 0.86, y(v.w * 0.86) + 12, 20 * v.tall, hut);
			stand(
				g,
				v,
				y,
				oak,
				['#8a3a2c', '#b9552f', '#e58a37', '#ffbe5c'],
				[
					[0.74, v.season ? 9 : 18, 42, 2],
					[0.15, v.season ? 9 : 15, 34, 4]
				]
			);
		},
		road: { tones: ['#5d4a62', '#8c7183', '#c39a92'], line: '#fff1dc' },
		front: {
			ground: ['#7c3440', '#4c2238', '#36142a'],
			blades: ['#98433f', '#6b2b3b', '#c7693f', '#48203a']
		},
		petals: ['#ffd36a', '#fff1d8', '#ff8f5a'],
		stem: '#8a4038'
	},
	/* ---- a hundred kilometres: flat land with a mill ---- */
	century: {
		side: 1,
		slope: 0,
		air: (g, v) =>
			air(g, v, {
				colors: ['#77c3ec', '#8fd0ee', '#c4e8f6', '#f3fbf4'],
				light: ['#fffdf0', '#fff6c9'],
				clouds: { light: '#ffffff', dark: '#bfe0f0', list: CLOUDS },
				flock: '#3c7c9a',
				at: [0.84, 0.4]
			}),
		/** A low green hill with a row of poplars. */
		far(g, v) {
			const wave = waves(21, [
				[8, 190],
				[3, 70]
			]);
			hill(g, {
				y: (x) => v.hz - 12 + wave(x),
				colors: ['#a5d6c4', '#bfe5c8'],
				foot: v.hz + 12,
				edge: '#e6f8e4',
				deep: 50
			});
			wood(g, {
				y: (x) => v.hz - 6 + wave(x + 90) * 0.5,
				gap: 8,
				low: 9,
				high: 17,
				tones: ['#5fa887', '#74ba8c', '#93cf94', '#b3e09c'],
				kind: poplar,
				seed: 4,
				deep: 5
			});
		},
		low: {
			ground: ['#a8dc70', '#6fbf57', '#ecfbb4'],
			crops: [
				[0.02, 0.26, '#ffdd58', '#e2b93a', -0.2],
				[0.34, 0.56, '#8fd163', '#6fb44c'],
				[0.66, 0.98, '#ffdd58', '#e2b93a', 0.2]
			]
		},
		meadow: ['#a8da5f', '#6fb74f', '#4c9a49', '#eefaa6'],
		trees: { kind: poplar, tones: ['#236b52', '#2f8a5a', '#52ab60', '#92d06c'] },
		/** A village, a mill, two cows and the sign with the 100. */
		things(g, v, y) {
			village(g, v.w * 0.42, y(v.w * 0.42) - 2, 30 * v.tall, { roof: '#e0684a', dark: '#b04a38' });
			art(
				g,
				v.w * 0.84,
				y(v.w * 0.84) + 12,
				1.3 * v.tall,
				P.mill('#b9764a', '#74452f', '#fff8ea', 20)
			);
			herd(g, v, y, [
				[0.34, 24, 0.66, 1],
				[0.7, 31, 0.76, -1]
			]);
			const at = v.w * (v.season ? 0.28 : 0.17);
			THINGS.sign(g, at, y(at) + 42, 92 * v.tall, '100', '#1d6fc0');
		},
		road: { tones: ['#6a7a78', '#93a29b', '#c3cdb9'] },
		front: {
			ground: ['#4aa54f', '#2f6b4a', '#1d5039'],
			blades: ['#6cc055', '#2a8549', '#a8e06c', '#176040']
		},
		petals: ['#ffffff', '#ffe768', '#f2402e'],
		stem: '#3a8f48'
	},
	/* ---- a cycling holiday: along the sea ---- */
	holiday: {
		side: 1,
		slope: 0,
		air: (g, v) =>
			air(g, v, {
				colors: ['#ffa391', '#ffb3a1', '#ffd0b2', '#fff0cf'],
				light: ['#fff4b8', '#ffe08a'],
				clouds: { light: '#fff1e6', dark: '#ffc0ab', list: CLOUDS },
				flock: '#a5525a',
				at: [0.6, 0.86],
				r: 30
			}),
		/** A mountain at the coast, and a lighthouse on the other side. */
		far(g, v) {
			mountain(g, {
				x: v.w * 0.06,
				top: v.hz - Math.min(70, (v.hz - v.sky) * 0.5),
				base: v.hz + 2,
				left: v.w * 0.4,
				right: v.w * 0.36,
				seed: 8,
				tones: ['#4f7f97', '#6a9aa8', '#9cbcb4', '#d4d2b4'],
				fog: '#ffc7ae',
				mist: 0.5,
				steep: 0.9,
				rough: 0.7
			});
			SHORES.tower(g, v.w * 0.93, v.hz + 2, 44 * v.tall);
		},
		sea: {
			share: 0.5,
			colors: ['#ffd1ae', '#4db4bf', '#1f8fa8'],
			/** Two sailing boats. */
			things(g, v, top, foot) {
				SHORES.sail(g, v.w * 0.36, lerp(top, foot, 0.3), 24 * v.tall);
				SHORES.sail(g, v.w * 0.74, lerp(top, foot, 0.62), 36 * v.tall);
			}
		},
		low: { ground: ['#ffe2ac', '#f3c684', '#fff6da'] },
		meadow: ['#ffe2ac', '#f5cb8c', '#e0a06c', '#fff6da'],
		trees: { kind: null },
		/** Three parasols between two palms. */
		things(g, v, y) {
			for (const [u, t, size, colors] of [
				[0.34, 10, 0.72, ['#e5402f', '#ffffff']],
				[0.5, 15, 0.86, ['#1f8fa8', '#ffe08a']],
				[0.68, 9, 0.68, ['#f6b53c', '#ffffff']]
			])
				parasol(g, v.w * u, y(v.w * u) + t * v.tall, size * v.tall, colors);
			const leaves = ['#1f6a5c', '#2d8a66', '#56ad62', '#a9d873'];
			THINGS.palm(
				g,
				v.w * 0.06,
				y(v.w * 0.06) + 22,
				120 * v.tall,
				leaves,
				['#7a4a36', '#c08f62'],
				0.18,
				2
			);
			THINGS.palm(
				g,
				v.w * 0.97,
				y(v.w * 0.97) + 26,
				100 * v.tall,
				leaves,
				['#7a4a36', '#c08f62'],
				-0.16,
				5
			);
		},
		road: { tones: ['#9a6a66', '#c59a88', '#f0cfae'], line: '#fff8ea' },
		front: {
			ground: ['#c9705c', '#7a2c3e', '#5c1f34'],
			blades: ['#e08a62', '#9a4048', '#f6b57c', '#6d2438']
		},
		petals: ['#ffffff', '#ffd36a', '#ff6f8a'],
		stem: '#8a3a44'
	},
	/* ---- five days in the mountains ---- */
	mountain: {
		side: -1,
		slope: 0.13,
		air: (g, v) =>
			air(g, v, {
				colors: ['#234f9c', '#2956a4', '#6d9fdc', '#d3e6f6'],
				light: ['#fffbe6', '#9cc0ee'],
				clouds: {
					light: '#eef5fd',
					dark: '#9dbde6',
					list: [
						[0.1, 0.5, 60, 3],
						[0.9, 0.34, 50, 8]
					]
				},
				at: [0.2, 0.34]
			}),
		far: (g, v) =>
			range2(g, v, {
				back: ['#6c93cf', '#86a9da', '#a8c3e6', '#c4d8ef'],
				tops: ['#1b3a78', '#2c55a0', '#5b88cc', '#a5c6ee'],
				snow: ['#b9d0ef', '#ffffff'],
				line: 0.5,
				fog: '#a9c6ea'
			}),
		low: {
			ground: ['#2f5ba2', '#234a86', '#7fa9e0'],
			trees: { tones: ['#132c5c', '#1c3f78', '#33629f'] }
		},
		meadow: ['#4f86c8', '#2f62a6', '#234a86', '#a5cbf2'],
		trees: { kind: pine, tones: ['#112852', '#1b3d73', '#2f5f9c', '#5f92cc'] },
		/** A hut with its lights on, and two cows. */
		things(g, v, y) {
			const hut = home('#ffe6bd', '#8f6a72', '#4b2f4c', '#33213c', '#ffdf7e');
			house(g, v.w * 0.2, y(v.w * 0.2) + 14, 22 * v.tall, hut);
			herd(g, v, y, [
				[0.36, 26, 0.6, 1],
				[0.48, 31, 0.66, -1]
			]);
		},
		road: { tones: ['#3f5578', '#6b83a8', '#a9bcd6'] },
		front: {
			ground: ['#234a86', '#16315f', '#102548'],
			blades: ['#3f6fb0', '#1c3f78', '#6f9cd6', '#14305e']
		},
		petals: ['#ffffff', '#ffe08a', '#c3b2ff'],
		stem: '#2f5f9c'
	},
	/* ---- the half marathon: a park in the city ---- */
	half: {
		side: 1,
		slope: 0,
		air: (g, v) =>
			air(g, v, {
				colors: ['#a9dcca', '#bfe5d6', '#dcf3e4', '#f8fbe9'],
				light: ['#fffff2', '#fbffdc'],
				clouds: { light: '#ffffff', dark: '#b9dfd0', list: CLOUDS },
				flock: '#3f8a7a',
				at: [0.82, 0.3]
			}),
		/** The towers of the city. */
		far(g, v) {
			THINGS.skyline(g, {
				y: v.hz + 6,
				low: 24,
				high: Math.min(104, (v.hz - v.sky) * 0.72),
				tones: ['#a7dccb', '#88cab8', '#6bb6a4'],
				pane: ['#fdfff0', '#93d0be'],
				fog: '#d8f2e6',
				seed: 5,
				wide: 24
			});
		},
		low: {
			ground: ['#7cc79a', '#4fa886', '#d3f4cf'],
			trees: {
				kind: oak,
				tones: ['#2a7a64', '#3b9670', '#63b67e', '#a2d892'],
				gap: 13,
				low: 18,
				high: 30
			}
		},
		meadow: ['#8fd6a0', '#4fae84', '#2c8a70', '#e3fbd6'],
		trees: { kind: oak, tones: ['#1b6a5c', '#2b8a68', '#57b078', '#a5dc8c'] },
		/** Two lamps and a bench beside the path. */
		things(g, v, y) {
			lamp(g, v.w * 0.3, y(v.w * 0.3) + 30, 58 * v.tall);
			bench(g, v.w * 0.42, y(v.w * 0.42) + 33, 20 * v.tall);
			lamp(g, v.w * 0.72, y(v.w * 0.72) + 30, 58 * v.tall);
		},
		road: { tones: ['#8fb0a4', '#c6dccf', '#eef8ec'], kind: 'sand' },
		front: {
			ground: ['#1f8070', '#0f5a52', '#0b443e'],
			blades: ['#3aa583', '#157063', '#7fd09a', '#0d5049']
		},
		petals: ['#ffffff', '#ffd36a', '#ff8f7a'],
		stem: '#1b7466'
	},
	/* ---- the marathon: people on both sides in the old town ---- */
	marathon: {
		side: -1,
		slope: 0,
		air: (g, v) =>
			air(g, v, {
				colors: ['#d9d0f8', '#e9e4fb', '#f6eefb', '#fff4e6'],
				light: ['#ffd27a', '#ffe2a8'],
				clouds: { light: '#ffffff', dark: '#cfc4ee', list: CLOUDS },
				at: [0.2, 0.5]
			}),
		/** The towers of the city and an old church. */
		far(g, v) {
			const room = Math.min(120, (v.hz - v.sky) * 0.74);
			THINGS.skyline(g, {
				y: v.hz + 6,
				low: 20,
				high: room * 0.7,
				tones: ['#cfc1f2', '#b5a4e6', '#9a86d6'],
				pane: ['#fff6dc', '#c3b4ee'],
				fog: '#ece4fb',
				seed: 12,
				wide: 22
			});
			THINGS.church(
				g,
				v.w * 0.7,
				v.hz + 8,
				room,
				['#efe6ff', '#b9a6e6', '#7a5fc4', '#553f9e'],
				'#6a52b4'
			);
		},
		low: {
			ground: ['#9a86d8', '#7a62c4', '#e2d8ff'],
			trees: {
				kind: oak,
				tones: ['#4a3898', '#6149b0', '#8a72cc', '#bda8ec'],
				gap: 14,
				low: 16,
				high: 27
			}
		},
		meadow: ['#b9a8ea', '#8a73cf', '#6a52b8', '#f1eaff'],
		trees: { kind: null },
		/** Houses, the people who cheer, and the barrier before them. */
		things(g, v) {
			/** The far side of the street. */
			const way = (x) => v.y(x) - 15 * v.k;
			const row = Math.max(40, 92 * v.k);
			const walls = [
				['#f5c9b0', '#d79a86'],
				['#d9ccf7', '#ab98de'],
				['#fbe3b4', '#dcb47e'],
				['#f3b7c0', '#cf8796'],
				['#c9e4e6', '#94bdc8']
			];
			range(Math.ceil(v.w / (row * 0.42)) + 1, (i) =>
				STREET.gable(
					g,
					i * row * 0.42 - 8,
					way(i * row * 0.42) - 6 * v.k,
					row * 0.42,
					row * (1.05 + ((i * 7) % 4) * 0.09),
					walls[i % 5],
					i + 2
				)
			);
			STREET.crowd(g, {
				y: (x) => way(x) - 2 * v.k,
				a: -8,
				b: v.w + 8,
				size: 0.5 * v.k,
				seed: 5,
				gap: 32
			});
			rail(g, v, way);
		},
		road: { tones: ['#6a5fa0', '#9a90c8', '#d0c8ec'], posts: false },
		front: {
			ground: ['#6a52b8', '#2c1c63', '#1e1249'],
			blades: ['#8a72cc', '#46319d', '#b7a2ea', '#2f1f6a']
		},
		petals: ['#ffffff', '#ffd36a', '#ff9ab8'],
		stem: '#46319d'
	},
	/* ---- five days on the trails ---- */
	trail: {
		side: 1,
		slope: 0.1,
		air: (g, v) =>
			air(g, v, {
				colors: ['#c6dc8c', '#d7e6a5', '#ecf3c6', '#fbfbe2'],
				light: ['#fffff0', '#fdffd0'],
				clouds: { light: '#ffffff', dark: '#d3e2ae', list: CLOUDS },
				flock: '#5f8a4c',
				at: [0.52, 0.34]
			}),
		far: (g, v) =>
			range2(g, v, {
				back: ['#9cc48c', '#b0d29a', '#c6e0ab', '#dbecbd'],
				tops: ['#2f6148', '#44804f', '#74a858', '#b5d47c'],
				snow: ['#cfe0b4', '#fffef0'],
				line: 0.2,
				fog: '#d9eab4',
				rough: 0.9
			}),
		low: {
			ground: ['#6fa456', '#4c8449', '#d5eb94'],
			trees: { tones: ['#21493a', '#2f6444', '#53904c'] }
		},
		meadow: ['#a3c85e', '#6a9c4c', '#477c46', '#eaf6a8'],
		trees: { kind: pine, tones: ['#1d4134', '#2a5a3e', '#467f48', '#86b356'] },
		/** Two rocks and a bush. */
		things(g, v, y) {
			for (const [u, t, r, n] of [
				[0.38, 22, 12, 3],
				[0.64, 30, 16, 6]
			])
				rock(g, v.w * u, y(v.w * u) + t, r * v.tall, n);
			bush(
				g,
				v.w * 0.5,
				y(v.w * 0.5) + 26,
				13 * v.tall,
				['#2a5a3e', '#3f7a46', '#6ca650', '#b2d468'],
				3
			);
		},
		road: { tones: ['#8f7048', '#c4a06c', '#ecd6a0'], kind: 'sand' },
		front: {
			ground: ['#3c6e43', '#2a5636', '#1b3d2a'],
			blades: ['#5f9a4c', '#2a5a38', '#a2c85c', '#1f4a30']
		},
		petals: ['#ffffff', '#ffe768', '#c79af0'],
		stem: '#3c6e43'
	},
	/* ---- a route of your own, with the pin where it ends ---- */
	route: {
		side: 1,
		slope: 0.06,
		air: (g, v) =>
			air(g, v, {
				colors: ['#f5c23e', '#f7c948', '#fbdd86', '#fff4cc'],
				light: ['#fffbe2', '#fff0b0'],
				clouds: { light: '#fff8e0', dark: '#f2cf72', list: CLOUDS },
				flock: '#8a6a1c',
				at: [0.16, 0.5]
			}),
		/** A hill with a pin on it, and the red line of the route up to it. */
		far(g, v) {
			const room = v.hz - v.sky;
			const wave = waves(5, [
				[10, 150],
				[4, 60]
			]);
			/** The hill with the pin: highest at two thirds of the width. */
			const y = (x) =>
				v.hz -
				10 -
				Math.min(room * 0.5, 84) * Math.exp(-(((x / v.w - 0.7) / 0.26) ** 2)) +
				wave(x) * 0.5;
			hill(g, {
				y: (x) => v.hz - 20 + wave(x + 60),
				colors: ['#c9c86a', '#a9b95c'],
				foot: v.hz + 10,
				edge: '#f2eaa0',
				deep: 50
			});
			hill(g, { y, colors: ['#9fc25c', '#6fa452'], foot: v.hz + 14, edge: '#e9f2a0', deep: 70 });
			// The route, as a red line that winds up to the pin.
			const top = [v.w * 0.7, y(v.w * 0.7)];
			/** A place on the line: `t` from the plain to the pin. */
			const at = (t) => {
				const wide = v.w * 0.2 * (1 - t) ** 1.1;
				const x = top[0] + Math.sin(t * 9.5 + 2.2) * wide - (1 - t) * v.w * 0.05;
				return [x, lerp(v.hz + 10, top[1] + 2, t)];
			};
			for (const [color, size] of [
				['#ffffff', 5.4],
				['#e23a2a', 3]
			]) {
				g.ctx.strokeStyle = color;
				g.ctx.lineWidth = size * v.tall;
				g.ctx.lineCap = g.ctx.lineJoin = 'round';
				g.ctx.beginPath();
				range(61, (i) => g.ctx.lineTo(...at(i / 60)));
				g.ctx.stroke();
			}
			stand(
				g,
				v,
				y,
				oak,
				['#2f6a44', '#478a4c', '#74ac52', '#b6d468'],
				[
					[0.56, 6, 20, 2],
					[0.84, 7, 23, 3],
					[0.9, 11, 27, 4],
					[0.44, 9, 21, 6]
				]
			);
			THINGS.pin(g, ...top, Math.min(66, room * 0.4) * v.tall);
		},
		low: {
			ground: ['#8cbc58', '#5f9a4c', '#e6f2a0'],
			crops: [
				[0.0, 0.2, '#ffdd58', '#e2b93a', -0.2],
				[0.28, 0.48, '#a8cf62', '#86b44e']
			],
			trees: {
				kind: oak,
				tones: ['#2f6a44', '#478a4c', '#74ac52', '#b6d468'],
				gap: 24,
				low: 13,
				high: 23
			}
		},
		meadow: ['#a8cf5e', '#6ba24e', '#3f7a46', '#f0f6a8'],
		trees: { kind: oak, tones: ['#22583f', '#357a48', '#62a24e', '#aed060'] },
		/** A village and two cows. */
		things(g, v, y) {
			village(g, v.w * 0.26, y(v.w * 0.26) + 2, 30 * v.tall, { roof: '#d9573c', dark: '#a53c2c' });
			herd(g, v, y, [
				[0.56, 24, 0.68, 1],
				[0.68, 31, 0.76, -1]
			]);
		},
		road: { tones: ['#5f6f66', '#8f9f90', '#c9d2b4'] },
		front: {
			ground: ['#3f6f4a', '#275a47', '#17463f'],
			blades: ['#5f9a50', '#2a6448', '#a4c85c', '#1d5042']
		},
		petals: ['#ffffff', '#ffe768', '#f2402e'],
		stem: '#3f6f4a'
	},
	/* ---- no event: the evening round from your own town ---- */
	fitness: {
		side: -1,
		slope: 0.05,
		air: (g, v) =>
			air(g, v, {
				colors: ['#ff6f4e', '#ff8059', '#ffb07c', '#ffe3b4'],
				light: ['#fff3cf', '#ffe0a0'],
				lines: '#ffe0bd',
				at: [0.24, 0.7],
				r: 34
			}),
		/** The towers of your town before the setting sun. */
		far(g, v) {
			THINGS.skyline(g, {
				y: v.hz + 6,
				low: 20,
				high: Math.min(92, (v.hz - v.sky) * 0.6),
				tones: ['#f2805c', '#d4563f', '#b8402f'],
				pane: ['#fff0b4', '#dd6a4c'],
				lit: 0.42,
				fog: '#ffb486',
				seed: 21,
				wide: 24
			});
		},
		low: {
			ground: ['#d8573a', '#b03a2a', '#ffb07a'],
			trees: {
				kind: oak,
				tones: ['#6a1c18', '#8f2c20', '#c4512f', '#f08a4c'],
				gap: 15,
				low: 16,
				high: 29
			}
		},
		meadow: ['#f08a4c', '#cf5a36', '#a03626', '#ffcf92'],
		trees: { kind: oak, tones: ['#5f1716', '#86281e', '#bd4a2c', '#ee8648'] },
		/** Two houses and a lamp. */
		things(g, v, y) {
			const hut = home('#ffe2b8', '#b9583f', '#6a211c', '#4a1414', '#ffdf7a');
			house(g, v.w * 0.16, y(v.w * 0.16) + 12, 26 * v.tall, hut);
			house(g, v.w * 0.36, y(v.w * 0.36) + 9, 20 * v.tall, hut);
			lamp(g, v.w * 0.62, y(v.w * 0.62) + 30, 58 * v.tall, '#4a1414');
		},
		road: { tones: ['#5f3c46', '#93626a', '#cf9a8c'], line: '#fff1dc' },
		front: {
			ground: ['#a8361f', '#8f2412', '#5b140a'],
			blades: ['#d4583a', '#7a1f14', '#f49a5c', '#5b140a']
		},
		petals: ['#ffd36a', '#fff1d8', '#ff9a7a'],
		stem: '#7a1f14'
	}
};

/* ---- what stands in a park or a street ---- */
/** A street lamp with two glass lights. */
function lamp(g, x, y, h, color = '#17453f') {
	const { ctx } = g;
	shadow(g, x, y, h * 0.14);
	ctx.fillStyle = color;
	ctx.fillRect(x - h * 0.014, y - h * 0.84, h * 0.028, h * 0.84);
	ctx.fillRect(x - h * 0.04, y - h * 0.07, h * 0.08, h * 0.07);
	ctx.fillRect(x - h * 0.15, y - h * 0.85, h * 0.3, h * 0.022);
	for (const way of [-1, 1]) {
		const lx = x + way * h * 0.14;
		ctx.fillStyle = glass('#fff3c0', 0.4);
		dot(ctx, lx, y - h * 0.92, h * 0.1);
		ctx.fillStyle = '#fff6d6';
		dot(ctx, lx, y - h * 0.92, h * 0.055);
		ctx.fillStyle = color;
		ctx.fillRect(lx - h * 0.04, y - h * 0.995, h * 0.08, h * 0.02);
	}
}
/** A wooden bench. */
function bench(g, x, y, s) {
	const { ctx } = g;
	shadow(g, x, y, s * 0.9);
	ctx.fillStyle = '#17453f';
	for (const px of [-0.66, 0.6]) ctx.fillRect(x + px * s, y - s * 0.44, s * 0.07, s * 0.44);
	for (const [py, color] of [
		[-0.9, '#d08a52'],
		[-0.72, '#b9733f'],
		[-0.46, '#e0a06a']
	]) {
		ctx.fillStyle = color;
		ctx.fillRect(x - s * 0.8, y + py * s, s * 1.6, s * 0.12);
	}
}
/** A mossy rock. */
function rock(g, x, y, r, seed) {
	mountain(g, {
		x,
		top: y - r,
		base: y + 1,
		left: r * 1.1,
		right: r * 1.2,
		seed,
		tones: ['#5d6a5c', '#7f8c74', '#a8b290', '#d3d9b4'],
		fog: '#86985c',
		mist: 0.3,
		steep: 0.45,
		rough: 0.8
	});
}
/** The barrier before the people beside a race, with colored boards on it. */
function rail(g, v, y) {
	const { ctx } = g;
	const [wide, high] = [62 * v.k, 26 * v.k];
	range(Math.ceil(v.w / wide) + 1, (i) => {
		const x = i * wide - 12 * v.k;
		const foot = y(x) + 2 * v.k;
		ctx.fillStyle = ['#e5402f', '#ffffff', '#1d8388', '#f6b53c'][i % 4];
		ctx.fillRect(x, foot - high, wide - 3 * v.k, high * 0.84);
		ctx.fillStyle = fade(g, foot - high, foot, [glass('#ffffff', 0.18), glass('#1c1030', 0.16)]);
		ctx.fillRect(x, foot - high, wide - 3 * v.k, high * 0.84);
		ctx.fillStyle = '#c9c2e0';
		ctx.fillRect(x - 2 * v.k, foot - high * 1.1, 2 * v.k, high * 1.14);
		ctx.fillRect(x - 2 * v.k, foot - high * 1.1, wide, 1.6 * v.k);
	});
}

/** What the painters of the cards and the seasons take from here. */
export const LANDPARTS = { plain, relief };
