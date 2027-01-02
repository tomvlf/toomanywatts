// SPDX-License-Identifier: Apache-2.0
// What you see through the round window of the Athlete room: a pass for the cyclist, a city park for
// the runner, the sea for the swimmer and a mountain lake for the rower. Every view is drawn in a
// circle of 190 around [0, 0]; the sun stands on the left, like the light on the person inside.
import { D } from './draw.js';
import { P } from './places.js';
import { L } from './lands.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';

const { fill, line, n, at, id, dice } = D;
const { range, cloud, birds, pines, trees, group, poly, box } = P;
const R = 196;

/** Colours that run from one side to the other; gives the fill and adds its definition to `defs`. */
export const gradient = (defs, stops, [x1, y1, x2, y2] = [0, 0, 0, 1], units = '') => {
	const name = id('tone');
	defs.push(
		`<linearGradient id="${name}" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${units ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`
	);
	return `url(#${name})`;
};

/** A morning in green for the man and an evening in violet for the woman. */
const LIGHT = {
	man: {
		sky: ['#62b7d2', '#a9dde3', '#fff0d2'],
		sun: '#fffbe6',
		glow: '#ffe9b0',
		cloud: ['#ffffff', '#cfe9ee'],
		haze: ['#b9dbe2', '#aed3dc', '#a2c9d5', '#98c0ce'],
		rock: ['#a5cbd4', '#93bdca', '#74a2b4', '#64929f'],
		snow: ['#ffffff', '#cfe2ec'],
		mist: '#f6f6e6',
		far: ['#9fcfae', '#7db79a'],
		mid: ['#86c08a', '#58a07f'],
		near: ['#63ad78', '#2f7f67'],
		pine: ['#3d8a73', '#5ba888', '#1f5f54', '#378271'],
		leaf: ['#4d9a6c', '#86c27a', '#2c6f58', '#58a566'],
		road: ['#f5f1ea', '#c4cfc6'],
		sea: ['#bfe6e6', '#58b2c4', '#1f7f9c'],
		town: ['#a9cfd8', '#8fbcc9', '#7fb0bd', '#6397a8'],
		glass: '#ffeec2',
		wood: ['#d9b48a', '#a97b55', '#7d5738'],
		ink: '#12404a'
	},
	woman: {
		sky: ['#8579dc', '#cdb2ec', '#ffdcc2'],
		sun: '#fff4dc',
		glow: '#ffcf9f',
		cloud: ['#fff6f8', '#dcc8f0'],
		haze: ['#cdbbee', '#c2afe8', '#b7a3e1', '#ad98d9'],
		rock: ['#b5a2e4', '#a390d9', '#8774c6', '#7664b4'],
		snow: ['#fffaf8', '#d9cbf2'],
		mist: '#ffe6d6',
		far: ['#b1a3dd', '#9385cf'],
		mid: ['#9a8cd6', '#7264bd'],
		near: ['#7c6ec8', '#4b3e98'],
		pine: ['#6456b4', '#8476cc', '#3a2d80', '#5d4fab'],
		leaf: ['#7767c2', '#a695de', '#483a92', '#7d6dc6'],
		road: ['#fbf1f3', '#bcaee2'],
		sea: ['#f0d5e2', '#9b8bdb', '#5548a8'],
		town: ['#bcaae8', '#a794dd', '#9481d0', '#7967ba'],
		glass: '#ffe3ae',
		wood: ['#dcb39a', '#a77c78', '#735067'],
		ink: '#2c1c66'
	}
};

