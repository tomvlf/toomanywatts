// SPDX-License-Identifier: Apache-2.0
// The small round worlds on the records of the Train page. Each land is painted as a straight strip
// that ends where it began; round-world.js bends it around the play button. Only a worker uses this.
//
// A strip is `v.w` wide and its foot is at 200: the road lies at `v.road`, the sky ends at `v.top`, and you
// stand in the middle, so the ends meet at the bottom of the world.
import { KIT } from './scene-kit.js';
import { SHEETS } from './scene-sheets.js';
import { SHORES } from './scene-waters.js';
import { P } from './places.js';

const {
	TAU,
	bush,
	dice,
	dot,
	fade,
	field,
	flowers,
	glass,
	grass,
	hill,
	house,
	lerp,
	mist,
	mountain,
	oak,
	pine,
	poplar,
	range,
	road,
	shadow,
	sun,
	village
} = KIT;
const { art } = SHEETS;

/** A waving line that comes back to its start after `w`: [height, length] pairs. */
const rolling = (w, seed, parts) => {
	const roll = dice(seed);
	const own = parts.map(([high, long]) => [high, Math.max(1, Math.round(w / long)), roll() * TAU]);
	return (x) =>
		own.reduce((sum, [high, n, from]) => sum + high * Math.sin((x / w) * TAU * n + from), 0);
};
/** Paints something at `x`, and again at the other end of the strip when it passes the edge. */
const twice = (v, x, half, paint) => {
	paint(x);
	if (x < half) paint(x + v.w);
	if (x > v.w - half) paint(x - v.w);
};
/** How far `x` is from you, either way around. */
const far = (v, x) => Math.abs(x - v.w / 2);
/**
 * Divides things over the world, except around you. Each is [width, paint]; a longer way around shows
 * the list again.
 */
const around = (v, list, { free = 130, seed = 3, gap = 0 } = {}) => {
	const roll = dice(seed);
	const room = v.w - free * 2;
	const chosen = [];
	let used = 0;
	for (let i = 0; i < 60; i++) {
		const next = list[i % list.length];
		if (used + next[0] + gap > room) break;
		used += next[0] + gap;
		chosen.push(next);
	}
	const extra = (room - used) / Math.max(1, chosen.length);
	let x = v.w / 2 + free;
	chosen.forEach(([wide, paint], i) => {
		const own = wide + gap + extra;
		const at = (x + own * (0.5 + (roll() - 0.5) * 0.16)) % v.w;
		twice(v, at, wide, (px) => paint(px, i));
		x += own;
	});
};
/** A wood on a line: trees from far to near, lower behind you. */
const trees = (
	g,
	v,
	{ y, kind = pine, gap, low, high, tones, seed = 1, deep = 5, open = 0, some }
) => {
	const roll = dice(seed);
	const list = [];
	for (let x = 0; x < v.w; x += gap * (0.6 + roll() * 0.8)) {
		const [h, d, n] = [lerp(low, high, roll()), roll() * deep, Math.floor(roll() * 999)];
		if (far(v, x) < open || (some && !some(x))) continue;
		list.push([x, y(x) + d, h, n]);
	}
	list.sort((a, b) => a[1] - b[1]);
	for (const [x, py, h, n] of list)
		twice(v, x, h, (px) => kind(g, px, py, h, tones, ...(kind === pine ? [n] : [undefined, n])));
};
/** Mountains side by side, the lower ones first; none of them stands where the ends meet. */
const alps = (g, v, { foot, low, high, wide, seed, ...look }) => {
	const roll = dice(seed);
	const n = Math.max(4, Math.round(v.w / wide));
	const list = range(n, (i) => {
		const own = lerp(low, high, roll());
		return { x: ((i + 0.5 + (roll() - 0.5) * 0.3) / n) * v.w, own, i };
	});
	list.sort((a, b) => a.own - b.own);
	for (const { x, own, i } of list)
		twice(v, x, own * 1.3, (px) =>
			mountain(g, {
				x: px,
				top: foot - own,
				base: foot + 8,
				left: own * (0.95 + (i % 3) * 0.14),
				right: own * (1.16 - (i % 3) * 0.12),
				seed: seed + i * 5,
				...look
			})
		);
};
/** The air from the edge of the world to the land. */
const air = (g, v, foot, colors) => {
	g.ctx.fillStyle = fade(g, v.top, foot, colors);
	g.ctx.fillRect(-4, v.top - 4, v.w + 8, foot - v.top + 8);
};
/** The ground below a waving line, in the colors from light to dark with a bright edge. */
const ground = (g, v, y, [light, mid, dark, edge], deep = 60, seed = 3) =>
	hill(g, { y, colors: [light, mid, dark], foot: v.h + 4, edge, deep, seed, a: -4, b: v.w + 4 });
