// SPDX-License-Identifier: Apache-2.0
// The Time machine on the water. Where a ride has a crest between the shadow side and the sunny side,
// a swim has a lane rope and a row has a line of buoys between the water of a year ago and the water
// of today. Every picture keeps what the app measures, as in TIME. Load after library.js and goals.js.
// Copied from docs/prototypes/home/../water/time.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
import { TIME } from './time.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
import { WATERGOALS } from './water-goals.js';
export const WATERTIME = (() => {
	const { fill, line, n, dice, id } = D;
	const { range, group, cloud, birds, pines, trees, circle, poly, clamp } = P;
	const { dot } = F;

	/* ---- pieces that several pictures share ---- */
	/** Flat glints on open water, longer when they are near; `keep` says where they may lie. */
	const glints = (w, y0, y1, count, seed, color, u, keep = () => true) => {
		const roll = dice(seed);
		return line(
			range(count, () => {
				const t = roll() ** 1.3;
				const [x, y, long] = [roll() * w, y0 + t * (y1 - y0), (5 + t * 22 + roll() * 8) * u];
				return keep(x, y) && keep(x + long, y)
					? `M${n(x)} ${n(y)}q${n(long / 2)} ${n(-1.6 * u * t)} ${n(long)} 0`
					: '';
			}).join(''),
			color,
			1.3 * u,
			'opacity=".7"'
		);
	};
	/** A float of a rope: a small barrel with a light and a shaded end. */
	const float = (x, y, r, color, dark) =>
		`<ellipse cx="${n(x)}" cy="${n(y + r * 0.5)}" rx="${n(r * 1.5)}" ry="${n(r * 0.7)}" fill="#08334a" opacity=".22"/>` +
		dot([x, y], r, color) +
		fill(
			`M${n(x - r * 0.2)} ${n(y - r)}A${n(r)} ${n(r)} 0 0 1 ${n(x - r * 0.2)} ${n(y + r)}A${n(r * 1.5)} ${n(r * 1.5)} 0 0 0 ${n(x - r * 0.2)} ${n(y - r)}z`,
			dark,
			'opacity=".55"'
		) +
		dot([x - r * 0.35, y - r * 0.4], r * 0.24, '#fff', 'opacity=".8"');
	/** Floats along a line of points { x, y, w }, as far apart as they are large. */
	const floats = (road, size, gap, colors) => {
		const art = [];
		let left = 0;
		for (let i = 1; i < road.length; i++) {
			const [a, b] = [road[i - 1], road[i]];
			const long = Math.hypot(b.x - a.x, b.y - a.y);
			let at = left;
			while (at < long) {
				const t = at / long;
				const r = (a.w + (b.w - a.w) * t) * size;
				art.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, r]);
				at += r * gap;
			}
			left = at - long;
		}
		return art
			.map(([x, y, r], i) => [y, float(x, y, r, ...colors[Math.floor(i / 3) % colors.length])])
			.sort((a, b) => a[0] - b[0])
			.map(([, piece]) => piece)
			.join('');
	};
	/** You in the water or in your boat, in centimetres around 0, with your own splashes. */
	const me = (sport, pose, who = 'man') =>
		sport === 'swim'
			? group(-6, -4, 1, W.swimmer(pose, who)) +
				WATERS.splash(-92, -2, 13, 3) +
				WATERS.splash(80, -2, 6, 6, '#fff', true)
			: group(-60, -22, 1, W.rower(pose, who, { long: 330 }));
	const POSE = { swim: 'steady', row: 'drive' };
	/** Somebody in the shade of a year ago. */
	const SHADE = { swim: 'seashade', row: 'shade' };
	/** The colors of a person mixed with one other color. */
	const tint = (who, color, share) =>
		Object.fromEntries(
			Object.entries(F.WHO[who]).map(([key, v]) => [
				key,
				/^#[0-9a-f]{6}$/i.test(v)
					? `#${[1, 3, 5]
							.map((i) =>
								Math.round(
									parseInt(v.slice(i, i + 2), 16) * (1 - share) +
										parseInt(color.slice(i, i + 2), 16) * share
								)
									.toString(16)
									.padStart(2, '0')
							)
							.join('')}`
					: v
			])
		);
	F.WHO.seashade = tint('man', '#16365c', 0.66);

	/* ---- the numbers ---- */
	/** What lies on the sunny water beside each number, from far to near; drawn around 0 at size 1. */
	const THINGS = {
		swim: [
			() => WATERS.sail('#f0533f', '#ffffff', '#ffe2a8'),
			() => WATERGOALS.open3.extras[1].art(),
			() => WATERGOALS.open3.extras[0].art(),
			() => WATERGOALS.swim1500.extras[1].art(),
			() => WATERGOALS.swim1500.extras[2].art(),
			() => WATERGOALS.swim1500.extras[3].art(),
			() => WATERGOALS.open3.extras[3].art()
		],
		row: [
			() => WATERS.sail('#7a3f2c', '#fff6e2', '#ffdba6'),
			() => WATERS.swan() + group(24, 7, 0.8, WATERS.swan()),
			() => WATERGOALS.open3.extras[0].art(),
			() =>
				P.duck() +
				group(20, 9, 0.9, P.duck('#8a6a4c', '#c6a27c')) +
				group(33, 5, 0.6, P.duck('#8a6a4c', '#c6a27c')),
			() => P.barge(),
			() => WATERS.swan(),
			() => P.duck()
		]
	};
	/** How large each of those things is, for the same seven places. */
	const SIZE = {
		swim: [0.5, 0.5, 0.48, 0.62, 0.9, 0.85, 1.3],
		row: [0.5, 0.72, 0.5, 0.9, 0.8, 1.3, 1.5]
	};
	const SEA = {
		swim: {
			sky: ['#8fd6f0', '#c9eef0', '#fff6da'],
			sun: ['#fffbe2', '#fff3bd'],
			wing: '#3d7f96',
			water: ['#8fe6e4', '#4fcbd3', '#2bb1c2'],
			shine: '#eafcfb',
			dark: ['#1d4c78', '#12345a', '#0c2444'],
			gleam: '#3f78a8',
			rope: [
				['#f0533f', '#b0281f'],
				['#fffaf0', '#cfc6b4']
			]
		},
		row: {
			sky: ['#ffc673', '#ffd490', '#ffe9c2'],
			sun: ['#fff6dc', '#fff3cf'],
			wing: '#b0603f',
			water: ['#ffd9a0', '#f4b072', '#e08f5c'],
			shine: '#fff3d6',
			dark: ['#5f3352', '#45234a', '#2f1838'],
			gleam: '#8a4f74',
			rope: [
				['#ffb13c', '#d9811c'],
				['#ffb13c', '#d9811c'],
				['#fffaf0', '#d9c6b0']
			]
		}
	};
	/** The far shore behind both waters, up to the horizon `y`. */
	const shore = (sport, w, y, u) =>
		sport === 'swim'
			? fill(
					L.under(
						(x) =>
							y -
							17 * u * Math.exp(-(((x - w * 0.62) / (w * 0.13)) ** 2)) -
							11 * u * Math.exp(-(((x - w * 0.72) / (w * 0.12)) ** 2)),
						w * 0.2,
						w + 10,
						y + 1
					),
					'#8fd0bb'
				) +
				fill(
					L.under(
						(x) => y - 10 * u * Math.exp(-(((x - w * 0.56) / (w * 0.08)) ** 2)),
						w * 0.2,
						w * 0.8,
						y + 1
					),
					'#5fb394'
				) +
				trees(
					range(5, (i) => [w * (0.52 + i * 0.022), y - (6 - i * 0.6) * u, (7 + ((i * 5) % 4)) * u]),
					'#3f9f74',
					'#6fc08a',
					'#5d7a55'
				) +
				group(w * 0.655, y - 5 * u, 0.42 * u, P.village('#fffdf6', '#3f8fb0', '#e07a5c')) +
				group(w * 0.47, y - 1 * u, 0.3 * u, WATERS.lighthouse('#5f8f8a'))
			: `<g transform="translate(${n(2 * w * 0.6)} 0) scale(-1 1)">${L.peak({ x: w * 0.6, y: y - 54 * u, base: y + 2 * u, left: 82 * u, right: 76 * u, seed: 8, tones: ['#f8b981', '#efa572', '#d98a72', '#c77768'], snow: ['#fff8ea', '#f2cdb6'], cap: 0.36 })}</g>` +
				`<g transform="translate(${n(2 * w)} 0) scale(-1 1)">${L.peak({ x: w + 6 * u, y: y - 42 * u, base: y + 2 * u, left: 76 * u, right: 72 * u, seed: 3, tones: ['#fac18b', '#f2af7c', '#e2977a', '#d3866f'], snow: ['#fff8ea', '#f2cdb6'], cap: 0.3 })}</g>` +
				pines(
					range(Math.ceil((w * 0.62) / (8 * u)), (i) => [
						w * 0.42 + i * 8 * u,
						y + 1 * u,
						(9 + ((i * 7) % 7)) * u
					]),
					'#b0603f',
					'#c9774f'
				);
	/**
	 * The same question as TIME.numbers: `road` is the line between both waters from the top down, and
	 * `rows` are the numbers with the free room beside them.
	 */
	const numbers = (sport, { w, h, road, rows }) => {
		const u = w > 500 ? 1.7 : 1;
		const c = SEA[sport];
		const [x0, y0] = [road[0].x, road[0].y];
		const flat = y0 - (sport === 'swim' ? 30 : 15) * u;
		/** The place on the rope at one height. */
		const at = (y) => road.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
		const [sea, seaDefs] = L.shadeDown(c.water.map((color, i) => [[0, 0.45, 1][i], color]));
		const [night, nightDefs] = L.shadeDown(c.dark.map((color, i) => [[0, 0.4, 1][i], color]));
		const shade = id('shade');
		const edge = [[x0, flat], ...road.map((p) => [p.x, p.y]), [road[road.length - 1].x, h + 10]];
		const far = [{ x: x0, y: flat, w: road[0].w * 0.7 }, ...road];
		const [rideNow, rideThen] = [w * (sport === 'swim' ? 0.8 : 0.82), w * (w > 500 ? 0.3 : 0.17)];
		const things = rows
			.map((row, i) => {
				const room = row.right - row.left;
				const near = (row.y - y0) / (h - y0);
				const k = SIZE[sport][i] * (0.72 + 0.34 * near) * u;
				// Left and right in turn, so the things do not stand in a row.
				return group(
					row.left + room * [0.56, 0.36, 0.62, 0.4, 0.58, 0.42, 0.55][i],
					row.y + 9 * u,
					k,
					THINGS[sport][i]()
				);
			})
			.join('');
		const k = (sport === 'swim' ? 0.42 : 0.36) * u;
		return (
			L.sky(w, flat + 6 * u, ...c.sky) +
			L.sun(rideNow + 13 * u, flat - 62 * u, 27 * u, ...c.sun) +
			cloud(
				w * 0.76,
				flat - 126 * u,
				0.7 * u,
				sport === 'swim' ? '#fff' : '#fff0d2',
				sport === 'swim' ? '#d3edf8' : '#ffdba6'
			) +
			birds(
				[
					[w * 0.6, flat - 96 * u],
					[w * 0.635, flat - 102 * u],
					[w * 0.64, flat - 92 * u]
				],
				c.wing,
				0.8 * u
			) +
			shore(sport, w, flat, u) +
			seaDefs +
			nightDefs +
			`<rect x="-40" y="${n(flat)}" width="${w + 80}" height="${n(h - flat + 8)}" fill="url(#${sea})"/>` +
			line(`M-40 ${n(flat)}H${w + 40}`, c.shine, 1.2 * u, 'opacity=".8"') +
			glints(w, flat + 5 * u, h, 90, 7, c.shine, u, (x, y) => y < y0 || x > at(y).x) +
			// The light of the sun on the water.
			line(
				range(
					5,
					(i) =>
						`M${n(rideNow + 13 * u - (20 - i * 2 + (i % 2) * 7) * u)} ${n(flat + (3.5 + i * 3.4) * u)}h${n((40 - i * 4 + (i % 2) * 14) * u)}`
				).join(''),
				c.sun[0],
				1.5 * u,
				'opacity=".85"'
			) +
			things +
			// The water of a year ago lies in the shade.
			`<clipPath id="${shade}">${fill(poly([[-40, flat], ...edge, [-40, h + 10]]), '#000')}</clipPath><g clip-path="url(#${shade})"><rect x="-40" y="${n(flat)}" width="${w + 80}" height="${n(h - flat + 10)}" fill="url(#${night})"/>` +
			glints(w, flat + 4 * u, h, 110, 19, c.gleam, u) +
			`</g>` +
			`<g transform="translate(${n(rideThen)} ${n(flat + 3 * u)}) scale(${n(k * 0.5)})">${me(sport, POSE[sport], SHADE[sport])}</g>` +
			`<g transform="translate(${n(rideNow)} ${n(flat + 5 * u)}) scale(${n(k)})">${me(sport, POSE[sport])}</g>` +
			line(
				`M${far.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`,
				sport === 'swim' ? '#e9f7f6' : '#fff0d6',
				1.4 * u
			) +
			floats(far, sport === 'swim' ? 1.05 : 1.2, sport === 'swim' ? 2.15 : 4.4, c.rope)
		);
	};

	/* ---- the pace, or the power: today's line is the crest of a wave ---- */
	const WAVE = {
		swim: {
			back: ['#8fe0e4', '#5cc8d3'],
			gain: '#b4fbf0',
			body: ['#25a3b6', '#14708c', '#0c4460'],
			flow: '#7fdbe2',
			floor: '#08303f',
			crest: '#ffffff',
			under: '#0b3f56'
		},
		row: {
			back: ['#f2b184', '#dd9272'],
			gain: '#ffd98f',
			body: ['#5f74c4', '#3c4a96', '#262d66'],
			flow: '#a9b8f2',
			floor: '#1c1f4a',
			crest: '#fff6e2',
			under: '#232a5f'
		}
	};
	/** The same question as TIME.power: `now` and `then` as points, `foot` the floor with the times. */
	const power = (sport, { w, h, now, then, foot, words = [] }) => {
		const u = w > 500 ? 1.7 : 1;
		const c = WAVE[sport];
		const s = SEA[sport];
		const [x0, x1] = [now[0][0], now[now.length - 1][0]];
		/** The water goes on where the lines stop: down behind the start, flat after the end. */
		const on = (list) => {
			const y = L.heightOf(list);
			return (x) =>
				x < x0
					? list[0][1] + (x0 - x) * 0.5
					: x > x1
						? list[list.length - 1][1] + (x - x1) * 0.12
						: y(x);
		};
		const [low, top] = [on(then), on(now)];
		const [deep, deepDefs] = L.shadeDown(c.body.map((color, i) => [[0, 0.5, 1][i], color]));
		const flat = Math.min(foot - 60 * u, low(x1) - 10 * u);
		const roll = dice(23);
		/** Lines that follow the wave, deeper and deeper. */
		const flow = line(
			range(9, (i) => {
				let art = '';
				const d = (11 + i * 15) * u;
				for (let x = roll() * 30 * u; x < w; x += (38 + roll() * 52) * u) {
					const long = (18 + roll() * 34) * u;
					if (low(x + long) + d < foot - 6 * u)
						art += L.along(
							(p) => low(p) + d + Math.sin(p / (19 * u) + i) * 2 * u,
							x,
							Math.min(w, x + long),
							4
						);
				}
				return art;
			}).join(''),
			c.flow,
			1.4 * u,
			'opacity=".5"'
		);
		const at = w * 0.3;
		const k = (sport === 'swim' ? 0.46 : 0.42) * u;
		const half = 46 * k;
		const tilt = (Math.atan2(top(at + half) - top(at - half), half * 2) * 180) / Math.PI;
		const crest = `M${now.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
		const below = `M${then.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
		/** White water along the crest, most of it where the wave is steep. */
		const foam = fill(
			range(Math.ceil((x1 - x0) / (5 * u)), (i) => {
				const x = x0 + i * 5 * u;
				const steep = clamp((top(x + 4 * u) - top(x - 4 * u)) / (8 * u), 0.12, 1);
				return circle(x, top(x) - (1 + roll() * 7 * steep) * u, (0.9 + roll() * 2.6 * steep) * u);
			}).join(''),
			'#fff',
			'opacity=".9"'
		);
		/* What floats in the air stays away from the words. */
		const air = (x, y, r, art) =>
			words.some((b) => x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h)
				? ''
				: art;
		const cloudy = sport === 'swim' ? ['#fff', '#d3edf8'] : ['#fff0d2', '#ffdba6'];
		return (
			deepDefs +
			L.sky(w, flat + 4 * u, ...s.sky) +
			L.sun(w * 0.8, h * (w > 500 ? 0.27 : 0.36), 25 * u, ...s.sun) +
			air(w * 0.52, h * 0.3, 18 * u, cloud(w * 0.52, h * 0.3, 0.85 * u, ...cloudy)) +
			cloud(w * 0.86, h * (w > 500 ? 0.38 : 0.5), 0.7 * u, ...cloudy) +
			air(
				w * 0.62,
				h * (w > 500 ? 0.4 : 0.16),
				20 * u,
				group(w * 0.62, h * (w > 500 ? 0.44 : 0.2), 0.62 * u, P.hotAir())
			) +
			birds(
				[
					[w * 0.6, h * 0.4],
					[w * 0.64, h * 0.385],
					[w * 0.645, h * 0.41]
				],
				s.wing,
				0.8 * u
			) +
			shore(sport, w, flat, u) +
			`<rect x="-40" y="${n(flat)}" width="${w + 80}" height="${n(h - flat)}" fill="${c.back[0]}"/>` +
			fill(`M-40 ${n(flat + 14 * u)}H${w + 40}V${n(h)}H-40z`, c.back[1]) +
			glints(w, flat + 3 * u, flat + 60 * u, 46, 9, s.shine, u) +
			group(
				w * 0.9,
				flat + 12 * u,
				0.8 * u,
				sport === 'swim'
					? WATERS.sail('#f0533f', '#ffffff', '#ffe2a8')
					: WATERS.sail('#7a3f2c', '#fff6e2', '#ffdba6')
			) +
			// What you gained is the lit water over the wave of a year ago.
			fill(L.under(top, -40, w + 40, h + 10, 2 * u), c.gain) +
			fill(L.under(low, -40, w + 40, h + 10, 2 * u), `url(#${deep})`) +
			flow +
			(sport === 'swim'
				? fill(
						range(11, (i) =>
							WATERS.fish(
								w * (0.08 + (i % 4) * 0.055 + Math.floor(i / 4) * 0.03),
								foot - (62 - Math.floor(i / 4) * 12 + ((i * 5) % 6)) * u,
								0.9 * u
							)
						).join(''),
						'#ffd08a',
						'opacity=".85"'
					)
				: '') +
			line(below, c.under, 2.6 * u, 'opacity=".9"') +
			foam +
			line(crest, c.under, 6.4 * u) +
			line(crest, c.crest, 3.8 * u) +
			`<g transform="translate(${n(at)} ${n((top(at - half * 0.6) + top(at + half * 0.6)) / 2 + (sport === 'swim' ? 0 : 1) * u)}) rotate(${n(tilt)}) scale(${n(k * 1000) / 1000})">${me(sport, POSE[sport])}</g>` +
			// Over the swimmer lies a little water, so the body is in it and not on it.
			(sport === 'swim'
				? line(
						L.along((x) => top(x) + 1.4 * u, at - 42 * u, at + 30 * u, 3),
						c.crest,
						2.6 * u
					)
				: '') +
			WATERS.kelp(
				range(Math.ceil(w / (15 * u)), (i) => [
					(i * 15 + roll() * 9) * u,
					foot + 3 * u,
					(16 + roll() * 26) * u
				]),
				c.floor
			) +
			`<rect x="-40" y="${n(foot)}" width="${w + 80}" height="${n(h - foot + 4)}" fill="${c.floor}"/>`
		);
	};

	/* ---- the bottles ---- */
	/** A bay behind the wall, for TIME.bottles: from the horizon `ground` down to `wall`. */
	const bay = ({ w, u, ground, wall }) => {
		const deep = wall - ground;
		const [name, defs] = L.shadeDown([
			[0, '#a9ece6'],
			[0.4, '#5fd2d6'],
			[1, '#2fb3c4']
		]);
		return (
			L.sun(w * 0.9, ground - 96 * u, 19 * u, '#fffde8', '#fffbd0') +
			cloud(w * 0.68, ground - 150 * u, 0.8 * u, '#ffffff', '#c6ecea') +
			cloud(w * 0.62, ground - 112 * u, 0.62 * u, '#ffffff', '#c6ecea') +
			birds(
				[
					[w * 0.76, ground - 100 * u],
					[w * 0.795, ground - 106 * u],
					[w * 0.8, ground - 96 * u]
				],
				'#3d8f96',
				0.8 * u
			) +
			fill(
				L.under(
					(x) => ground - 34 * u * Math.exp(-(((x - w * 1.02) / (w * 0.3)) ** 2)),
					w * 0.3,
					w + 10,
					ground + 1
				),
				'#9fdccb'
			) +
			fill(
				L.under(
					(x) => ground - 21 * u * Math.exp(-(((x - w * 0.9) / (w * 0.16)) ** 2)),
					w * 0.3,
					w + 10,
					ground + 1
				),
				'#6fc0a4'
			) +
			group(w * 0.8, ground - 9 * u, 0.5 * u, P.village('#fffdf6', '#3f8fb0', '#e07a5c')) +
			defs +
			`<rect x="-40" y="${n(ground)}" width="${w + 80}" height="${n(deep + 6 * u)}" fill="url(#${name})"/>` +
			glints(w, ground + 4 * u, wall - 4 * u, 70, 5, '#eafcfb', u) +
			[
				[0.6, 0.07, 0.5, '#f0533f'],
				[0.93, 0.1, 0.62, '#1d8388'],
				[0.52, 0.17, 0.4, '#fbb13c']
			]
				.map(([x, y, s, hull]) =>
					group(w * x, ground + deep * y, s * u, WATERS.sail(hull, '#ffffff', '#ffe2a8'))
				)
				.join('') +
			// The hill on the left with its beach, its cabins and its palms.
			fill(
				L.under(
					(x) => ground - 9 * u * Math.exp(-((x / (w * 0.26)) ** 2)),
					-10,
					w * 0.46,
					ground + 1
				),
				'#8fd08a'
			) +
			trees(
				range(7, (i) => [
					w * (0.015 + i * 0.055),
					ground - (6 - i * 0.8) * u,
					(10 + ((i * 7) % 5)) * u
				]),
				'#3f9f74',
				'#6fc08a',
				'#5d7a55'
			) +
			fill(
				`M-10 ${n(ground - 2 * u)}H${n(w * 0.47)}C${n(w * 0.4)} ${n(ground + deep * 0.05)} ${n(w * 0.24)} ${n(ground + deep * 0.1)} ${n(w * 0.16)} ${n(ground + deep * 0.3)}C${n(w * 0.1)} ${n(ground + deep * 0.42)} ${n(w * 0.05)} ${n(ground + deep * 0.5)} -10 ${n(ground + deep * 0.56)}z`,
				'#fff8e2'
			) +
			fill(
				`M-10 ${n(ground - 2 * u)}H${n(w * 0.455)}C${n(w * 0.38)} ${n(ground + deep * 0.04)} ${n(w * 0.22)} ${n(ground + deep * 0.09)} ${n(w * 0.14)} ${n(ground + deep * 0.28)}C${n(w * 0.08)} ${n(ground + deep * 0.39)} ${n(w * 0.04)} ${n(ground + deep * 0.46)} -10 ${n(ground + deep * 0.52)}z`,
				'#f6dfa8'
			) +
			[0.06, 0.13, 0.2, 0.27]
				.map((x, i) =>
					group(
						w * x,
						ground + deep * 0.04 + 3 * u,
						0.62 * u,
						WATERS.cabin(
							...[
								['#f0533f', '#8c2a24'],
								['#fbb13c', '#9a5a12'],
								['#1d8388', '#0b474d'],
								['#fffaf0', '#8c2a24']
							][i]
						)
					)
				)
				.join('') +
			group(w * 0.1, ground + deep * 0.2, 0.62 * u, WATERS.parasol('#f0533f', '#fffaf0')) +
			group(w * 0.05, ground + deep * 0.36, 0.78 * u, WATERS.parasol('#1d8388', '#fffaf0')) +
			// Two buoys mark the way.
			[[0.61, 0.2, 0.34], w > 500 ? [0.16, 0.74, 0.62] : [0.44, 0.42, 0.5]]
				.map(([x, y, s]) =>
					group(w * x, ground + deep * y, s * u, WATERGOALS.open3.extras[0].art())
				)
				.join('') +
			`<g transform="translate(${n(w * (w > 500 ? 0.44 : 0.5))} ${n(ground + deep * (w > 500 ? 0.3 : 0.7))}) scale(${n((w > 500 ? 0.3 : 0.36) * u)})">${me('swim', 'easy')}</g>`
		);
	};
	/** A river that winds down from the mountains to the wall, with you on it. */
	const river = ({ w, u, ground, wall, land }) => {
		const bends = [
			[0.7, 0],
			[0.66, 0.06],
			[0.52, 0.13],
			[0.5, 0.21],
			[0.62, 0.3],
			[0.64, 0.42],
			[0.5, 0.58],
			[0.46, 0.78],
			[0.5, 1.05]
		].map(([a, b]) => [w * a, ground - 6 * u + b * (wall - ground + 10 * u)]);
		const course = L.way(bends, 80).map((p, i) => ({ ...p, w: (4 + 74 * (i / 79) ** 1.5) * u }));
		/** Return whether a circular decoration fits in the free room beside a number. */
		const free = (x, y, r) =>
			course.every(
				(p) => Math.abs(p.x - x) > r + p.w * 1.02 || Math.abs(p.y - y) > r * 0.5 + 6 * u
			);
		const roll = dice(31);
		/** Trees over a strip of the land, larger when they are near. */
		const wood = range(40, () => {
			const y = ground + 14 * u + roll() * (wall - ground - 20 * u);
			return [
				roll() * w,
				y,
				25 * (0.7 + (0.9 * (y - ground)) / (wall - ground) + roll() * 0.35) * u
			];
		})
			.filter(([x, y, s]) => free(x, y, s * 0.3 + 4 * u))
			.sort((a, b) => a[1] - b[1]);
		const you = course[Math.round(79 * (w > 500 ? 0.3 : 0.68))];
		return (
			land(free) +
			fill(
				L.ribbon(
					course.map((p) => ({ ...p, y: p.y - 1.5 * u })),
					1.1,
					0.55
				),
				'#5f9c55'
			) +
			fill(L.ribbon(course, 1.05, 0.55), '#e9e0b4') +
			fill(L.ribbon(course, 0.99, 0.55), '#4fb4c9') +
			fill(L.ribbon(course, 0.72, 0.55), '#6ac6d6') +
			line(
				range(26, () => {
					const p = course[8 + Math.floor(roll() * 71)];
					const long = p.w * (0.16 + roll() * 0.24);
					return `M${n(p.x + (roll() - 0.5) * p.w * 1.3 - long / 2)} ${n(p.y)}h${n(long)}`;
				}).join(''),
				'#e6fafb',
				1.2 * u,
				'opacity=".8"'
			) +
			group(
				w * 0.13,
				ground + 24 * u,
				0.62 * u,
				WATERS.boathouse('#c07a4a', '#3b2320', '#8a4632')
			) +
			[
				[0.26, 40, 0.5],
				[0.34, 47, 0.56],
				[0.2, 60, 0.6]
			]
				.map(([x, y, s], i) =>
					group(w * x, ground + y * u, s * u, P.cow(['#4a3a34', '#8a5a3c', '#4a3a34'][i]))
				)
				.join('') +
			pines(wood, '#2f7a50', '#4d9b62') +
			`<g transform="translate(${n(you.x - (w > 500 ? 12 * u : 0))} ${n(you.y + 2 * u)}) scale(${n((w > 500 ? 0.22 : 0.3) * u)})">${me('row', 'drive')}</g>` +
			group(w * 0.52, wall - 14 * u, 0.8 * u, WATERS.swan())
		);
	};

	/* ---- the races ---- */
	/** The places of each sport, from short to long: the goal whose land it is, and its name. */
	const RACES = {
		swim: [
			['swim1500', '1,500 m', '28:04', '1:52 faster'],
			['open3', '3 km', '59:20', '3:10 faster'],
			['open5', '5 km', '1:43:10', '4:48 faster']
		],
		row: [
			['row2000', '2,000 m', '7:24', '9 s faster'],
			['head', '6 km', '24:05', '0:41 faster'],
			['rowhalf', 'Half marathon', '1:29:40', '2:36 faster']
		]
	};
	/** The same question as TIME.place: the lane follows `road` from the start to the finish. */
	const place = (name, { w, h: full, top: down = 0, u, road }) => {
		const look = WATERGOALS[name];
		const end = road[road.length - 1];
		const flat = down + end.y - 18 * u;
		const k = u * (w > 500 ? 0.8 : 0.84);
		const [water, defs] = L.shadeDown(look.ground.map((color, i) => [[0, 0.45, 1][i], color]));
		const h = full - down;
		const sparse = road.filter((_, i) => i % 5 === 0);
		/** Return whether a circular decoration fits in the free room beside a number. */
		const free = (x, y, r) =>
			sparse.every((p) => (p.x - x) ** 2 + ((p.y - y) * 1.6) ** 2 > (r + p.w) ** 2);
		/** How near a height is: 0 at the horizon, 1 at the foot. */
		const near = (y) => clamp((y - (end.y - 18 * u)) / (h - end.y + 18 * u), 0, 1);
		// The things of the goal, where the lane leaves room; other boats row in your lane, so they stay out.
		const extras = look.extras.filter((e) => e.aside < 190);
		const spots = [];
		const roll = dice(41);
		for (let i = 0; i < 500 && spots.length < (w > 500 ? 9 : 6); i++) {
			const [x, y] = [w * (0.1 + roll() * 0.8), end.y + 12 * u + roll() * (h - end.y - 24 * u)];
			const s = (0.3 + 0.55 * near(y)) * u;
			if (
				free(x, y, 30 * s) &&
				free(x, y - 22 * s, 24 * s) &&
				Math.hypot(end.x - x, end.y - y) > 62 * u &&
				spots.every((p) => Math.hypot(p[0] - x, (p[1] - y) * 1.7) > 64 * u)
			)
				spots.push([x, y, s]);
		}
		// Buoys along both sides of the lane.
		const sides = [];
		let gone = 0;
		for (let i = 1; i < road.length - 1; i++) {
			const [p, q, r] = [road[i - 1], road[i], road[i + 1]];
			gone += Math.hypot(q.x - p.x, q.y - p.y);
			if (gone < (look.water.floats ? 9 + 9 * near(q.y) : 20 + 20 * near(q.y)) * u) continue;
			gone = 0;
			const long = Math.hypot(r.x - p.x, r.y - p.y) || 1;
			const [dx, dy] = [(-(r.y - p.y) / long) * q.w * 1.5, ((r.x - p.x) / long) * q.w * 1.1];
			for (const way of [-1, 1])
				sides.push([q.x + way * dx, q.y + way * dy, (0.9 + 1.5 * near(q.y)) * u]);
		}
		const wide = road.map((p) => ({ ...p, w: p.w * 1.35 }));
		return (
			look.sky(w, flat + 10 * u) +
			look.far({ w, h: full, y: flat - 122 * k, u: k, flat: w > 500, sun: flat - 50 * k }) +
			defs +
			`<rect x="-40" y="${n(flat)}" width="${w + 80}" height="${n(full - flat + 8)}" fill="url(#${water})"/>` +
			`<g transform="translate(0 ${n(down)})">` +
			glints(w, end.y - 12 * u, h, 80, 7, look.rim, u, (x, y) => free(x, y, 6 * u)) +
			fill(TIME.strip(wide, 2.2 * u, 1.6 * u), look.dark, 'opacity=".28"') +
			fill(TIME.strip(wide, 0, 0), look.road.top[1]) +
			line(
				`M${road.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`,
				'#fff',
				1.5 * u,
				`stroke-dasharray="${n(7 * u)} ${n(8 * u)}" opacity=".9"`
			) +
			spots
				.sort((a, b) => a[1] - b[1])
				.map(([x, y, s], i) => {
					const extra = extras[i % extras.length];
					return group(x, y, s * Math.min(1, extra.size * 0.8), extra.art());
				})
				.join('') +
			sides
				.sort((a, b) => a[1] - b[1])
				.map(([x, y, r]) => float(x, y, r, look.road.line, look.dark))
				.join('') +
			group(end.x, end.y + 2 * u, 0.36 * u, look.finish()) +
			`</g>`
		);
	};
	/** A small piece of a place, for the list on a wide screen. */
	const thumb = (name, w, h) => {
		const look = WATERGOALS[name];
		const u = w / 150;
		return (
			look.sky(w, h * 0.6) +
			look.far({ w, h, y: h * 0.56 - 122 * u * 0.8, u: u * 0.8, flat: false, sun: h * 0.3 }) +
			fill(`M0 ${n(h * 0.56)}H${w}V${h}H0z`, look.ground[1]) +
			glints(w, h * 0.6, h, 16, 4, look.rim, u) +
			`<g transform="translate(${n(w * 0.5)} ${n(h * 0.8)}) scale(${n(0.42 * u)})">${me(look.sport, POSE[look.sport])}</g>`
		);
	};
	return {
		numbers,
		power,
		place,
		thumb,
		RACES,
		land: {
			swim: (v) => L.sky(v.w, v.ground, '#9be0e6', '#cdf2ee', '#fbfbe6') + bay(v),
			row: river
		}
	};
})();
