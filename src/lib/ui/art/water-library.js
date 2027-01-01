// SPDX-License-Identifier: Apache-2.0
// The Library on the water: how hard is a place, how long is how far you are along its water. Where a
// ride has a road, a swim or a row has the line of the water: flat for easy, a swell for medium and a
// wave to climb for hard and all out. Same questions and answers as LIBRARY.
// Copied from docs/prototypes/home/../water/library.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
export const WATERLIB = (() => {
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, poplars, trees, group, circle, poly, clamp } = P;
	const { leaf, inside, dot } = F;

	/** The water line of a place: the road of the app, calmer where a boat or a body lies across waves. */
	const surface = (kind, { w, y }) => {
		if (kind !== 'medium') return y;
		const mid = (y(0) + y(w / 2) + y(w)) / 3;
		return (x) => mid + (y(x) - mid) * 0.42;
	};
	/** Everything under a line over the whole width. */
	const sheet = (y, { w, h }, color, more = '') =>
		fill(L.under(y, -10, w + 10, h + 10), color, more);
	/** A color that runs down from the water line to the ground. */
	const deep = (y, f, list, more = '') => {
		const name = D.id('deep');
		const top = Math.min(...range(9, (i) => y((f.w * i) / 8)));
		return `<linearGradient id="${name}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n(top)}" y2="${n(f.foot + 4)}">${list
			.map((c, i) => `<stop offset="${n(i / (list.length - 1))}" stop-color="${c}"/>`)
			.join('')}</linearGradient>${sheet(y, f, `url(#${name})`, more)}`;
	};
	/** Flat glints between two heights. */
	const glints = ({ w, s, small }, y0, y1, count, seed, color, thick = 1.1) => {
		const roll = dice(seed);
		return line(
			range(small ? Math.ceil(count / 4) : count, () => {
				const t = roll();
				return `M${n(roll() * w)} ${n(y0 + t * (y1 - y0))}h${n((4 + t * 10 + roll() * 6) * s)}`;
			}).join(''),
			color,
			thick * s
		);
	};
	/** Lines that follow the water line, lower and lower: the face of a wave. */
	const flowing = (y, { w, s, small }, color, seed, { from = 7, step = 9, rows = 7 } = {}) => {
		const roll = dice(seed);
		return line(
			range(small ? 3 : rows, (i) => {
				const d = (from + i * step * (small ? 2 : 1)) * s;
				let art = '';
				for (let x = roll() * 30 * s; x < w; x += (34 + roll() * 46) * s) {
					const long = (16 + roll() * 30) * s;
					art += L.along((p) => y(p) + d + Math.sin(p / (17 * s) + i) * 1.6 * s, x, x + long, 4);
				}
				return art;
			}).join(''),
			color,
			1.3 * s,
			'opacity=".55"'
		);
	};
	/** White water along a part of the line. */
	const foam = (y, { s, small }, x0, x1, seed, size = 1) => {
		const roll = dice(seed);
		const step = (small ? 9 : 4.5) * s;
		return fill(
			range(Math.ceil((x1 - x0) / step), (i) => {
				const x = x0 + i * step;
				return circle(x, y(x) + (roll() - 0.35) * 3 * s, (1.6 + roll() * 2.6) * s * size);
			}).join(''),
			'#fff'
		);
	};
	/** The line of light on the water, and the dark ground with its weeds where the bars stand. */
	const edge = (y, { w, s }, color = '#fff') => line(L.along(y, -10, w + 10, 3), color, 1.7 * s);
	/** Draw the underwater floor and optional weeds beneath a library scene. */
	const bottom = (f, seed, weed = f.floor, grows = true) => {
		const { w, h, s, foot, small } = f;
		const roll = dice(seed);
		return (
			(small || !grows
				? ''
				: WATERS.kelp(
						range(Math.ceil(w / (26 * s)), (i) => [
							(i * 26 + roll() * 16) * s,
							foot + 4 * s,
							(13 + roll() * 20) * s
						]),
						weed
					)) +
			fill(
				L.under(
					L.waves(seed, [
						[2.4 * s, 31 * s],
						[1.2 * s, 11 * s]
					]),
					-10,
					w + 10,
					h
				),
				f.floor,
				`transform="translate(0 ${n(foot)})"`
			)
		);
	};
	/** A shoal on its way to the right. */
	const shoal = (x, y, count, s, color) =>
		fill(
			range(count, (i) =>
				WATERS.fish(
					x + ((i % 5) * 11 + Math.floor(i / 5) * 6) * s,
					y + (Math.floor(i / 5) * 7 + ((i * 5) % 4)) * s,
					0.7 * s
				)
			).join(''),
			color,
			'opacity=".8"'
		);
	/** Beams of light under water. */
	const rays = (y, { w, s, foot }, color = '#fff') =>
		fill(
			range(5, (i) => {
				const x = w * (0.08 + i * 0.21);
				const wide = (9 + ((i * 5) % 8)) * s;
				return `M${n(x)} ${n(y(x))}H${n(x + wide)}L${n(x + wide * 2.3 - 14 * s)} ${n(foot)}H${n(x - 20 * s)}z`;
			}).join(''),
			color,
			'opacity=".1"'
		);
	/** A buoy with a flag: as far as the longest one goes. */
	const mark = (x, y, s, color = '#e5301f') =>
		group(
			x,
			y,
			s,
			line('M0 -6V-44', '#4a1a2a', 2) +
				fill('M0 -44C9 -48 14 -40 24 -43V-28C14 -25 9 -33 0 -29z', color) +
				fill('M-10 2C-10 -9 10 -9 10 2C7 6 -7 6 -10 2z', '#ff7a33') +
				line('M-9.400 -1.600Q0 1.400 9.400 -1.600', '#fff', 2)
		);

	/* ---- easy ---- */
	/** A swim: a warm bay with a white village, over sand. */
	const swimEasy = (f, y) => {
		const { w, s, foot, small } = f;
		const g = y(w / 2);
		const far = g - 34 * s;
		const hill = L.waves(4, [
			[6 * s, 66 * s],
			[3 * s, 25 * s]
		]);
		const sand = L.waves(7, [
			[4 * s, 62 * s],
			[1.6 * s, 21 * s]
		]);
		return (
			L.sky(w, far, '#68c3ee', '#bde7f8', '#f2fbf6') +
			L.sun(w * 0.83, small ? 13 : g - 124 * s, 25 * s, '#fffbe2', '#fff3bd') +
			cloud(w * (small ? 0.3 : 0.5), small ? 17 : g - 112 * s, 0.95 * s, '#fff', '#d3edf8') +
			(small
				? ''
				: cloud(w * 0.01, g - 82 * s, 0.75 * s, '#fff', '#d3edf8') +
					(f.h > 600 ? group(w * 0.6, g - 225 * s, 1.15 * s, P.hotAir()) : '') +
					birds(
						[
							[w * 0.43, g - 92 * s],
							[w * 0.465, g - 98 * s],
							[w * 0.475, g - 87 * s]
						],
						'#3d7f96',
						s
					)) +
			// A headland with the village, and another one far away.
			fill(
				L.under(
					(x) => far - 13 * s * Math.exp(-(((x - w * 0.94) / (w * 0.2)) ** 2)),
					w * 0.5,
					w + 10,
					far + 1
				),
				'#a9dcd6'
			) +
			fill(
				L.under(
					(x) => far - 30 * s * Math.max(0, 1 - (x / (w * 0.56)) ** 2) + hill(x) * 0.4,
					-10,
					w * 0.56,
					far + 1
				),
				'#7ccb98'
			) +
			(small
				? group(w * 0.17, far - 6 * s, 1.1 * s, P.village('#fffdf6', '#3f8fb0', '#e07a5c'))
				: trees(
						range(8, (i) => [
							w * (0.02 + i * 0.062),
							far - (16 - i * 1.6) * s,
							(11 + ((i * 5) % 6)) * s
						]),
						'#3f9f74',
						'#6fc08a',
						'#5d7a55'
					) +
					group(w * 0.13, far - 9 * s, 0.72 * s, P.village('#fffdf6', '#3f8fb0', '#e07a5c')) +
					group(w * 0.31, far - 4 * s, 0.56 * s, P.village('#fffdf6', '#3f8fb0', '#e07a5c'))) +
			fill(
				`M-10 ${n(far)}H${n(w * 0.5)}q${n(20 * s)} 0 ${n(30 * s)} ${n(3.4 * s)}H-10z`,
				'#f6e3b4'
			) +
			// The bay, up to the water line.
			fill(`M-10 ${n(far + 3 * s)}H${w + 10}V${n(g + 8 * s)}H-10z`, '#6fd6de') +
			fill(`M-10 ${n(g - 17 * s)}H${w + 10}V${n(g + 8 * s)}H-10z`, '#4cc6d3') +
			glints(f, far + 7 * s, g - 3 * s, 34, 5, '#e6fbfb') +
			group(
				w * 0.74,
				g - 22 * s,
				(small ? 1 : 0.8) * s,
				WATERS.sail('#f0533f', '#ffffff', '#ffe2a8')
			) +
			(small
				? ''
				: group(w * 0.9, g - 14 * s, 1.05 * s, WATERS.sail('#1d8388', '#ffffff', '#f6c9b8')) +
					group(w * 0.58, g - 8 * s, 0.5 * s, P.duck('#fff', '#dfe9ee'))) +
			// Under water: light, sand and what lives on it.
			deep(y, f, ['#49cfd8', '#1ea3b6', '#15839a']) +
			rays(y, f) +
			(small
				? ''
				: shoal(w * 0.62, g + 21 * s, 9, s, '#ffe08a') +
					shoal(w * 0.05, g + 31 * s, 6, 0.9 * s, '#ff9f6b')) +
			sheet((x) => foot - 11 * s + sand(x), f, '#f2dfae') +
			(small
				? ''
				: line(
						range(
							22,
							(i) =>
								`M${n(((i * 37) % 100) * w * 0.01)} ${n(foot - (1 + ((i * 7) % 6)) * s)}q${n(4 * s)} ${n(-2 * s)} ${n(8 * s)} 0`
						).join(''),
						'#d9bd83',
						s
					) +
					range(3, (i) => star(w * [0.2, 0.55, 0.86][i], foot - [3, 5, 2][i] * s, 3.6 * s)).join(
						''
					)) +
			bottom(f, 5) +
			edge(y, f)
		);
	};
	/** A starfish on the sand. */
	const star = (x, y, r) =>
		fill(
			poly(
				range(10, (i) => {
					const [a, q] = [(i / 10) * 6.283 - 1.2, i % 2 ? r * 0.42 : r];
					return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.62];
				})
			),
			'#f0705a'
		);
	/** A row: a quiet river in the morning, between willows and poplars. */
	const rowEasy = (f, y) => {
		const { w, s, foot, small } = f;
		const g = y(w / 2);
		const bank = g - 20 * s;
		const far = L.waves(4, [
			[4 * s, 60 * s],
			[2 * s, 23 * s]
		]);
		const rows = (small ? [0.5, 0.62, 0.74] : [0.42, 0.48, 0.54, 0.605, 0.675, 0.75]).map(
			(u, i) => [w * u, bank, (small ? 44 : 38 + i * 7) * s]
		);
		return (
			L.sky(w, bank, '#9fdcc8', '#d9f2d0', '#fff9dc') +
			L.sun(w * 0.3, small ? 30 : g - 88 * s, 24 * s, '#fffdea', '#fff6c9') +
			cloud(w * 0.6, small ? 15 : g - 118 * s, 0.95 * s, '#fffef4', '#d5ecd2') +
			(small
				? ''
				: cloud(w * 0.03, g - 128 * s, 0.7 * s, '#fffef4', '#d5ecd2') +
					(f.h > 600 ? cloud(w * 0.3, g - 200 * s, 1.1 * s, '#fffef4', '#d5ecd2') : '') +
					birds(
						[
							[w * 0.5, g - 92 * s],
							[w * 0.535, g - 98 * s],
							[w * 0.545, g - 87 * s]
						],
						'#5b8a6a',
						s
					)) +
			sheet((x) => bank - 24 * s + far(x), f, '#cfe9b4') +
			sheet((x) => bank - 13 * s + far(x + 70), f, '#a9d98f') +
			group(
				w * (small ? 0.2 : 0.1),
				bank - 1 * s,
				(small ? 1 : 0.62) * s,
				P.mill('#c98a55', '#7a4a32', '#fffaf0', 24)
			) +
			sheet(() => bank - 5 * s, f, '#74bd6c') +
			poplars(rows, '#3f8d5c', '#6fb87a', '#6b5040', 0.05) +
			(small
				? ''
				: group(
						w * 0.3,
						bank + 1 * s,
						0.66 * s,
						WATERS.boathouse('#b9533f', '#3b2320', '#7a2f2b')
					)) +
			// The river, with the bank in it.
			deep((x) => bank + y(x) * 0, { ...f, h: f.h }, ['#d5efd4', '#93d2c0', '#4da6a4']) +
			fill(
				rows
					.map(
						([x, , high]) =>
							`M${n(x - high * 0.13)} ${n(bank)}Q${n(x)} ${n(bank + high * 0.75)} ${n(x + high * 0.13)} ${n(bank)}z`
					)
					.join(''),
				'#5fa98a',
				'opacity=".55"'
			) +
			glints(f, bank + 4 * s, foot - 12 * s, 40, 7, '#f6fff0') +
			fill(
				`M${n(w * 0.34)} ${n(bank - 2 * s)}h${n(w * 0.5)}q${n(9 * s)} ${n(2.6 * s)} 0 ${n(5 * s)}h${n(-w * 0.5)}q${n(-9 * s)} ${n(-2.6 * s)} 0 ${n(-5 * s)}z`,
				'#fffef0',
				'opacity=".55"'
			) +
			group(
				w * (small ? 0.95 : 0.93),
				bank + 3 * s,
				(small ? 0.56 : 0.86) * s,
				WATERS.willow(112, -0.6, '#3f8d5c', '#5dab68', '#8fcb7c', '#6b5040')
			) +
			(small
				? ''
				: group(w * 0.66, g + 26 * s, 0.9 * s, WATERS.swan()) +
					group(w * 0.74, g + 31 * s, 0.7 * s, WATERS.swan())) +
			group(
				0,
				foot + 5 * s,
				s,
				P.reeds(
					range(small ? 4 : 15, (i) => ((i < 8 ? 0.01 + i * 0.02 : 0.8 + (i - 8) * 0.03) * w) / s),
					0
				)
			) +
			bottom(f, 5, f.floor, false)
		);
	};

	/* ---- medium ---- */
	/** The wood around a lake, in rows that get darker. */
	const lakeside = (f, shore, free) => {
		const { w, s, small } = f;
		const roll = dice(23);
		const [a, b] = [
			L.waves(6, [
				[7 * s, 58 * s],
				[3 * s, 24 * s]
			]),
			L.waves(13, [
				[5 * s, 47 * s],
				[2.4 * s, 19 * s]
			])
		];
		/** One row of pines that stand on a line. */
		const row = (y, gap, low, high, dark, light, open = () => true) => {
			const list = [];
			for (let x = -8 * s; x < w + 10 * s; x += gap * s * (0.75 + roll() * 0.5))
				if (open(x)) list.push([x, y(x) + roll() * 6 * s, (low + roll() * (high - low)) * s]);
			return pines(
				list.sort((p, q) => p[1] - q[1]),
				dark,
				light
			);
		};
		return (
			sheet((x) => shore - 62 * s + a(x), f, '#cbe59c') +
			sheet((x) => shore - 44 * s + b(x), f, '#acd685') +
			row((x) => shore - 40 * s + b(x), small ? 12 : 11, 24, 40, '#9ccb7e', '#b3db92') +
			sheet((x) => shore - 24 * s + a(x + 50) * 0.6, f, '#7fbb6c') +
			row(() => shore - 18 * s, small ? 14 : 13, 34, 54, '#5fa25b', '#7bba6d') +
			sheet(() => shore - 7 * s, f, '#4f934f') +
			row(() => shore - 5 * s, small ? 16 : 16, 42, 64, '#2f7045', '#4a9053', free)
		);
	};
	/** A swim: a lake in the wood, with a jetty, lilies and a pike. */
	const swimMedium = (f, y) => {
		const { w, s, foot, small } = f;
		const g = (y(0) + y(w)) / 2;
		const shore = g - 22 * s;
		const hut = w * (small ? 0.3 : 0.62);
		return (
			L.sky(w, shore - 30 * s, '#c5e384', '#e6f3b8', '#f8fbe2') +
			L.sun(w * (small ? 0.3 : 0.5), small ? 14 : shore - 122 * s, 19 * s, '#fdfee9', '#fafcd8') +
			lakeside(f, shore, (x) => Math.abs(x - hut) > 30 * s) +
			group(hut, shore, (small ? 1 : 0.86) * s, P.hut('#a8623d', '#5b3226', '#d9b98a', '#ffe9a6')) +
			deep(() => shore, f, ['#a5d9a0', '#4fa98c', '#2f8777']) +
			fill(
				range(
					small ? 6 : 24,
					(i) =>
						`M${n((i * (small ? 17 : 17.5) - 6) * s)} ${n(shore)}q${n(6 * s)} ${n((17 + ((i * 7) % 11)) * s)} ${n(12 * s)} 0z`
				).join(''),
				'#2f7045',
				'opacity=".4"'
			) +
			// The jetty in front of the hut.
			fill(
				poly([
					[hut - 9 * s, shore],
					[hut + 9 * s, shore],
					[hut + 20 * s, shore + 13 * s],
					[hut - 4 * s, shore + 13 * s]
				]),
				'#d9b98a'
			) +
			line(
				`M${n(hut - 2 * s)} ${n(shore + 13 * s)}v${n(7 * s)}M${n(hut + 18 * s)} ${n(shore + 13 * s)}v${n(7 * s)}`,
				'#7a5236',
				2 * s
			) +
			glints(f, shore + 4 * s, g - 2 * s, 22, 5, '#e9f8dd') +
			deep(y, f, ['#4db597', '#1f7f72', '#155e58']) +
			rays(y, f, '#f4ffd8') +
			(small
				? ''
				: fill(
						range(7, (i) => {
							const x = w * (0.84 + (i % 4) * 0.045);
							const at0 = y(x) - (1 + Math.floor(i / 4) * 3) * s;
							return `M${n(x - 6 * s)} ${n(at0)}a${n(6 * s)} ${n(1.8 * s)} 0 1 1 ${n(12 * s)} 0z`;
						}).join(''),
						'#8fd07a'
					) +
					[0.87, 0.95]
						.map((u) =>
							fill(
								range(5, (i) =>
									leaf(
										[w * u, y(w * u) - 3 * s],
										[w * u + (i - 2) * 2 * s, y(w * u) - 7 * s],
										[w * u + (i - 2) * 3.4 * s, y(w * u) - 10 * s],
										1.7 * s
									)
								).join(''),
								'#ffe3ee'
							)
						)
						.join('') +
					pike(w * 0.74, foot - 15 * s, s) +
					shoal(w * 0.13, g + 27 * s, 8, 0.8 * s, '#a9dfae')) +
			bottom(f, 8, '#0f4f45') +
			edge(y, f, '#f1ffe6')
		);
	};
	/** A pike that waits between the weeds. */
	const pike = (x, y, s) =>
		group(
			x,
			y,
			s,
			fill('M26 0C14 -6 -8 -7 -20 -3L-29 -8L-27 0L-29 7L-20 3C-8 6 14 5 26 0z', '#7fae5c') +
				fill('M-12 -5.500L-5 -11L0 -6zM-12 4.500L-6 9L-2 5z', '#5d8c49') +
				line('M-14 0h1M-7 -2h1M-4 2h1M2 -1h1M8 2h1', '#d9efae', 1.3) +
				line('M26 0L17 1.600', '#4a7340', 0.9) +
				dot([17, -2.4], 1, '#17301f')
		);
	/** A row: the same wood from the boat, with a deer that drinks. */
	const rowMedium = (f, y) => {
		const { w, s, foot, small } = f;
		const g = (y(0) + y(w)) / 2;
		const shore = g - 14 * s;
		return (
			L.sky(w, shore - 40 * s, '#c5e384', '#e6f3b8', '#f8fbe2') +
			L.sun(w * (small ? 0.3 : 0.55), small ? 14 : shore - 128 * s, 19 * s, '#fdfee9', '#fafcd8') +
			(small
				? ''
				: birds(
						[
							[w * 0.66, shore - 128 * s],
							[w * 0.7, shore - 134 * s],
							[w * 0.71, shore - 122 * s]
						],
						'#6d9a55',
						0.9 * s
					)) +
			lakeside(f, shore, (x) => small || Math.abs(x - w * 0.34) > 34 * s) +
			(small
				? ''
				: group(w * 0.34, shore, 0.78 * s, WATERS.boathouse('#a8623d', '#3b2320', '#5b3226'))) +
			deep(() => shore, f, ['#b9e0a4', '#58ad8a', '#236f63']) +
			fill(
				range(
					small ? 6 : 24,
					(i) =>
						`M${n((i * 17.5 - 6) * s)} ${n(shore)}q${n(6 * s)} ${n((24 + ((i * 7) % 15)) * s)} ${n(12 * s)} 0z`
				).join(''),
				'#2f7045',
				'opacity=".42"'
			) +
			glints(f, shore + 4 * s, foot - 8 * s, 46, 9, '#effbe0') +
			range(small ? 2 : 4, (i) =>
				edge(
					(x) => y(x) + (6 + i * 13) * s + (i % 2 ? 3 : -2) * s * Math.sin(x / (23 * s) + i),
					f,
					'#d8f2cf'
				).replace('/>', ` opacity="${n(0.55 - i * 0.1)}"/>`)
			).join('') +
			(small
				? ''
				: group(w * 0.84, g + 27 * s, 0.72 * s, P.duck()) +
					group(w * 0.9, g + 32 * s, 0.62 * s, P.duck('#8a6a4c', '#c6a27c'))) +
			bottom(f, 8, f.floor, false)
		);
	};

	/* ---- hard: a long swell in evening light ---- */
	/** The sky of hard: gold, with a low sun; `back` draws the coast at the foot of the sky. */
	const evening = (f, back) => {
		const { w, s, foot, small } = f;
		return (
			L.sky(w, foot - 40 * s, '#ffc152', '#ffd88c', '#ffefc9') +
			L.sun(w * 0.74, small ? 25 : foot - 140 * s, 48 * s, '#fff4d2', '#fff0c0') +
			(small
				? ''
				: cloud(w * 0.5, foot - 178 * s * (f.h > 600 ? 1.5 : 1), 0.75 * s, '#fff3d4', '#ffe2ab') +
					birds(
						[
							[w * 0.36, foot - 122 * s],
							[w * 0.4, foot - 128 * s],
							[w * 0.41, foot - 116 * s]
						],
						'#b5674a',
						s
					)) +
			back
		);
	};
	/** A swell with the sun in it: a lit crest, a dark face and lines that follow it. */
	const swell = (f, y, c, seed) => {
		const { w, s, small } = f;
		return (
			deep(y, f, c.water) +
			fill(
				`${L.along((x) => y(x), w * 0.34, w + 10, 4)}${range(
					Math.ceil((w * 0.66 + 10) / 6),
					(i) => {
						const x = w + 10 - i * 6;
						return `L${n(x)} ${n(y(x) + (5 + 20 * Math.sin(Math.PI * clamp((x - w * 0.34) / (w * 0.7), 0, 1))) * s)}`;
					}
				).join('')}z`,
				c.glow,
				'opacity=".5"'
			) +
			flowing(y, f, c.lines, seed) +
			(small ? '' : glints(f, f.foot - 70 * s, f.foot - 6 * s, 26, seed + 2, c.lines, 1)) +
			foam(y, f, w * 0.8, w + 10, seed, 0.9) +
			edge(y, f, '#fff6e2')
		);
	};
	/** A swim: along the cliffs with the lighthouse, up a long swell. */
	const swimHard = (f, y) => {
		const { w, s, foot, small } = f;
		const sea = foot - (small ? 50 : 44) * s;
		const top = w * 0.9;
		/** A cliff of chalk with grass on it. */
		const cliff = (x, wide, high, seed) => {
			const roll = dice(seed);
			const list = [
				[x, sea + 2],
				[x + 3 * s, sea - high * 0.7],
				...range(6, (i) => [x + (wide * (i + 0.4)) / 6.4, sea - high * (0.9 + roll() * 0.18)]),
				[x + wide * 0.99, sea - high * 0.6],
				[x + wide * 1.05, sea + 2]
			];
			const d = poly(list);
			return (
				fill(d, '#ffe0bd') +
				inside(
					d,
					fill(
						poly([
							[x + wide * 0.56, sea - high * 1.3],
							[x + wide * 0.62, sea - high * 0.5],
							[x + wide * 0.52, sea + 4],
							[x + wide * 1.3, sea + 4],
							[x + wide * 1.3, sea - high * 1.3]
						]),
						'#eda987'
					) +
						line(
							list
								.slice(1, -1)
								.map((p, i) => `${i ? 'L' : 'M'}${n(p[0])} ${n(p[1])}`)
								.join(''),
							'#a9a252',
							7 * s
						)
				)
			);
		};
		return (
			evening(
				f,
				cliff(-12 * s, w * 0.2, 66 * s, 5) +
					cliff(w * 0.19, w * 0.13, 44 * s, 9) +
					cliff(w * 0.36, w * 0.07, 25 * s, 3) +
					group(w * 0.07, sea - 66 * s, (small ? 0.9 : 0.72) * s, WATERS.lighthouse('#b07a5c'))
			) +
			fill(`M-10 ${n(sea)}H${w + 10}V${n(foot)}H-10z`, '#e59a6c') +
			glints(f, sea + 2 * s, sea + 30 * s, 26, 5, '#fff0c8', 1.3) +
			(small
				? ''
				: group(w * 0.5, sea + 7 * s, 0.8 * s, WATERS.sail('#7d2f3c', '#fff3dc', '#f6c08a'))) +
			sheet(
				(x) => Math.max(y(x) - 9 * s, sea + 14 * s + 3 * s * Math.sin(x / (21 * s))),
				f,
				'#c77a6a'
			) +
			swell(
				f,
				y,
				{ water: ['#c66f78', '#84486f', '#4f2d5c'], glow: '#ffb27a', lines: '#ffcf9f' },
				11
			) +
			(small
				? ''
				: shoal(w * 0.5, foot - 27 * s, 11, 0.9 * s, '#f0a58a') +
					dolphin(w * 0.16, foot - 18 * s, 0.62 * s)) +
			mark(top, y(top) - 1 * s, (small ? 1 : 0.95) * s) +
			bottom(f, 4, '#2f1a3e')
		);
	};
	/** A dolphin that swims along. */
	const dolphin = (x, y, s) =>
		group(
			x,
			y,
			s,
			fill(
				'M-44 6C-38 -2 -24 -14 -4 -16C14 -18 28 -11 36 -4C41 -4 46 -2 50 1C45 4 40 5 35 5C22 11 4 11 -10 8C-22 6 -32 8 -40 12C-44 18 -50 21 -56 20C-52 16 -51 12 -52 9C-55 6 -59 4 -62 4C-56 1 -49 2 -44 6z',
				'#5b6fa8'
			) +
				fill('M36 1C22 9 4 10 -10 8C2 6 20 4 36 1z', '#dfc4d2') +
				fill('M-6 -15C-6 -23 -12 -28 -18 -29C-16 -24 -16 -18 -18 -12z', '#46588f') +
				fill('M10 7C8 14 2 19 -4 20C-3 14 -2 10 2 7z', '#46588f') +
				dot([33, -3], 1.1, '#1b2347')
		);
	/** A row: between the peaks of a fjord, up the same swell. */
	const rowHard = (f, y) => {
		const { w, s, foot, small } = f;
		const sea = foot - (small ? 46 : 40) * s;
		const up = f.h > 600 ? 1.5 : 1;
		const top = w * 0.9;
		const tones = ['#ffab5c', '#f9964b', '#d9684f', '#b04c56'];
		const snow = ['#fff6e2', '#ffd9ae'];
		return (
			evening(
				f,
				[
					[0.02, 112 * up, 0.26, 5],
					[0.3, 92 * up, 0.24, 12],
					[0.54, 70 * up, 0.2, 21]
				]
					.map(([x, high, half, seed]) =>
						L.peak({
							x: w * x,
							y: sea - high * s,
							base: sea + 2,
							left: w * half,
							right: w * half,
							seed,
							tones,
							snow,
							cap: 0.32
						})
					)
					.join('') +
					(small
						? ''
						: pines(
								range(26, (i) => [w * (0.01 + i * 0.024), sea + 1, (11 + ((i * 7) % 10)) * s]),
								'#8a3b41',
								'#a94d4a'
							))
			) +
			fill(`M-10 ${n(sea)}H${w + 10}V${n(foot)}H-10z`, '#e0946e') +
			glints(f, sea + 2 * s, sea + 30 * s, 26, 5, '#fff0c8', 1.3) +
			(small ? '' : group(w * 0.47, sea + 6 * s, 0.62 * s, P.barge())) +
			sheet(
				(x) => Math.max(y(x) - 9 * s, sea + 14 * s + 3 * s * Math.sin(x / (21 * s))),
				f,
				'#bd7276'
			) +
			swell(
				f,
				y,
				{ water: ['#b46a86', '#6c4683', '#3b2c63'], glow: '#ffb27a', lines: '#ffd2b0' },
				17
			) +
			mark(top, y(top) - 1 * s, (small ? 1 : 0.95) * s) +
			bottom(f, 4, f.floor, false)
		);
	};

	/* ---- all out: a wave that breaks ---- */
	/** The wave that curls over at the top, with claws of foam. */
	const breaker = (f, y, c, seed) => {
		const { w, s, small, foot } = f;
		const k = (small ? 0.8 : f.h > 600 ? 1.25 : 1) * s;
		const top = y(w * 0.9);
		/** The crest: from the right edge, up, and over to the left. */
		const [tx, ty] = [w * 0.665, top + 4 * k];
		const crest = `M${w + 14} ${n(foot)}V${n(top - 46 * k)}C${n(w * 0.97)} ${n(top - 62 * k)} ${n(w * 0.84)} ${n(top - 66 * k)} ${n(w * 0.755)} ${n(top - 46 * k)}C${n(w * 0.69)} ${n(top - 32 * k)} ${n(w * 0.655)} ${n(top - 14 * k)} ${n(tx)} ${n(ty)}`;
		const body = `${crest}C${n(w * 0.7)} ${n(top - 16 * k)} ${n(w * 0.76)} ${n(top - 22 * k)} ${n(w * 0.8)} ${n(top - 12 * k)}C${n(w * 0.84)} ${n(top)} ${n(w * 0.8)} ${n(y(w * 0.76) + 20 * k)} ${n(w * 0.7)} ${n(y(w * 0.7) + 12 * k)}V${n(foot)}z`;
		const roll = dice(seed);
		/** A claw of foam that reaches down from the lip. */
		const claw = (x, yy, a, size) =>
			leaf(
				[x, yy],
				[x - size * 0.2, yy + size * 0.55],
				[x + Math.cos(a) * size * 0.5, yy + size],
				size * 0.32
			) +
			circle(x + Math.cos(a) * size * 0.5, yy + size * 1.16, size * 0.11) +
			circle(x + Math.cos(a) * size * 0.9, yy + size * 1.3, size * 0.07);
		/** Places along the lip, from its tip back over the top. */
		const lip = (t) => {
			const [p0, p1, p2, p3] =
				t < 0.5
					? [
							[tx, ty],
							[w * 0.655, top - 14 * k],
							[w * 0.69, top - 32 * k],
							[w * 0.755, top - 46 * k]
						]
					: [
							[w * 0.755, top - 46 * k],
							[w * 0.84, top - 66 * k],
							[w * 0.97, top - 62 * k],
							[w + 14, top - 46 * k]
						];
			const u = t < 0.5 ? t * 2 : t * 2 - 1;
			return [0, 1].map(
				(i) =>
					(1 - u) ** 3 * p0[i] +
					3 * (1 - u) ** 2 * u * p1[i] +
					3 * (1 - u) * u * u * p2[i] +
					u ** 3 * p3[i]
			);
		};
		const places = range(small ? 12 : 30, (i) => lip(i / (small ? 11 : 29)));
		return (
			fill(body, c.back) +
			inside(
				body,
				line(
					range(small ? 3 : 7, (i) => {
						const d = (9 + i * 9) * k;
						return `M${n(tx + d * 0.75)} ${n(ty + d * 0.5)}C${n(w * 0.69 + d * 0.5)} ${n(top - 24 * k + d)} ${n(w * 0.79)} ${n(top - 42 * k + d)} ${n(w * 0.9)} ${n(top - 48 * k + d)}S${n(w)} ${n(top - 46 * k + d)} ${w + 20} ${n(top - 42 * k + d)}`;
					}).join(''),
					c.lines,
					1.6 * s,
					'opacity=".55"'
				)
			) +
			fill(
				places
					.map(([x, yy], i) => circle(x, yy, (3.4 + roll() * 4.4) * k * (i < 3 ? 0.8 : 1)))
					.join(''),
				'#fff'
			) +
			fill(
				places
					.slice(0, small ? 5 : 15)
					.map(([x, yy], i) =>
						claw(x - 2 * k, yy, 2.3 + roll() * 0.7, (11 + roll() * 9) * k * (i % 2 ? 1 : 0.75))
					)
					.join(''),
				'#fff'
			) +
			(small
				? ''
				: fill(
						range(34, () =>
							circle(
								w * (0.52 + roll() * 0.3),
								top + (roll() * 78 - 62) * k,
								(0.6 + roll() * 1.5) * s
							)
						).join(''),
						'#fff',
						'opacity=".95"'
					))
		);
	};
	/** The sky, the coast and the people of all out. */
	const redCoast = (f, sea, boats) => {
		const { w, s, foot, small } = f;
		const shirts = ['#ffd34d', '#ffffff', '#1d8388', '#6a56c8', '#ff8a5c', '#3f8fd6', '#5a0f12'];
		/** Follow the slightly uneven quay edge across the rowing scene. */
		const quay = (x) => sea - (13 + 2 * Math.sin(x / (40 * s))) * s;
		const wide = f.h > 600;
		return (
			L.sky(w, foot - 30 * s, '#ff6f56', '#ff9a78', '#ffd0ac') +
			(small
				? ''
				: cloud(w * 0.33, foot - 182 * s, 0.7 * s, '#ffd9c4', '#ffb79c') +
					cloud(w * 0.03, foot - 116 * s, 0.7 * s, '#ffd9c4', '#ffb79c') +
					(wide ? cloud(w * 0.46, foot - 262 * s, 0.95 * s, '#ffd9c4', '#ffb79c') : '')) +
			L.peak({
				x: w * 0.1,
				y: sea - (small ? 62 : 70) * s,
				base: sea,
				left: w * 0.28,
				right: w * 0.3,
				seed: 6,
				tones: ['#ff8a68', '#fb7a58', '#ee6245', '#dd5239'],
				snow: ['#ffffff', '#ffd6cb'],
				cap: 0.32
			}) +
			L.peak({
				x: w * 0.42,
				y: sea - (small ? 76 : 96) * s,
				base: sea,
				left: w * 0.27,
				right: w * 0.3,
				seed: 15,
				tones: ['#ff7550', '#f56444', '#cf4129', '#a92e1f'],
				snow: ['#ffffff', '#ffd6cb'],
				cap: 0.32
			}) +
			// The pier with the people.
			(small
				? L.people(0, w * 0.5, 14, shirts, 1.3 * s, quay)
				: [0.07, 0.24, 0.44]
						.map((u, i) =>
							group(
								w * u,
								quay(w * u),
								0.62 * s,
								L.flag(['#1d8388', '#ffd34d', '#ffffff'][i], '#4d0d0c', 50 + i * 4)
							)
						)
						.join('') +
					L.people(-4, w * 0.58, 30, shirts, 1.35 * s, (x) => quay(x) - 3 * s) +
					L.people(2, w * 0.58, 34, shirts, 1.45 * s, quay)) +
			fill(L.under(quay, -10, w * 0.62, sea - 7 * s), '#8f2317') +
			line(
				range(
					small ? 6 : 18,
					(i) => `M${n(w * (0.01 + i * (small ? 0.1 : 0.034)))} ${n(sea - 8 * s)}v${n(11 * s)}`
				).join(''),
				'#6d160f',
				2.2 * s
			) +
			boats
		);
	};
	/** The water of all out, and everything in front of it. */
	const breaking = (f, y, c, seed) => {
		const { w, s, small, foot } = f;
		return (
			breaker(f, y, c, seed) +
			deep(y, f, c.water) +
			flowing(y, f, c.lines, seed + 4, { step: 11 }) +
			foam(y, f, w * 0.44, w * 0.74, seed, 1.15) +
			foam((x) => y(x) + 7 * s, f, w * 0.5, w * 0.7, seed + 9, 0.9) +
			(small
				? ''
				: foam(
						(x) => foot - 24 * s + 5 * s * Math.sin(x / (26 * s)),
						f,
						w * 0.08,
						w * 0.24,
						seed + 3,
						0.6
					) +
					foam(
						(x) => foot - 15 * s + 4 * s * Math.sin(x / (21 * s)),
						f,
						w * 0.72,
						w * 0.93,
						seed + 5,
						0.6
					)) +
			edge(y, f) +
			bottom(f, 6, c.weed, Boolean(c.weed))
		);
	};
	const NIGHT = {
		back: '#2b8aa0',
		water: ['#1f86a0', '#10566f', '#0b3a4f'],
		lines: '#a9e3ea',
		weed: '#08303f'
	};
	const BLUE = {
		back: '#3d6bb8',
		water: ['#2f63b4', '#1f4288', '#182f63'],
		lines: '#b9d0ff',
		weed: ''
	};
	/** A swim: straight into the wave. */
	const swimAllOut = (f, y) => {
		const { w, s, foot } = f;
		const sea = foot - 48 * s;
		return (
			redCoast(f, sea, '') +
			fill(`M-10 ${n(sea)}H${w + 10}V${n(foot)}H-10z`, '#3b96a6') +
			glints(f, sea + 2 * s, foot - 14 * s, 30, 5, '#ffe0c4', 1.3) +
			breaking(f, y, NIGHT, 21)
		);
	};
	/** A row: the same wave, with another crew just ahead. */
	const rowAllOut = (f, y) => {
		const { w, s, foot, small } = f;
		const sea = foot - 48 * s;
		return (
			redCoast(f, sea, '') +
			fill(`M-10 ${n(sea)}H${w + 10}V${n(foot)}H-10z`, '#5a7fc6') +
			glints(f, sea + 2 * s, foot - 14 * s, 30, 5, '#ffe0c4', 1.3) +
			(small
				? ''
				: group(w * 0.47, sea + 5 * s, 0.17 * s, W.rower('drive', 'gold', { long: 420 }))) +
			breaking(f, y, BLUE, 33)
		);
	};

	const ART = {
		swim: { easy: swimEasy, medium: swimMedium, hard: swimHard, 'all-out': swimAllOut },
		row: { easy: rowEasy, medium: rowMedium, hard: rowHard, 'all-out': rowAllOut }
	};
	/** The dark ground of each effort, and the color of its water over whoever is in it. */
	const FLOOR = {
		swim: { easy: '#0d5063', medium: '#103f3b', hard: '#3a2149', 'all-out': '#092b3b' },
		row: { easy: '#1c5650', medium: '#173f39', hard: '#2d2352', 'all-out': '#14264f' }
	};
	const VEIL = { easy: '#2fc0cf', medium: '#2f9a86', hard: '#a85f78', 'all-out': '#1b7b95' };
	const POSE = {
		swim: { easy: 'easy', medium: 'steady', hard: 'steady', 'all-out': 'fast' },
		row: { easy: 'finish', medium: 'easy', hard: 'drive', 'all-out': 'catch' }
	};
	/** Choose and draw the water library scene for a sport and intensity. */
	const scene = (sport, kind, f) =>
		ART[sport][kind]({ ...f, floor: FLOOR[sport][kind] }, surface(kind, f));
	/** You for one effort, in centimetres, with your own splashes; place it with `stand`. */
	const rider = (sport, kind, who = 'man') => {
		const pose = POSE[sport][kind];
		if (sport === 'swim')
			return (
				W.swimmer(pose, who) +
				WATERS.splash(-86, 1, kind === 'easy' ? 9 : 15, 3) +
				WATERS.splash(84, 1, 6, 6, '#fff', true) +
				(pose === 'fast' ? WATERS.splash(109, 1, 8, 15) : '')
			);
		const spots = W.rowSpots(pose);
		const [x, y] = spots.near;
		return (
			line('M-112 25.500C-60 27 130 27 190 25.400', '#fff', 2.2, 'opacity=".75"') +
			W.rower(pose, who, { long: 360 }) +
			(spots.wet
				? WATERS.rings(x - 3, y + 5, 25) + WATERS.splash(x - 8, y + 3, 9, 7)
				: WATERS.rings(x + 12, y + 15, 15))
		);
	};
	/** The water over the swimmer; it stands still while the swimmer moves. */
	const over = (sport, kind, f) => {
		if (sport !== 'swim') return '';
		const y = surface(kind, f);
		return (
			sheet((x) => y(x) + 0.5 * f.s, { ...f, h: f.foot - 12 }, VEIL[kind], 'opacity=".13"') +
			edge(y, f)
		);
	};
	/** Where you are when the handle is at x: the middle, its height, and the transform of the drawing. */
	const stand = (sport, kind, f, x) => {
		const { w, s } = f;
		const y = surface(kind, f);
		const k = (sport === 'swim' ? 0.47 : 0.42) * (w > 420 ? 1.58 : 1);
		const half = 52 * k;
		const at = clamp(x, half * 0.9, w - half * 0.9);
		const tilt = (Math.atan2(y(at + half) - y(at - half), half * 2) * 180) / Math.PI;
		const foot = (y(at - half * 0.6) + y(at + half * 0.6)) / 2;
		const own = sport === 'swim' ? 'translate(-6 -4)' : 'translate(-60 -22)';
		return {
			x: at,
			y: y(at),
			move: `translate(${n(at)} ${n(foot + 1 * s)}) rotate(${n(tilt)}) scale(${Math.round(k * 1000) / 1000}) ${own}`
		};
	};
	return { scene, rider, stand, over, FLOOR };
})();