/** The road with its verge; grass grows on the far side of it. */
const way = (g, v, { tones, line, kind, blades }) => {
	grass(g, {
		y: () => v.road - 13 * v.k,
		low: 4,
		high: 11,
		colors: blades,
		count: v.w * 0.8,
		seed: 5,
		wide: 1.4
	});
	road(g, { y: () => v.road, k: v.k, tones, line, kind, a: -4, b: v.w + 4 });
};
const ASPHALT = { tones: ['#4d4a5c', '#6a6678', '#878394'], line: '#fff6e0', kind: 'asphalt' };
const GRAVEL = { tones: ['#b98a55', '#dcb47c', '#f2d6a4'], line: '#ffffff', kind: 'sand' };
/** The road of a bike and the path of a runner. */
const under = (v) => (v.pose === 'run' ? GRAVEL : ASPHALT);

/** Small houses with red roofs, in the light of the evening and of the day. */
const WARM = {
	wall: '#ffe9c9',
	side: '#c98d74',
	roof: '#c5493c',
	dark: '#8a2f35',
	pane: '#ffd76e'
};
const DAY = { wall: '#fff8e8', side: '#d8c3a4', roof: '#e0634a', dark: '#a8402f', pane: '#6f93a8' };

/** The water from a line to the foot of the strip, with waves and glints that go on around. */
const water = (g, v, top, colors, seed = 5) => {
	const { ctx } = g;
	ctx.fillStyle = fade(g, top, v.h, colors);
	ctx.fillRect(-4, top, v.w + 8, v.h - top + 4);
	const roll = dice(seed);
	range(Math.round(v.w * 0.55), () => {
		const t = roll() ** 0.8;
		const [x, y] = [roll() * v.w, lerp(top + 1, v.h - 5, t)];
		const long = (4 + 15 * t) * (0.5 + roll());
		ctx.fillStyle = glass(roll() > 0.42 ? '#ffffff' : colors.at(-1), 0.2 + roll() * 0.34);
		twice(v, x, long, (px) => dot(ctx, px, y, long / 2, 0.5 + t * 1.1));
	});
	ctx.fillStyle = glass('#ffffff', 0.55);
	ctx.fillRect(-4, top, v.w + 8, 1.2);
};
/** Shadows of the land on the water, straight under what stands there. */
const mirror = (g, v, top, color, high, seed) => {
	const roll = dice(seed);
	range(Math.round(v.w / 7), (i) => {
		const long = high * (0.3 + roll() * 0.7);
		g.ctx.fillStyle = fade(g, top, top + long, [glass(color, 0.5), glass(color, 0)]);
		g.ctx.fillRect(i * 7 - 1, top, 8, long);
	});
};
/** Two lines of buoys that show the way, in front of the boat and behind it. */
const buoys = (g, v) => {
	const n = Math.round(v.w / 120);
	range(n, (i) => {
		const x = ((i + 0.5) / n) * v.w;
		if (far(v, x) > 120)
			SHORES.buoy(g, x, v.road - 9, 7, i % 3 ? undefined : ['#d9a21c', '#ffd85a']);
	});
};