/** The view for a sport. `defs` collects the gradients. */
export const view = (sport, who, defs) => {
	const C = LIGHT[who];
	const roll = dice({ ride: 4, run: 9, swim: 5, row: 8 }[sport]);
	/** A tone that this drawing keeps for itself. */
	const tone = (stops, line, units) => gradient(defs, stops, line, units);
	/** Two colours from a height to another. */
	const down = (a, b, y0, y1) =>
		tone(
			[
				[0, a],
				[1, b]
			],
			[0, y0, 0, y1],
			'px'
		);
	/** A rounded hill with light along its top. */
	const hill = (y, [a, b], y0, y1 = y0 + 120) =>
		fill(L.under(y, -R, R, R), down(a, b, y0, y1)) +
		line(
			L.under(y, -R, R, R)
				.replace(/^M[^L]*L/, 'M')
				.replace(/V.*$/, ''),
			'#fff',
			1.3,
			'opacity=".22"'
		);
	/** The sky with the sun and its glow. */
	const sky = (low) => {
		const glow = id('glow');
		defs.push(
			`<radialGradient id="${glow}"><stop offset="0" stop-color="${C.glow}" stop-opacity=".95"/><stop offset=".4" stop-color="${C.glow}" stop-opacity=".4"/><stop offset="1" stop-color="${C.glow}" stop-opacity="0"/></radialGradient>`
		);
		return (
			`<rect x="${-R}" y="${-R}" width="${2 * R}" height="${2 * R}" fill="${tone(
				C.sky.map((c, i) => [i / 2, c]),
				[0, -R, 0, low],
				'px'
			)}"/>` +
			`<circle cx="-108" cy="-84" r="150" fill="url(#${glow})"/><circle cx="-108" cy="-84" r="23" fill="${C.sun}"/>` +
			[
				[-62, -128, 1.05],
				[56, -112, 1.35],
				[112, -66, 0.9],
				[-182, -42, 0.95]
			]
				.map(([x, y, s]) => cloud(x, y, s, down(C.cloud[0], C.cloud[1], y - 20 * s, y)))
				.join('') +
			birds(
				[
					[70, -62],
					[82, -69],
					[86, -58]
				],
				C.rock[3],
				1.1
			)
		);
	};
	/** A mountain of rock with snow on it. */
	const peak = (x, y, base, left, right, seed, tones = C.rock, snow = C.snow, cap = 0.36) =>
		L.peak({ x, y, base, left, right, seed, tones, snow, cap });
	/** Light that hangs low between the land behind and the land in front. */
	const mist = (y, high, strong = 0.8) =>
		`<rect x="${-R}" y="${n(y - high)}" width="${2 * R}" height="${n(high)}" fill="${tone([
			[0, C.mist, 0.01],
			[1, C.mist, strong]
		])}"/>`;
	/** Places on a strip of land under y(x), from far to near. */
	const spread = (count, y, low, size, clear = () => true) =>
		range(count, () => {
			const x = -R + roll() * 2 * R;
			const d = roll() * low;
			return [x, y(x) + d, size * (0.8 + roll() * 0.5) * (1 + d / 90)];
		})
			.filter(clear)
			.sort((a, b) => a[1] - b[1]);
	/** Short strokes of light on the water under the sun and some further away. */
	const glitter = (top, low, x = -108) =>
		line(
			range(70, (i) => {
				const t = (i / 70) ** 1.5;
				const y = top + 2 + t * (low - top);
				const wide = 12 + t * 46;
				return `M${n(x + (roll() - 0.5) * wide)} ${n(y)}h${n(3 + t * 13 * roll())}`;
			}).join(''),
			C.sun,
			1.5,
			'opacity=".85"'
		) +
		line(
			range(46, () => {
				const t = roll();
				return `M${n(-R + roll() * 2 * R)} ${n(top + 4 + t * t * (low - top))}h${n(6 + t * 24)}`;
			}).join(''),
			'#fff',
			1.1,
			'opacity=".35"'
		);
	/** One roll of water in front of another, lit along its top. */
	const wave = (y, amp, long, off, a, b, strong = 1) => {
		/** How high the mist is at each place. */
		const top = (x) =>
			y + amp * Math.sin(x / long + off) + amp * 0.4 * Math.sin(x / long / 0.43 + off * 2);
		return `<g opacity="${strong}">${fill(L.under(top, -R, R, R), down(a, b, y - amp, y + 70))}</g>${line(
			L.under(top, -R, R, R)
				.replace(/^M[^L]*L/, 'M')
				.replace(/V.*$/, ''),
			'#fff',
			1.4,
			'opacity=".4"'
		)}`;
	};
	/** A jetty of planks on posts, from the water on the right to right in front of you. */
	const jetty = (top) => {
		/** A point on it: u from left to right, t from far to near. */
		const p = (u, t) => {
			const e = t ** 1.9;
			return [104 - 26 * e + (u - 0.5) * (26 + 150 * e), top + (R - top) * e];
		};
		const posts = range(5, (i) => 0.06 + i * 0.2);
		return (
			fill(
				`M${at(p(0, 0))}L${at(p(0, 1))}l0 30L${at([p(1, 1)[0], p(1, 1)[1] + 30])}L${at(p(1, 1))}L${at(p(1, 0))}z`,
				C.ink,
				'opacity=".28" transform="translate(-7 9)"'
			) +
			posts
				.map((t) =>
					[0, 1]
						.map((u) => {
							const [x, y] = p(u, t);
							const s = 3 + 9 * t ** 1.9;
							return `<rect x="${n(x - s / 2)}" y="${n(y)}" width="${n(s)}" height="${n(s * 3.4)}" rx="${n(s * 0.2)}" fill="${C.wood[2]}"/>`;
						})
						.join('')
				)
				.join('') +
			range(20, (i) => {
				const [a, b] = [i / 20, (i + 0.94) / 20];
				return fill(
					poly([p(0, a), p(1, a), p(1, b), p(0, b)]),
					i % 3 === 1 ? C.wood[0] : down(C.wood[0], C.wood[1], top - 70, R + 30)
				);
			}).join('') +
			line(
				`M${at(p(0, 0))}${range(12, (i) => `L${at(p(0, (i + 1) / 12))}`).join('')}`,
				'#fff',
				1.4,
				'opacity=".55"'
			) +
			posts
				.slice(0, 4)
				.map((t) =>
					[0, 1]
						.map((u) => {
							const [x, y] = p(u, t);
							const s = 3 + 9 * t ** 1.9;
							return `<rect x="${n(x - s / 2)}" y="${n(y - s * 2)}" width="${n(s)}" height="${n(s * 2.1)}" rx="${n(s * 0.25)}" fill="${C.wood[1]}"/><rect x="${n(x - s / 2)}" y="${n(y - s * 2)}" width="${n(s * 0.4)}" height="${n(s * 2.1)}" rx="${n(s * 0.2)}" fill="${C.wood[0]}"/>`;
						})
						.join('')
				)
				.join('')
		);
	};

	/** The cyclist's view: a pass with hairpins. */
	const ride = () => {
		const [w1, w2, w3] = [
			L.waves(4, [
				[7, 60],
				[3, 23]
			]),
			L.waves(12, [
				[9, 70],
				[3, 27]
			]),
			L.waves(21, [
				[7, 82],
				[3, 33]
			])
		];
		const [y1, y2, y3] = [(x) => 44 + w1(x), (x) => 82 + w2(x), (x) => 138 + w3(x)];
		const road = L.way(
			[
				[0.98, 0.74],
				[0.5, 0.6],
				[0.2, 0.47],
				[0.36, 0.36],
				[0.74, 0.29],
				[0.86, 0.21],
				[0.62, 0.14],
				[0.42, 0.07],
				[0.46, 0.0],
				[0.6, -0.07],
				[0.55, -0.12]
			].map(([a, b]) => [a * 190, 72 + b * 175]),
			90
		).map((p, i) => ({ ...p, w: 15 * (1 - i / 89) ** 1.5 + 1.7 }));
		/** Whether a tree stands free of the road. */
		const clear = ([x, y, h]) =>
			road.every(
				(p) => Math.abs(p.x - x) > p.w + h * 0.24 || p.y - y > h * 1.05 || y - p.y > 9 + p.w
			);
		/** One rider on the road, seen from the side and small. */
		const rider = (i, color) => {
			const { x, y, w } = road[i];
			const s = 0.3 + w * 0.052;
			return group(
				x,
				y,
				s,
				`<ellipse cx="2" cy="1" rx="15" ry="2.400" fill="${C.ink}" opacity=".25"/>` +
					line(
						'M-8 -6m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M10 -6m-6 0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0',
						C.ink,
						1.6
					) +
					line('M-8 -6L-3 -14H7L10 -6M7 -14L1 -6L-3 -14', '#f0533f', 1.7) +
					line('M-3 -17L2 -12L1 -5', C.ink, 3) +
					line('M-3 -18L5 -24', color, 6.4) +
					line('M5 -24L9 -16', '#f6c9a4', 2.4) +
					`<circle cx="8.500" cy="-28.500" r="3.700" fill="#fff"/>`
			);
		};
		/** A small house with a roof. */
		const house = (x, y, s, roof) =>
			group(
				x,
				y,
				s,
				fill('M-9 0V-9H3V0z', '#fff8ec') +
					fill('M3 0V-9L9 -10.500V-1.500z', C.cloud[1]) +
					fill('M-11 -8.500L-5 -16H6L10.500 -9.800L3 -8.500z', roof) +
					fill('M-6 -2.500V-6H-3.500V-2.500zM-1.500 -2.500V-6H1V-2.500z', C.ink, 'opacity=".55"')
			);
		return (
			sky(50) +
			peak(-26, -8, 66, 120, 130, 9, C.haze, C.haze.slice(0, 2), 0) +
			peak(40, 2, 66, 110, 150, 31, C.haze, C.haze.slice(0, 2), 0) +
			peak(-122, -26, 74, 116, 112, 5) +
			peak(132, -48, 74, 124, 116, 12) +
			mist(62, 62) +
			hill(y1, C.far, 34, 100) +
			pines(spread(80, y1, 20, 11, clear), C.pine[0], C.pine[1]) +
			hill(y2, C.mid, 70, 150) +
			house(-150, y2(-150) + 10, 1, '#e0714f') +
			house(-128, y2(-128) + 14, 1.15, '#c95a44') +
			group(
				-108,
				y2(-108) + 10,
				1.1,
				fill('M-4 0V-20H4V0z', '#fff8ec') +
					fill('M1.500 0V-20H4V0z', C.cloud[1]) +
					fill('M-5 -19.500L0 -33L5 -19.500z', '#c95a44') +
					`<circle cx="-.5" cy="-14" r="1.700" fill="${C.ink}" opacity=".6"/>`
			) +
			house(-88, y2(-88) + 17, 1.1, '#e0714f') +
			pines(
				spread(
					46,
					y2,
					44,
					17,
					(t) => clear(t) && !(t[0] > -172 && t[0] < -72 && t[1] < y2(t[0]) + 26)
				),
				C.pine[2],
				C.pine[3]
			) +
			hill(y3, C.near, 126, 196) +
			fill(
				L.ribbon(
					road.map((p) => ({ ...p, y: p.y + 2.6 })),
					1.2,
					0.5
				),
				C.road[1]
			) +
			fill(L.ribbon(road, 1, 0.5), C.road[0]) +
			fill(
				range(13, (i) =>
					L.ribbon(
						road.slice(i * 5 + 1, i * 5 + 4).map((p) => ({ ...p, w: p.w * 0.07 + 0.25 })),
						1,
						0.6
					)
				).join(''),
				C.rock[2]
			) +
			rider(58, '#4aa3c9') +
			rider(37, '#e5533d') +
			rider(32, '#f2a93b') +
			P.grass(
				spread(60, y3, 46, 8, clear).map(([x, y, s]) => [x, y, s]),
				C.near[1]
			) +
			fill(
				spread(70, (x) => y3(x) + 5, 44, 1.5, clear)
					.map(
						([x, y, s]) =>
							`M${n(x - s)} ${n(y)}a${n(s)} ${n(s)} 0 1 0 ${n(2 * s)} 0a${n(s)} ${n(s)} 0 1 0 ${n(-2 * s)} 0z`
					)
					.join(''),
				'#fff6df',
				'opacity=".9"'
			) +
			pines(
				[
					[-176, 168, 92],
					[-148, 184, 74],
					[-118, 192, 56],
					[172, 196, 62]
				],
				C.pine[2],
				C.pine[3]
			)
		);
	};

	/** The runner's view: a park in a town. */
	const run = () => {
		/** A row of buildings along the park; the sides away from the sun are darker. */
		const row = (y, count, low, high, [light, dark], windows) => {
			const wide = (2 * R) / count;
			return range(count, (i) => {
				const x = -R + i * wide;
				const w = wide * (0.84 + roll() * 0.3);
				const h = low + roll() * (high - low);
				const top = y - h;
				const roof = roll();
				const panes = windows
					? range(Math.floor(h / 8) - 1, (f) =>
							range(Math.floor((w * 0.62) / 5), (c) =>
								roll() < 0.72 ? box(x + 2.4 + c * 5, top + 5 + f * 8, 2.5, 4) : ''
							).join('')
						).join('')
					: '';
				return (
					fill(box(x, top, w, h), down(light, C.mist, top, y + 30)) +
					fill(box(x + w * 0.66, top, w * 0.34, h), dark, 'opacity=".75"') +
					(roof < 0.3
						? fill(box(x + w * 0.2, top - 6, w * 0.4, 6), dark)
						: roof < 0.45
							? fill(
									`M${n(x)} ${n(top)}L${n(x + w / 2)} ${n(top - 16)}L${n(x + w)} ${n(top)}z`,
									light
								) +
								fill(
									`M${n(x + w / 2)} ${n(top - 16)}L${n(x + w)} ${n(top)}H${n(x + w * 0.66)}z`,
									dark
								)
							: '') +
					fill(panes, C.glass, 'opacity=".9"')
				);
			}).join('');
		};
		const [w2, w3] = [
			L.waves(12, [
				[3, 70],
				[1.5, 27]
			]),
			L.waves(21, [
				[6, 82],
				[2, 33]
			])
		];
		const [y2, y3] = [(x) => 62 + w2(x), (x) => 146 + w3(x)];
		const path = L.way(
			[
				[0.96, 0.98],
				[0.62, 0.72],
				[0.34, 0.54],
				[0.42, 0.38],
				[0.72, 0.28],
				[0.74, 0.18],
				[0.42, 0.11],
				[0.1, 0.07]
			].map(([a, b]) => [a * 190, 55 + b * 140]),
			80
		).map((p, i) => ({ ...p, w: 19 * (1 - i / 79) ** 1.4 + 2.2 }));
		/** Whether a tree stands free of the path. */
		const clear = ([x, y, h]) =>
			path.every(
				(p) => Math.abs(p.x - x) > p.w + h * 0.3 || p.y - y > h * 1.02 || y - p.y > 8 + p.w
			) && ((x + 118) / 96) ** 2 + ((y - 104) / 24) ** 2 > 1.1;
		/** Somebody else who is out for a run. */
		const runner = (i, shirt, legs) => {
			const { x, y, w } = path[i];
			const s = 0.28 + w * 0.05;
			return group(
				x,
				y,
				s,
				`<ellipse cx="1" cy="1" rx="11" ry="2" fill="${C.ink}" opacity=".25"/>` +
					line('M0 -19L-5 -11L-12 -8', '#e8b48c', 3) +
					line('M0 -19L6 -12L4 -1.500L7 -1', '#f6c9a4', 3) +
					line('M0 -20L-3 -14M0 -20L4 -15', legs, 4.6) +
					line('M0 -21L2 -31', shirt, 6.6) +
					line('M2 -32L-4 -28L-6 -24M2 -32L7 -27L11 -30', '#f6c9a4', 2.3) +
					`<circle cx="4" cy="-38" r="3.700" fill="#f6c9a4"/><path d="M.3 -38.500A3.800 3.800 0 0 1 7.800 -39.500z" fill="${legs}"/>`
			);
		};
		/** A street lamp. */
		const lamp = (x, y, s) =>
			group(
				x,
				y,
				s,
				line('M0 0V-34', C.ink, 1.7) +
					line('M-2.500 0H2.500', C.ink, 2.4) +
					fill('M-3.600 -34H3.600L2.400 -42H-2.400z', C.glass) +
					fill('M-4.200 -42L0 -46L4.200 -42z', C.ink)
			);
		/** A park bench. */
		const bench = (x, y, s) =>
			group(
				x,
				y,
				s,
				`<ellipse cx="2" cy="1" rx="23" ry="2.600" fill="${C.ink}" opacity=".22"/>` +
					line('M-16 0V-9M16 0V-9', C.ink, 2.2) +
					line('M-19 -9.500H19', C.wood[1], 3.4) +
					line('M-19 -15H19M-19 -19.500H19', C.wood[0], 3) +
					line('M-16 -9V-21M16 -9V-21', C.ink, 1.8)
			);
		/** One tall tree close by. */
		const tall = (x, y, h) => trees([[x, y, h]], C.leaf[2], C.leaf[3], C.ink);
		return (
			sky(60) +
			row(64, 17, 46, 104, [C.haze[0], C.haze[2]], false) +
			mist(66, 90, 0.6) +
			row(66, 13, 38, 92, [C.town[0], C.town[2]], true) +
			group(
				118,
				66,
				1,
				fill('M-8 0V-104L0 -116L8 -104V0z', C.town[1]) +
					fill('M2 0V-113L8 -104V0z', C.town[3], 'opacity=".8"') +
					line('M0 -116V-138', C.town[3], 1.6) +
					fill(range(11, (i) => box(-5.5, -98 + i * 8.5, 5, 4)).join(''), C.glass)
			) +
			mist(70, 50, 0.7) +
			trees(
				range(44, (i) => [-R + i * 9 + roll() * 5, 68 + roll() * 4, 22 + roll() * 12]),
				C.leaf[0],
				C.leaf[1],
				C.leaf[2]
			) +
			hill(y2, C.far, 58, 110) +
			trees(
				spread(13, (x) => y2(x) + 6, 16, 30, clear),
				C.leaf[0],
				C.leaf[1],
				C.ink
			) +
			hill((x) => 96 + w3(x + 60) * 0.6, C.mid, 88, 170) +
			`<ellipse cx="-118" cy="106" rx="92" ry="20" fill="${C.road[1]}"/><ellipse cx="-118" cy="104" rx="90" ry="18.500" fill="${down(C.sea[0], C.sea[1], 86, 122)}"/>` +
			line(
				'M-176 100h34M-150 107h52M-98 99h40M-120 114h36M-76 108h22',
				'#fff',
				1.4,
				'opacity=".7"'
			) +
			[-132, -98]
				.map((x, i) =>
					group(
						x,
						105 + i * 6,
						0.8,
						fill(
							'M-8 0C-9 -4 -4 -5 0 -4.500L3 -5C2 -10 7 -11 7 -8L10 -7L7 -6C7 -2 5 0 2 0z',
							'#fffaf0'
						) + line('M-10 1.800H9', '#fff', 1, 'opacity=".8"')
					)
				)
				.join('') +
			hill(y3, C.near, 130, 196) +
			fill(
				L.ribbon(
					path.map((p) => ({ ...p, y: p.y + 2.4 })),
					1.14,
					0.5
				),
				C.near[1],
				'opacity=".55"'
			) +
			fill(L.ribbon(path, 1, 0.5), down('#fdf3e2', C.road[0], 60, 190)) +
			lamp(66, 82, 0.72) +
			lamp(168, 103, 0.95) +
			lamp(36, 126, 1.25) +
			runner(52, '#e5533d', C.ink) +
			runner(30, '#f2a93b', C.leaf[2]) +
			runner(22, '#4aa3c9', C.ink) +
			bench(-104, 158, 1.5) +
			P.grass(spread(70, y3, 44, 8, clear), C.near[1]) +
			fill(
				spread(70, (x) => y3(x) + 5, 42, 1.5, clear)
					.map(
						([x, y, s]) =>
							`M${n(x - s)} ${n(y)}a${n(s)} ${n(s)} 0 1 0 ${n(2 * s)} 0a${n(s)} ${n(s)} 0 1 0 ${n(-2 * s)} 0z`
					)
					.join(''),
				'#fff6df',
				'opacity=".9"'
			) +
			tall(-180, 176, 62) +
			tall(-156, 190, 48) +
			tall(184, 158, 92)
		);
	};

	/** Water from the horizon down to you. */
	const water = (top) =>
		`<rect x="${-R}" y="${top}" width="${2 * R}" height="${R - top + 4}" fill="${tone(
			C.sea.map((c, i) => [[0, 0.3, 1][i], c]),
			[0, top, 0, R],
			'px'
		)}"/>`;
	/** The swimmer's view: the sea with a lighthouse. */
	const swim = () => {
		/** A buoy on the waves. */
		const buoy = (x, y, s) =>
			group(
				x,
				y,
				s,
				`<ellipse cx="0" cy="1.500" rx="11" ry="2.600" fill="#fff" opacity=".65"/>` +
					fill('M-7 1C-8 -7 -5 -13 0 -13S8 -7 7 1z', '#f2703f') +
					fill('M2 1C4 -5 3 -11 0 -13C5 -13 8 -7 7 1z', '#c94c2b') +
					line('M-4.600 -5C-4 -9 -3 -10.500 -1.800 -11', '#ffb48c', 1.6)
			);
		return (
			sky(24) +
			peak(-128, -8, 28, 70, 92, 5, C.haze, C.haze.slice(0, 2), 0) +
			peak(-66, 6, 28, 50, 66, 17, C.haze, C.haze.slice(0, 2), 0) +
			water(24) +
			mist(40, 20, 0.35) +
			glitter(24, 150) +
			group(132, 32, 1.15, WATERS.lighthouse(C.rock[3])) +
			line('M92 36h22M104 40h56M150 36h26', '#fff', 1.6, 'opacity=".7"') +
			group(66, 32, 0.75, WATERS.sail(C.ink, '#fffaf0', C.cloud[1])) +
			group(-76, 34, 0.9, WATERS.sail(C.ink, '#fffaf0', '#f2a93b')) +
			group(-134, 56, 2.3, WATERS.sail('#c95a44', '#fffdf6', C.cloud[1])) +
			line('M-164 62h58M-150 66h36', '#fff', 1.5, 'opacity=".6"') +
			wave(74, 3, 26, 1, C.sea[1], C.sea[2], 0.55) +
			buoy(-58, 84, 0.7) +
			buoy(56, 76, 0.55) +
			wave(106, 5, 34, 3, C.sea[1], C.sea[2], 0.6) +
			buoy(-104, 122, 1.15) +
			jetty(70) +
			wave(150, 7, 42, 5.2, C.sea[1], C.sea[2], 0.7) +
			buoy(-148, 172, 1.8) +
			line('M-120 168h30M-80 178h44M-30 170h20', '#fff', 1.6, 'opacity=".45"')
		);
	};
	/** The rower's view: a lake in the mountains. */
	const row = () => {
		const g = 34;
		/** The mountains behind the lake, used again upside down in the water. */
		const land = () =>
			peak(-10, -22, g + 4, 110, 120, 31, C.haze, C.haze.slice(0, 2), 0) +
			peak(-116, -64, g + 4, 122, 116, 5) +
			peak(128, -52, g + 4, 126, 120, 12) +
			mist(g + 2, 46, 0.7) +
			fill(
				L.under((x) => g - 13 - 9 * Math.cos(x / 60), -R, R, g + 2),
				C.far[1]
			);
		const wood = pines(
			range(56, (i) => [
				-R + i * 7.1 + roll() * 5,
				g + 3,
				15 + roll() * 17 + 8 * Math.cos((i * 7.1 - R) / 60)
			]),
			C.pine[0],
			C.pine[1]
		);
		const cut = id('lake');
		defs.push(
			`<clipPath id="${cut}"><rect x="${-R}" y="${g + 2}" width="${2 * R}" height="200"/></clipPath>`
		);
		const club =
			fill('M-30 0V-19H18V0z', '#c95a44') +
			fill('M18 0V-19L30 -21V-3z', '#97402f') +
			fill('M-34 -18L-24 -35H20L33 -20L18 -18z', '#fff8ec') +
			fill('M20 -35L33 -20L18 -18L10 -35z', C.cloud[1]) +
			fill('M-25 0V-13H-9V0zM-4 0V-13H12V0z', C.ink, 'opacity=".75"') +
			line('M-25 -4H-9M-4 -4H12M-25 -8H-9M-4 -8H12', '#fff8ec', 1.2);
		return (
			sky(g) +
			land() +
			wood +
			water(g + 2) +
			`<g clip-path="url(#${cut})"><g transform="translate(0 ${n(2 * g + 4)}) scale(1 -1)" opacity=".34">${land()}${wood}</g></g>` +
			`<g clip-path="url(#${cut})"><rect x="${-R}" y="${g}" width="${2 * R}" height="170" fill="${tone(
				[
					[0, C.sea[1], 0.1],
					[1, C.sea[2], 0.85]
				]
			)}"/></g>` +
			group(-134, g + 8, 1.15, club) +
			line('M-178 44h98', C.wood[2], 3) +
			line(`M${-R} ${g + 3}H${R}`, '#fff', 1.6, 'opacity=".65"') +
			glitter(g + 8, 150, -70) +
			`<g fill="#f2a93b">${range(13, (i) => {
				const t = (i / 12) ** 1.7;
				return `<circle cx="${n(22 - t * 30)}" cy="${n(g + 9 + t * 120)}" r="${n(0.9 + t * 3.4)}"/><circle cx="${n(56 + t * 10)}" cy="${n(g + 9 + t * 120)}" r="${n(0.9 + t * 3.4)}"/>`;
			}).join('')}</g>` +
			line('M-196 100h80M-60 104h40M-150 108h60', '#fff', 1.5, 'opacity=".55"') +
			wave(108, 2.6, 40, 1, C.sea[1], C.sea[2], 0.5) +
			group(-146, 131, 0.66, W.rower('catch', 'gold', { long: 520 })) +
			jetty(78) +
			wave(160, 4, 52, 4, C.sea[1], C.sea[2], 0.6) +
			fill(
				range(26, (i) => {
					const x = -194 + i * 3.4 + roll() * 3;
					const h = 34 + roll() * 46 - i * 0.9;
					return `M${n(x)} 196Q${n(x + 2)} ${n(196 - h * 0.6)} ${n(x + 9 * (roll() - 0.3))} ${n(196 - h)}Q${n(x + 4)} ${n(196 - h * 0.5)} ${n(x + 4)} 196z`;
				}).join(''),
				C.pine[2]
			)
		);
	};
	return { ride, run, swim, row }[sport]();
};