/** The light and the dark side of the clouds above each land. */
const CLOUDS = {
	hills: ['#fff6e2', '#f9c3a0'],
	outside: ['#ffffff', '#cbe4f5'],
	lake: ['#ffffff', '#d3caf2'],
	river: ['#ffffff', '#cdeae2']
};

/** Every land on a record: what it takes from the strip `v` and paints with the brush `g`. */
export const ROUNDLANDS = {
	/** A workout or a course on the road: mountains in the evening. */
	hills(g, v) {
		air(g, v, 150, ['#ef8a5e', '#ffb06a', '#ffd48c', '#fff0c4']);
		sun(g, v.w / 2 - 190, v.top + 52, 19, '#fffbe6', '#fff0b8');
		alps(g, v, {
			foot: 146,
			low: 66,
			high: 104,
			wide: 150,
			seed: 11,
			tones: ['#b8627a', '#cf7f7c', '#e8a083', '#f8c295'],
			snow: ['#e0a7a6', '#fff0de'],
			line: 0.28,
			fog: '#ffd9a4',
			mist: 0.85
		});
		alps(g, v, {
			foot: 154,
			low: 88,
			high: 134,
			wide: 250,
			seed: 24,
			tones: ['#4f2553', '#7d3a5e', '#c25f5b', '#f0935f'],
			snow: ['#d79aa8', '#fff6e6'],
			line: 0.34,
			fog: '#f8b57c',
			mist: 0.5
		});
		mist(g, 148, 22, '#ffd6a0', 0.6);
		const back = rolling(v.w, 4, [
			[6, 190],
			[3, 70]
		]);
		/** Where the nearest field begins. */
		const y = (x) => 146 + back(x);
		ground(g, v, y, ['#e79a50', '#c3713f', '#9c4f3b', '#ffcf80']);
		trees(g, v, {
			y: (x) => y(x) + 3,
			gap: 21,
			low: 20,
			high: 42,
			tones: ['#3a1b3c', '#5b2743', '#8c3f4a', '#c96a4e'],
			seed: 8,
			deep: 7,
			open: 40
		});
		/** Where the grass beside the road begins. */
		const low = (x) => 161 + back(x + 90) * 0.5;
		ground(g, v, low, ['#f6bd62', '#dc8f47', '#b9633c', '#ffe39a'], 40, 8);
		around(
			v,
			[
				[120, (x) => house(g, x, low(x) + 5, 30, { ...WARM, wide: 1.7 })],
				[
					90,
					(x) =>
						range(3, (i) =>
							pine(
								g,
								x + (i - 1) * 24,
								low(x) + 4 + (i % 2) * 3,
								62 - (i % 2) * 14,
								['#35183a', '#562542', '#8a3d4a', '#d0714f'],
								i + 3
							)
						)
				],
				[150, (x) => village(g, x, low(x) + 4, 46, WARM)],
				[
					110,
					(x) =>
						range(4, (i) =>
							poplar(
								g,
								x + (i - 1.5) * 17,
								low(x) + 4,
								56 + (i % 2) * 9,
								['#7a3a2c', '#a8562f', '#d98a3c', '#ffc861'],
								undefined,
								i + 2
							)
						)
				]
			],
			{ free: 120, gap: 46, seed: 5 }
		);
		way(g, v, { ...under(v), blades: ['#dc8f47', '#ffd27a', '#b9633c'] });
	},
	/** A start with the GPS: a fair day between fields and farms. */
	outside(g, v) {
		air(g, v, 152, ['#3f9be0', '#7cc2f0', '#bfe4f8', '#f0fbf6']);
		sun(g, v.w / 2 - 150, v.top + 36, 15, '#fffef0', '#fff6c4');
		const back = rolling(v.w, 7, [
			[11, 240],
			[4, 84]
		]);
		ground(g, v, (x) => 128 + back(x), ['#a5d7b4', '#86c69a', '#6fb588', '#d7f3d2']);
		/** Where the nearest field begins. */
		const y = (x) => 142 + back(x + 200) * 0.7;
		ground(g, v, y, ['#8fd074', '#62b25c', '#479a52', '#cdf09a']);
		for (const [i, colors] of [
			['#ffe066', '#e9bd3c'],
			['#b7e07c', '#8cc659'],
			['#f2cf7a', '#d9a94e'],
			['#9ad873', '#74bd57']
		].entries()) {
			const u0 = ((i + 0.16) / 4) * v.w;
			field(g, {
				y,
				u0,
				u1: u0 + v.w * 0.15,
				t0: 0.08,
				t1: 0.7,
				deep: 26,
				mid: u0 + v.w * 0.07,
				open: 0.25,
				colors,
				rows: 9,
				lean: 0.4,
				line: 1.2
			});
		}
		trees(g, v, {
			y: (x) => y(x) + 1,
			kind: oak,
			gap: 34,
			low: 20,
			high: 34,
			tones: ['#2b7049', '#3f8f50', '#67b457', '#a5d86a'],
			seed: 12,
			deep: 4,
			open: 60
		});
		/** Where the grass beside the road begins. */
		const low = (x) => 162 + back(x + 60) * 0.3;
		ground(g, v, low, ['#96d864', '#62b552', '#3f9a4c', '#d6f79a'], 40, 8);
		const oaks = ['#24684a', '#3b8c4c', '#68b653', '#b2e06c'];
		around(
			v,
			[
				[
					120,
					(x) => {
						shadow(g, x, low(x) + 5, 26);
						art(g, x, low(x) + 5, 0.86, P.mill('#c98a55', '#8a5638', '#fff6e2'));
					}
				],
				[
					120,
					(x) =>
						range(5, (i) =>
							poplar(
								g,
								x + (i - 2) * 17,
								low(x) + 4,
								60 + ((i * 7) % 5) * 4,
								['#256a49', '#3d8f4d', '#6cb955', '#b9e471'],
								undefined,
								i + 5
							)
						)
				],
				[
					90,
					(x) => {
						for (const [dx, s] of [
							[-22, 0.62],
							[20, -0.7]
						]) {
							shadow(g, x + dx, low(x) + 6, 16);
							art(g, x + dx, low(x) + 6, s, P.cow('#5a3b30'));
						}
					}
				],
				[150, (x) => village(g, x, low(x) + 4, 50, DAY)],
				[
					110,
					(x) => {
						oak(g, x - 22, low(x) + 3, 62, oaks, undefined, 4);
						oak(g, x + 26, low(x) + 6, 48, oaks, undefined, 9);
					}
				],
				[110, (x) => house(g, x - 20, low(x) + 5, 34, { ...DAY, wide: 1.9 })]
			],
			{ free: 105, gap: 22, seed: 4 }
		);
		const roll = dice(21);
		flowers(
			g,
			range(Math.round(v.w / 16), () => [roll() * v.w, v.road - 14 * v.k, 5 + roll() * 7]).filter(
				([x]) => far(v, x) > 30
			),
			{ petals: ['#ff6a4d', '#ffffff', '#ffd23f'], size: 2.4 }
		);
		way(g, v, { ...under(v), blades: ['#4aa04c', '#8fd163', '#2f8245'] });
	},
	/** A workout on the water: a cool lake between high mountains. */
	lake(g, v) {
		air(g, v, 142, ['#5f7fe0', '#9aa9f0', '#d9c6ee', '#ffe3d6']);
		sun(g, v.w / 2 - 230, v.top + 46, 19, '#fff8ea', '#ffe6cc');
		alps(g, v, {
			foot: 142,
			low: 60,
			high: 96,
			wide: 150,
			seed: 7,
			tones: ['#8f93dc', '#a5a5e6', '#c2b6ec', '#e0c8ec'],
			snow: ['#c5c0f0', '#fff6f4'],
			line: 0.3,
			fog: '#ecd2e6',
			mist: 0.85
		});
		alps(g, v, {
			foot: 150,
			low: 84,
			high: 128,
			wide: 240,
			seed: 31,
			tones: ['#2f3a86', '#4653a8', '#7772c8', '#c79bd0'],
			snow: ['#aeb2ec', '#fffaf6'],
			line: 0.42,
			fog: '#d0bce8',
			mist: 0.5
		});
		const back = rolling(v.w, 9, [
			[3, 150],
			[2, 60]
		]);
		/** Where the nearest field begins. */
		const y = (x) => 146 + back(x);
		ground(g, v, y, ['#4f7fa0', '#3a628e', '#2c4a7c', '#a3c8d8'], 24);
		trees(g, v, {
			y: (x) => y(x) + 3,
			gap: 12,
			low: 18,
			high: 40,
			tones: ['#1c2c66', '#274683', '#3d6a9a', '#78a5bd'],
			seed: 6,
			deep: 4
		});
		around(
			v,
			[
				[
					150,
					(x) =>
						house(g, x, 152, 26, {
							wall: '#f0c8b8',
							side: '#8a5f8c',
							roof: '#4a3f88',
							dark: '#2f2a68',
							pane: '#ffe08a',
							wide: 1.8
						})
				]
			],
			{ free: 210, gap: 330 }
		);
		water(g, v, 153, ['#b9c4f0', '#5f8bdc', '#2f60b8', '#23489a']);
		mirror(g, v, 154, '#27397f', 20, 4);
		buoys(g, v);
	},
	/** A row with the GPS: a river with green banks. */
	river(g, v) {
		air(g, v, 142, ['#58b9c8', '#9bdccb', '#d3f1d4', '#fbfbe2']);
		sun(g, v.w / 2 - 190, v.top + 36, 16, '#fffef0', '#fffbd2');
		const back = rolling(v.w, 5, [
			[10, 230],
			[4, 80]
		]);
		ground(g, v, (x) => 126 + back(x), ['#a8dcb0', '#8acca0', '#70b98e', '#dcf6cf']);
		/** Where the nearest field begins. */
		const y = (x) => 142 + back(x + 130) * 0.5;
		ground(g, v, y, ['#8fd074', '#62b25c', '#3f944e', '#cff29e'], 30);
		const oaks = ['#1f6650', '#2f8658', '#56ab5c', '#9ad26a'];
		trees(g, v, {
			y: (x) => y(x) + 2,
			kind: oak,
			gap: 30,
			low: 20,
			high: 36,
			tones: oaks,
			seed: 15,
			deep: 5
		});
		around(
			v,
			[
				[130, (x) => SHORES.boathouse(g, x - 20, 154, 34)],
				[130, (x) => SHORES.willow(g, x, 156, 74, Math.round(x) % 7)],
				[
					110,
					(x) => {
						shadow(g, x, 152, 24);
						art(g, x, 152, 0.8, P.mill('#c98a55', '#8a5638', '#fff6e2'));
					}
				],
				[130, (x) => village(g, x, 152, 46, DAY)],
				[
					120,
					(x) =>
						range(5, (i) =>
							poplar(
								g,
								x + (i - 2) * 16,
								153,
								56 + ((i * 7) % 5) * 4,
								['#256a49', '#3d8f4d', '#6cb955', '#b9e471'],
								undefined,
								i + 5
							)
						)
				]
			],
			{ free: 170, gap: 18, seed: 9 }
		);
		const roll = dice(8);
		range(Math.round(v.w / 90), () => {
			const x = roll() * v.w;
			if (far(v, x) > 190) bush(g, x, 156, 8 + roll() * 6, oaks, Math.round(x));
		});
		water(g, v, 155, ['#bfe8d2', '#5cb7ac', '#2b8a90', '#17666f']);
		mirror(g, v, 156, '#1f6650', 16, 4);
		buoys(g, v);
	}
};
/** How things are divided over a round world; the room uses it too. */
export const ROUND = { around, CLOUDS };
