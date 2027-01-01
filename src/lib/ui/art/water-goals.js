// SPDX-License-Identifier: Apache-2.0
// The six goals of the water sports as far as the moving road, the season and the races need them: the
// sky, the far shore, the colors of the water and what floats on it. They answer the same questions as
// GOALS, so road.js and season.js draw them too. Where a ride has hills, the water has low swells; the
// road is a lane, a milestone is a buoy, and what stands beside it stands on an island or a quay.
// Load after waters.js and behind.js.
// Copied from docs/prototypes/home/../water/goals.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { B } from './people.js';
import { L } from './lands.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
import { AFT } from './behind.js';
export const WATERGOALS = (() => {
	const { fill, line, dice, n } = D;
	const { range, group, cloud, birds, pines, trees, circle, box, clamp } = P;
	const { dot, leaf, inside } = F;

	/* ---- pieces that several places share ---- */
	/**
	 * L.people in few shapes: everybody in the same shirt is one shape. The Coach road gives every
	 * piece a new color while you pull it, so a thing with few shapes keeps the road quick.
	 */
	const crowd = (a, b, seed, tones, size = 1, y = () => 0) => {
		const roll = dice(seed);
		const shirts = tones.map(() => '');
		const heads = ['', ''];
		for (let x = a; x < b; x += (3.4 + roll() * 2.2) * size) {
			const [h, tone] = [(9 + roll() * 3) * size, Math.floor(roll() * tones.length)];
			const g = y(x);
			shirts[tone] +=
				`M${n(x - 2 * size)} ${n(g)}V${n(g - h + 3 * size)}Q${n(x)} ${n(g - h)} ${n(x + 2 * size)} ${n(g - h + 3 * size)}V${n(g)}z`;
			heads[roll() > 0.4 ? 0 : 1] += circle(x, g - h - 0.4 * size, 1.5 * size);
		}
		return (
			shirts.map((d, i) => (d ? fill(d, tones[i]) : '')).join('') +
			fill(heads[0], '#f3c9a8') +
			(heads[1] ? fill(heads[1], '#a8704f') : '')
		);
	};
	/** Three colors from top to bottom are the sky. */
	const sky =
		(...colors) =>
		(w, h) =>
			L.sky(w, h, ...colors);
	/** Clouds left, in the middle and right, and three birds. */
	const air = ({ w, y, u, flat }, light, shade, wing) =>
		cloud(w * 0.03, y + (flat ? 34 : -6) * u, 1.4 * u, light, shade) +
		cloud(w * (flat ? 0.56 : 0.5), y + (flat ? 22 : -54) * u, 0.95 * u, light) +
		cloud(w * 0.86, y + 22 * u, 1.05 * u, light, shade) +
		birds(
			[
				[w * 0.42, y + (flat ? 24 : -14) * u],
				[w * 0.45, y + (flat ? 30 : -8) * u],
				[w * 0.39, y + (flat ? 32 : -6) * u]
			],
			wing,
			u
		);
	/** A soft strip of land or water over the whole width, from `low` down. */
	const strip = ({ w, h, y, u }, low, color, seed, high = 6) =>
		`<g transform="translate(0 ${Math.round(y + low * u)})">${fill(
			L.under(
				L.waves(seed, [
					[high * u, 74 * u],
					[high * 0.45 * u, 23 * u]
				]),
				-60,
				w + 60,
				h
			),
			color
		)}</g>`;
	/** Mountains in the distance; each [x, y, left, right, seed]. */
	const peaks = (
		{ w, h, y, u, narrow = Math.min(1, (h * 1.7) / w) },
		list,
		tones,
		snow,
		cap = 0.36
	) =>
		list
			.map(([x, dy, l, r, seed]) =>
				L.peak({
					x: w * x,
					y: y + dy * u,
					base: y + 190 * u,
					left: w * l * narrow,
					right: w * r * narrow,
					seed,
					tones,
					snow,
					cap
				})
			)
			.join('');
	/** Glints on the far water. */
	const shine = ({ w, y, u }, low, color, seed) => {
		const roll = dice(seed);
		return line(
			range(
				Math.round(w / (9 * u)),
				() => `M${n(roll() * w)} ${n(y + (low + roll() * 34) * u)}h${n((5 + roll() * 12) * u)}`
			).join(''),
			color,
			1.4 * u,
			'opacity=".7"'
		);
	};
	/** An island with a shore: what stands on it, the color of its grass and its edge. */
	const isle = (half, grass, edge, art, water = '#0b3350') =>
		`<ellipse cx="0" cy="7" rx="${half + 9}" ry="9" fill="${water}" opacity=".18"/>` +
		`<ellipse cx="0" cy="4" rx="${half + 4}" ry="8" fill="${edge}"/>` +
		`<ellipse cx="0" cy="1.500" rx="${half}" ry="7" fill="${grass}"/>` +
		art;
	/** A quay of stone with a straight front. */
	const quay = (half, top, front, art) =>
		fill(`M${-half - 6} 15H${half + 6}V19H${-half - 6}z`, '#0b2530', 'opacity=".25"') +
		fill(`M${-half} -6H${half}L${half + 6} 4H${-half - 6}z`, top) +
		fill(box(-half - 6, 4, half * 2 + 12, 13), front) +
		line(
			range(Math.floor(half / 7), (i) => `M${-half + i * 14} 8h7M${-half + 7 + i * 14} 13h7`).join(
				''
			),
			top,
			1.2,
			'opacity=".55"'
		) +
		art;
	/** White heads on the waves. */
	const caps = (list, color = '#fff') =>
		fill(
			list
				.map(([x, y, h]) => {
					const s = h / 76;
					return (
						leaf([x - 20 * s, y], [x - 2 * s, y - 15 * s], [x + 22 * s, y + 1 * s], 5 * s) +
						leaf([x - 7 * s, y + 5 * s], [x + 6 * s, y - 2 * s], [x + 20 * s, y + 6 * s], 2.4 * s)
					);
				})
				.join(''),
			color,
			'opacity=".85"'
		);
	/** The size of a group of trees, for the island under it. */
	const wide = (list) => Math.max(...list.map(([x]) => Math.abs(x))) + 22;
	/** Trees that stand on an island of their own. */
	const woods =
		(grass, edge, grow) =>
		(list, j = 0) =>
			isle(wide(list), grass, edge, grow(list, j));
	/** A buoy for a week: 36 high, with room for its number. */
	const buoy =
		(color, dark, light = '#fffaf0') =>
		(done) => {
			const [main, shade] = done ? ['#3d8f6b', '#2c6f52'] : [color, dark];
			const d =
				'M-13 -2C-15 -14 -12 -30 -8 -34C-4 -37 4 -37 8 -34C12 -30 15 -14 13 -2C9 3 -9 3 -13 -2z';
			return (
				`<ellipse cx="0" cy="1" rx="19" ry="4" fill="#fff" opacity=".5"/>` +
				fill(d, main) +
				inside(
					d,
					fill('M5 -38C11 -26 11 -12 7 4H18V-38z', shade) +
						fill(box(-18, -26, 36, 17), light) +
						fill('M6 -26H18V-9H8.500C9.500 -15 9 -21 6 -26z', '#e3d6c6')
				) +
				line('M-6 -33C-3.500 -34.500 -1 -35 1 -35', '#fff', 1.6, 'opacity=".7"')
			);
		};
	/** The big soft buoy where a course turns. */
	const corner = (color = '#ff7a33', dark = '#dc5a1c') =>
		`<ellipse cx="0" cy="2" rx="27" ry="4" fill="#0c4a63" opacity=".3"/>` +
		fill(
			'M0 -58C5 -58 7 -54 9 -50L25 -6C27 0 22 3 16 3H-16C-22 3 -27 0 -25 -6L-9 -50C-7 -54 -5 -58 0 -58z',
			color
		) +
		fill('M0 -58C5 -58 7 -54 9 -50L25 -6C27 0 22 3 16 3H6C12 -10 6 -40 0 -58z', dark) +
		line('M-17 -24C-6 -19 6 -19 17 -24', '#fff', 7);
	/** Somebody in a kayak who keeps an eye on you. */
	const kayak = (hull = '#f0533f', shirt = '#fbb13c') =>
		fill('M-34 -2C-20 -7 20 -7 34 -2C20 5 -20 5 -34 -2z', hull) +
		line('M-30 -2H30', '#fff', 1.2, 'opacity=".7"') +
		fill('M-6 -3C-7 -14 -5 -19 0 -19C5 -19 7 -14 6 -3z', shirt) +
		dot([0, -24.5], 4.8, '#fbdcc1') +
		fill('M-5 -25C-5 -31 5 -31 5 -25z', '#123b45') +
		line('M-20 -22L20 -6', '#123b45', 1.8) +
		fill(
			leaf([-27, -25], [-24, -21], [-18, -21.5], 3) + leaf([18, -7], [24, -6], [28, -2.5], 3),
			'#fff'
		);
	/** A finish: an arch with a flag on both sides and people who wait, on sand or on a pontoon. */
	const finish =
		(ground, edge, arch, dark, left, right, tones, text = '') =>
		() =>
			isle(104, ground, edge, '') +
			crowd(-72, -26, 4, tones, 1.9, () => -3) +
			crowd(28, 78, 8, tones, 1.9, () => -3) +
			group(0, 0, 1, L.arch(arch, dark, text)) +
			group(-66, 0, 1.6, L.flag(left)) +
			group(88, 0, 1.6, L.flag(right));
	/** A thing beside the lane: how far, how deep on the swell, its size and the room it needs. */
	const stands = (aside, deep, size, room, art) => ({
		aside,
		deep,
		size,
		wide: room,
		outside: true,
		art
	});
	/** What lies around the finish: the shore, with trees and houses. */
	const shore = (wood, houses) => [
		{ aside: -360, deep: -0.02, size: 1.3, art: () => wood(ROW) },
		{ aside: 330, deep: -0.02, size: 1.3, art: () => wood(ROW) },
		{ aside: -190, deep: 0.02, size: 1.05, art: houses },
		{ aside: 190, deep: 0.02, size: 1.1, art: () => wood(ROW.slice(0, 4)) },
		{ aside: -150, deep: 0.6, art: () => wood(ROW.slice(1, 4)) }
	];
	/** A row of trees of different heights, each [x, y, height]. */
	const ROW = [
		[-62, 0, 66],
		[-34, 2, 88],
		[-6, 0, 72],
		[24, 3, 94],
		[52, 1, 64]
	];
	/** Trees with a round crown, and firs, in the color of their swell with light on one side. */
	const ROUND = (light, trunk) => (list) =>
		trees(
			list.map(([x, y, h]) => [x, y * 0.3, h * 0.82]),
			'currentColor',
			light,
			trunk
		);
	/** Draw a row of firs in one light color for a distant water shore. */
	const FIR = (light) => (list) =>
		pines(
			list.map(([x, y, h]) => [x, y * 0.3, h]),
			'currentColor',
			light
		);
	/** A palm tree of this height. */
	const palm = (h, dark, light, trunk) =>
		line(
			`M0 0C${n(h * 0.06)} ${n(-h * 0.4)} ${n(h * 0.02)} ${n(-h * 0.7)} ${n(h * 0.12)} ${n(-h)}`,
			trunk,
			h * 0.065
		) +
		fill(
			[
				[-0.5, -0.9, -0.28, -1.2],
				[-0.38, -1.22, -0.16, -1.28],
				[0.1, -1.44, 0.04, -1.22],
				[0.6, -1.26, 0.36, -1.3],
				[0.74, -0.92, 0.5, -1.2]
			]
				.map(([x, y, bx, by]) => leaf([h * 0.12, -h], [h * bx, h * by], [h * x, h * y], h * 0.1))
				.join(''),
			dark
		) +
		fill(
			[
				[-0.3, -0.76, -0.2, -1.02],
				[0.5, -0.74, 0.38, -1.02],
				[0.32, -1.42, 0.2, -1.22]
			]
				.map(([x, y, bx, by]) => leaf([h * 0.12, -h], [h * bx, h * by], [h * x, h * y], h * 0.08))
				.join(''),
			light
		);
	/** You in the lane: two drawings of one stroke, of which the page shows one. */
	const you = (sport) => (who) =>
		sport === 'swim'
			? `<g data-pose="0">${AFT.swimmer(who)}</g><g data-pose="1" display="none">${B.other(AFT.swimmer(who))}</g>`
			: `<g data-pose="0">${AFT.rower(who, 'catch')}</g><g data-pose="1" display="none">${AFT.rower(who, 'finish')}</g>`;
	/** Shows the stroke that belongs to this place: pulling the road makes you swim or row. */
	const stroke = (host, at) => {
		const now = Math.floor(at * 3.2) % 2;
		if (host.dataset.pose === String(now)) return;
		host.dataset.pose = now;
		for (const g of host.querySelectorAll('[data-pose]'))
			g.setAttribute('display', Number(g.dataset.pose) === now ? 'inline' : 'none');
	};
	/** What is the same for every goal of a sport: how the lane looks and who is in it. */
	const SPORT = {
		swim: { sport: 'swim', water: { wide: 2.3, floats: true }, you: you('swim'), stroke },
		row: { sport: 'row', water: { wide: 2.9, floats: false }, you: you('row'), stroke }
	};

	/* ---- swimming ---- */
	/** 1,500 m: an open-air pool that goes on to the horizon. */
	const swim1500 = {
		...SPORT.swim,
		full: 0.5,
		name: '1,500 m',
		place: 'In the pool',
		ink: '#07353d',
		ground: ['#86e3e6', '#3cc0cd', '#16798c'],
		wood: ['#4fb39a', '#2f8f74', '#1d6f5a'],
		rim: '#ffffff',
		dark: '#0d5a6c',
		road: { top: ['#b4f2f0', '#8ceaec', '#62d8e0'], edge: '#d6fbfa', line: '#f0533f' },
		old: { top: '#7fe3e8', edge: '#f2ffff', line: '#1f7a55' },
		sky: sky('#8fdfe0', '#c6f3ec', '#f6fdf0'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 4 * f.u, 44 * f.u, '#fffbe6', '#fffdf0') +
			air(f, '#ffffff', '#d3f0ee', '#2f8d94') +
			strip(f, 62, '#bfe9cd', 4, 12) +
			strip(f, 84, '#8ed3a6', 9, 8) +
			trees(
				range(Math.ceil(f.w / (24 * f.u)) + 1, (i) => [
					i * 24 * f.u,
					f.y + (106 + ((i * 7) % 5)) * f.u,
					(24 + ((i * 13) % 15)) * f.u
				]),
				'#4fab84',
				'#71c79a',
				'#3d7f68'
			) +
			`<g transform="translate(0 ${n(f.y + 108 * f.u)}) scale(${n(f.u)})">` +
			fill(box(-20, -4, f.w / f.u + 40, 400), '#2f8f74') +
			range(Math.ceil(f.w / f.u / 31), (i) =>
				group(
					i * 31 + 9,
					12,
					1.15,
					WATERS.cabin(
						...[
							['#f0533f', '#8c2a24'],
							['#fbb13c', '#9a5a12'],
							['#1d8388', '#0b474d']
						][i % 3]
					)
				)
			).join('') +
			fill(box(-20, 12, f.w / f.u + 40, 10), '#fff3dc') +
			fill(box(-20, 21, f.w / f.u + 40, 400), '#86e3e6') +
			'</g>',
		stone: buoy('#f0533f', '#c93a2c'),
		// Decks along the pool, with parasols and palms.
		trees: (list, j) => {
			const half = wide(list);
			const colors = [
				['#f0533f', '#fffaf0'],
				['#fbb13c', '#fffaf0'],
				['#fffaf0', '#1d8388']
			];
			return quay(
				half,
				'#fff3dc',
				'#8fdfe3',
				list
					.map(([x, , h], i) =>
						i % 2 === j % 2
							? group(x, 0, 1, palm(h * 0.95, '#2f8f74', '#5dbb92', '#a9744f'))
							: group(x, 0, 1.25, WATERS.parasol(...colors[(i + j) % 3]))
					)
					.join('')
			);
		},
		finish: () =>
			quay(118, '#fff3dc', '#1d7f92', '') +
			crowd(-84, -44, 4, ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8'], 1.9, () => -3) +
			crowd(46, 90, 8, ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8'], 1.9, () => -3) +
			// The start blocks, and the clock above them.
			[-26, 0, 26]
				.map(
					(x) =>
						fill(`M${x - 9} 4L${x - 7} -13H${x + 7}L${x + 9} 4z`, '#fffaf0') +
						fill(box(x - 9, -17, 18, 5), '#f0533f')
				)
				.join('') +
			line('M-34 0V-62M34 0V-62', '#fffaf0', 3.4) +
			fill('M-42 -84H42V-52H-42z', '#0b3b41') +
			line('M-42 -84H42V-52H-42z', '#fffaf0', 2.6, 'stroke-linejoin="round"') +
			line(
				'M-28 -76V-61M-20 -76H-12V-69H-20V-61H-12M3 -76H-5V-69H3V-61H-5M10 -69H18V-76H10V-61H18V-69M26 -76H33V-61H26z',
				'#fbb13c',
				2.6
			) +
			group(-70, 0, 1.6, L.flag('#fbb13c')) +
			group(100, 0, 1.6, L.flag('#1d8388')),
		get end() {
			return shore(
				(list) => this.trees(list, 0),
				() => this.trees(ROW, 1)
			);
		},
		extras: [
			stands(150, 0.4, 1.3, 80, () =>
				quay(
					44,
					'#fff3dc',
					'#8fdfe3',
					group(-18, 0, 1.3, WATERS.guard()) +
						group(20, 0, 1.1, WATERS.parasol('#f0533f', '#fffaf0'))
				)
			),
			// A flamingo that somebody left behind.
			stands(
				130,
				0.5,
				1,
				70,
				() =>
					`<ellipse cx="0" cy="3" rx="36" ry="8" fill="#0d5a6c" opacity=".2"/><ellipse cx="0" cy="-3" rx="32" ry="10" fill="#ff8fa9"/><ellipse cx="2" cy="-5" rx="18" ry="4.600" fill="#3cc0cd"/>` +
					line('M-24 -6C-38 -22 -14 -32 -22 -48C-25 -54 -33 -52 -34 -46', '#ff8fa9', 7) +
					fill('M-37 -47C-41 -43 -42 -39 -39 -37L-33 -42z', '#2a3a44') +
					fill('M20 -8C30 -20 38 -18 40 -14C36 -8 28 -3 20 -2z', '#ffb0c3') +
					dot([-28, -49.5], 1.2, '#2a3a44')
			),
			stands(140, 0.35, 1.25, 70, () =>
				range(3, (i) =>
					group(
						i * 26 - 26,
						i * 8,
						1,
						dot([0, -6], 8, ['#fbb13c', '#fff', '#f0533f'][i]) +
							fill('M-8 -6A8 8 0 0 1 0 -14V2A8 8 0 0 1 -8 -6z', ['#fff', '#1d8388', '#fff'][i])
					)
				).join('')
			),
			stands(
				165,
				0.4,
				1,
				70,
				() =>
					`<ellipse cx="0" cy="4" rx="40" ry="6" fill="#0d5a6c" opacity=".2"/>` +
					fill('M-36 -3C-36 -9 34 -11 38 -5C40 0 36 4 30 4H-30C-35 4 -36 1 -36 -3z', '#fbb13c') +
					line('M-22 -7V3M-10 -8V3M2 -8.500V3M14 -8.500V3', '#fff', 3) +
					fill('M-34 -5C-34 -13 -24 -13 -22 -7z', '#f0533f')
			)
		]
	};
	/** 3 km: a lake under blue mountains. */
	const open3 = {
		...SPORT.swim,
		full: 0.66,
		name: '3 km swim',
		place: 'Lake',
		ink: '#12344f',
		ground: ['#86cbdf', '#3f9fc0', '#1d6c91'],
		wood: ['#4f8fa0', '#2c6a73', '#174a52'],
		rim: '#ecfbff',
		dark: '#0f4a68',
		road: { top: ['#b9e6f0', '#8ad0e2', '#5cb6d0'], edge: '#d8f3f9', line: '#ff7a33' },
		old: { top: '#6fc0d9', edge: '#f0fbff', line: '#2f8f63' },
		sky: sky('#9fd2f5', '#cfe9f7', '#fff3da'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 42 * f.u, '#fffbe6', '#fffdf0') +
			air(f, '#ffffff', '#d5e9f5', '#3f6f93') +
			peaks(
				f,
				[
					[0.93, -44, 0.42, 0.34, 5],
					[0.1, -40, 0.36, 0.4, 12],
					[0.37, -4, 0.24, 0.26, 21],
					[0.7, -10, 0.26, 0.24, 9]
				],
				['#b9cdea', '#a6bfe2', '#8aa8d3', '#7897c6'],
				['#ffffff', '#dfeaf7']
			) +
			strip(f, 104, '#6ea4b4', 8, 7) +
			pines(
				range(Math.ceil(f.w / (9 * f.u)) + 1, (i) => [
					i * 9 * f.u,
					f.y + 126 * f.u,
					(17 + ((i * 7) % 13)) * f.u
				]),
				'#3f7f8e',
				'#5a98a4'
			) +
			strip(f, 125, '#86cbdf', 2, 0.6) +
			shine(f, 130, '#f0fcff', 5),
		stone: buoy('#ff7a33', '#dc5a1c'),
		trees: woods('#5f9f86', '#d9c9a0', FIR('#d9f2ff2e')),
		finish: finish('#f3dfae', '#d9bd83', '#ff7a33', '#dc5a1c', '#1d8388', '#fbb13c', [
			'#f0533f',
			'#1d8388',
			'#fbb13c',
			'#6a56c8'
		]),
		get end() {
			return shore(this.trees, () =>
				isle(
					74,
					'#5f9f86',
					'#d9c9a0',
					group(-10, 0, 1.8, P.village('#fdf2df', '#7d8fa0', '#c9604a'))
				)
			);
		},
		extras: [
			stands(130, 0.45, 1.25, 70, () => corner()),
			stands(150, 0.4, 1.3, 70, () => kayak()),
			stands(165, 0.35, 1.2, 90, () =>
				isle(
					50,
					'#5f9f86',
					'#d9c9a0',
					group(0, 0, 1.5, P.hut('#c2674a', '#6b2f3d', '#e6d2b0', '#ffe9a6'))
				)
			),
			stands(
				135,
				0.5,
				1.5,
				70,
				() =>
					P.duck() +
					group(20, 9, 0.9, P.duck('#8a6a4c', '#c6a27c')) +
					group(33, 5, 0.6, P.duck('#8a6a4c', '#c6a27c'))
			),
			stands(150, 0.4, 1.35, 70, () => WATERS.sail('#123b45', '#ffffff', '#ffb184'))
		]
	};
	/** 5 km: a whole sea at the end of the day. */
	const open5 = {
		...SPORT.swim,
		full: 0.8,
		name: '5 km swim',
		place: 'Sea',
		ink: '#5a1f2c',
		ground: ['#e6a07c', '#7d6c94', '#23507f'],
		wood: ['#a8687a', '#6a4470', '#2b2c58'],
		rim: '#fff0d4',
		dark: '#1b2b58',
		road: { top: ['#ffd7a8', '#c3a6b6', '#5f8fb4'], edge: '#ffe9c8', line: '#ffb13c' },
		old: { top: '#6f9fc4', edge: '#fff3dc', line: '#4fc08a' },
		sky: sky('#ff9f6b', '#ffc98c', '#fff0c4'),
		far: (f) =>
			L.sun(f.w * 0.6, f.sun ?? f.y + 82 * f.u, 62 * f.u, '#fff6d8', '#fff1c0') +
			air(f, '#ffd9b4', '#ffbf93', '#a8485a') +
			fill(
				L.under(
					(x) =>
						f.y +
						(118 -
							46 * Math.exp(-(((x - f.w * 0.06) / (62 * f.u)) ** 2)) -
							30 * Math.exp(-(((x - f.w * 0.2) / (40 * f.u)) ** 2))) *
							f.u,
					-40,
					f.w * 0.42,
					f.y + 122 * f.u
				),
				'#c9707a'
			) +
			fill(
				L.under(
					(x) => f.y + (118 - 34 * Math.exp(-(((x - f.w * 0.97) / (54 * f.u)) ** 2))) * f.u,
					f.w * 0.66,
					f.w + 40,
					f.y + 122 * f.u
				),
				'#d98178'
			) +
			group(f.w * 0.9, f.y + 92 * f.u, 0.95 * f.u, WATERS.lighthouse('#a8556a')) +
			strip(f, 118, '#e6a07c', 2, 0.6) +
			line(
				range(
					8,
					(i) =>
						`M${n(f.w * 0.6 - (34 - i * 2 + (i % 3) * 8) * f.u)} ${n(f.y + (124 + i * 6) * f.u)}h${n((68 - i * 4 + (i % 3) * 16) * f.u)}`
				).join(''),
				'#fff3cf',
				2 * f.u,
				'opacity=".8"'
			),
		stone: buoy('#ff7a33', '#d9501c'),
		trees: (list, j) =>
			j % 3 === 2
				? isle(
						wide(list) * 0.7,
						'#b98a5c',
						'#8d5f5a',
						list
							.map(([x, , h], i) =>
								i % 2
									? ''
									: group(x * 0.6, 0, 1, palm(h * 0.9, 'currentColor', '#ffc58a55', '#7d4a4a'))
							)
							.join(''),
						'#1b2b58'
					)
				: caps(list, '#fff3df'),
		finish: finish('#f6cf95', '#cf946a', '#e5402f', '#b0281f', '#fbb13c', '#1d8388', [
			'#7d2f3c',
			'#e2694a',
			'#5b2140',
			'#fbd08a'
		]),
		get end() {
			return [
				...shore(
					(list) =>
						isle(
							84,
							'#c98f5e',
							'#8d5f5a',
							list
								.map(([x, , h]) => group(x, 0, 1, palm(h, 'currentColor', '#ffc58a55', '#7d4a4a')))
								.join('')
						),
					() =>
						isle(
							74,
							'#c98f5e',
							'#8d5f5a',
							group(-4, 0, 1.8, P.village('#ffe9cf', '#8d4a5a', '#b8503f'))
						)
				)
			];
		},
		extras: [
			// The tail of a whale that goes under.
			stands(150, 0.45, 1.25, 80, () => {
				const d =
					'M-5 3C-5 -18 -8 -28 -13 -34C-28 -36 -38 -44 -42 -55C-28 -56 -10 -50 0 -39C10 -50 28 -56 42 -55C38 -44 28 -36 13 -34C8 -28 5 -18 5 3z';
				return (
					`<ellipse cx="0" cy="3" rx="30" ry="6" fill="#fff" opacity=".55"/>` +
					fill(d, '#2a4f86') +
					inside(d, fill('M0 -40C12 -50 28 -56 44 -56L30 -30L5 -24V6H0z', '#1b3869')) +
					fill(range(6, (i) => circle(-22 + i * 9, 4 + ((i * 3) % 4), 3.4)).join(''), '#fff')
				);
			}),
			stands(140, 0.4, 1.4, 70, () => WATERS.sail('#5b2140', '#fff3dc', '#ff9f7a')),
			stands(160, 0.4, 1.2, 80, () =>
				isle(40, '#a8705f', '#7d4a55', group(0, -2, 1.25, WATERS.lighthouse('#7d3a55')))
			),
			stands(135, 0.45, 1, 80, () =>
				[0, 1]
					.map((i) =>
						group(
							i * 44 - 22,
							i * 12,
							1 - i * 0.14,
							fill(
								'M-30 2C-26 -20 -4 -32 16 -24C24 -21 28 -15 34 -13C30 -10 25 -10 21 -11C22 -6 21 0 19 4z',
								'#4a69a8'
							) +
								fill('M21 -11C12 -12 -2 -8 -10 4H19C21 0 22 -6 21 -11z', '#d9c9dc') +
								fill('M-4 -27C-6 -35 -12 -39 -18 -40C-15 -34 -15 -29 -14 -23z', '#35508a') +
								dot([22, -16], 1.2, '#14224a') +
								`<ellipse cx="-6" cy="4" rx="32" ry="4.600" fill="#fff" opacity=".8"/>`
						)
					)
					.join('')
			),
			stands(130, 0.4, 1.25, 70, () => corner('#ffb13c', '#e28a1c'))
		]
	};

	/* ---- rowing ---- */
	/** A grass bank with people who look on. */
	const bank = (grass, edge, tones) => (list, j) =>
		isle(
			wide(list) + 8,
			grass,
			edge,
			ROUND('#e6ffc238', '#4b5a3c')(list) + crowd(-40, 30, 5 + j, tones, 1.5, () => 4)
		);
	/** 2,000 m: the regatta lake on a clear day. */
	const row2000 = {
		...SPORT.row,
		full: 0.72,
		name: '2,000 m race',
		place: 'Regatta',
		ink: '#0d3257',
		ground: ['#8cc8f0', '#3f8fd6', '#1c59a5'],
		wood: ['#5fa584', '#2f7a5c', '#175640'],
		rim: '#f0f9ff',
		dark: '#12407c',
		road: { top: ['#bfe2fa', '#86bdee', '#4f97dc'], edge: '#d6edfc', line: '#ffffff' },
		old: { top: '#5fa5e4', edge: '#f4fbff', line: '#ffffff' },
		sky: sky('#7ec3f2', '#b6def7', '#eef9ff'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 44 * f.u, '#fffbe6', '#fffdf0') +
			air(f, '#ffffff', '#d7ecfa', '#3a6fa0') +
			strip(f, 66, '#bfe3c4', 4, 12) +
			strip(f, 88, '#9ad3a6', 9, 7) +
			trees(
				range(Math.ceil(f.w / (19 * f.u)) + 1, (i) => [
					i * 19 * f.u,
					f.y + 124 * f.u,
					(30 + ((i * 13) % 19)) * f.u
				]),
				'#4f9f6d',
				'#73bb82',
				'#5b6b4c'
			) +
			// The stand, full of people.
			`<g transform="translate(${n(f.w * 0.5)} ${n(f.y + 124 * f.u)}) scale(${n(f.u)})">` +
			fill('M-104 -8L-88 -44H88L104 -8z', '#f4ead6') +
			crowd(-84, 84, 3, ['#f0533f', '#fbb13c', '#1d8388', '#6a56c8'], 1.1, () => -30) +
			crowd(-92, 92, 9, ['#1d8388', '#f2853c', '#6a56c8', '#e8568a'], 1.2, () => -19) +
			crowd(-98, 98, 14, ['#3f8fd6', '#f0533f', '#fbb13c', '#ffffff'], 1.3, () => -8) +
			fill('M-96 -46L-88 -58H88L96 -46z', '#f0533f') +
			line('M-88 -46V-8M-30 -46V-30M30 -46V-30M88 -46V-8', '#fff', 2.2) +
			fill(box(-108, -9, 216, 11), '#fff') +
			'</g>' +
			strip(f, 125, '#8cc8f0', 2, 0.6) +
			shine(f, 130, '#ffffff', 5),
		stone: buoy('#f0533f', '#c93a2c'),
		trees: bank('#7fc678', '#d9e8b0', ['#f0533f', '#fbb13c', '#1d8388', '#6a56c8']),
		// The finish: a tower, flags and a horn.
		finish: () =>
			isle(112, '#7fc678', '#d9e8b0', '') +
			fill(box(62, -84, 38, 84), '#fffaf0') +
			fill(box(84, -84, 16, 84), '#d6e4ee') +
			fill(box(56, -92, 50, 9), '#f0533f') +
			fill(
				range(3, (i) => box(67, -76 + i * 25, 12, 14) + box(85, -76 + i * 25, 10, 14)).join(''),
				'#3f8fd6'
			) +
			crowd(-84, -28, 4, ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8'], 1.9, () => -3) +
			crowd(28, 58, 8, ['#f0533f', '#1d8388', '#fbb13c', '#6a56c8'], 1.9, () => -3) +
			group(0, 0, 1, L.arch('#2f7fd0', '#1f5c9c')) +
			group(-66, 0, 1.6, L.flag('#fbb13c')) +
			group(81, -92, 1.1, L.flag('#1d8388')),
		get end() {
			return shore(
				(list) => this.trees(list, 1),
				() => this.trees(ROW, 3)
			);
		},
		extras: [
			// The umpire, standing in a motor boat.
			stands(
				160,
				0.4,
				1.3,
				80,
				() =>
					fill('M-38 -12H36C36 0 28 5 20 5H-26C-34 5 -38 -2 -38 -12z', '#fffaf0') +
					fill('M-38 -12H36C36 -9 35.500 -7 35 -5H-37.500C-38 -7 -38 -9 -38 -12z', '#f0533f') +
					fill('M-2 -12L4 -24H18L22 -12z', '#bfe2fa') +
					fill('M-20 -12C-21 -28 -19 -34 -14 -34C-9 -34 -7 -28 -8 -12z', '#123b6b') +
					dot([-14, -40], 5.4, '#fbdcc1') +
					fill('M-19.500 -41C-19 -47.500 -9 -47.500 -8.500 -41z', '#fff') +
					line('M-9 -28L6 -38', '#fbdcc1', 3.4) +
					fill('M5 -36L15 -48L19 -40z', '#fbb13c') +
					line('M-46 6H-30M-40 9H30', '#fff', 1.6, 'opacity=".8"')
			),
			stands(150, 0.45, 1.5, 70, () => WATERS.swan() + group(25, 8, 0.8, WATERS.swan())),
			stands(175, 0.35, 1.15, 100, () =>
				isle(
					58,
					'#7fc678',
					'#d9e8b0',
					group(0, 0, 1.3, WATERS.boathouse('#f4ead6', '#123b6b', '#2f7fd0'))
				)
			),
			// Another crew in the next lane.
			stands(190, 0.4, 0.62, 90, () => group(0, 0, 1, AFT.rower('gold', 'finish')))
		]
	};
	/** A row of old houses on a quay; what has the same color is one shape. */
	const houses = (walls, shade, roofs, glass) => {
		const wall = walls.map(() => '');
		const roof = roofs.map(() => '');
		let [dark, panes] = ['', ''];
		[
			[-50, 25, 56],
			[-25, 24, 72],
			[-1, 26, 50],
			[25, 24, 66]
		].forEach(([x, across, high], i) => {
			wall[i % walls.length] += box(x, -high, across, high);
			dark += box(x + across - 6, -high, 6, high);
			roof[i % roofs.length] +=
				i % 2
					? `M${x - 2} ${-high}H${x + across + 2}L${x + across / 2} ${-high - 19}z`
					: `M${x} ${-high}V${-high - 7}H${x + 5}V${-high - 14}H${x + 9}V${-high - 20}H${x + across - 9}V${-high - 14}H${x + across - 5}V${-high - 7}H${x + across}V${-high}z`;
			panes +=
				range(
					Math.floor((high - 14) / 15),
					(r) => box(x + 4, -high + 6 + r * 15, 5.5, 9) + box(x + 12.5, -high + 6 + r * 15, 5.5, 9)
				).join('') + box(x + 8, -11, 7, 11);
		});
		return (
			wall.map((d, i) => fill(d, walls[i])).join('') +
			fill(dark, shade) +
			roof.map((d, i) => fill(d, roofs[i])).join('') +
			fill(panes, glass)
		);
	};
	/** The head race: a long river through a town in autumn. */
	const head = {
		...SPORT.row,
		full: 0.85,
		name: 'Head race',
		place: '6 km river',
		ink: '#5a2415',
		ground: ['#e9b985', '#6fa39c', '#1f5f6c'],
		wood: ['#e08a4c', '#d9652c', '#a83f1f'],
		rim: '#fff3d8',
		dark: '#174450',
		road: { top: ['#f8dcb0', '#a9c9bb', '#5a9a9f'], edge: '#fdebcb', line: '#fff3d8' },
		old: { top: '#5fa3a6', edge: '#fff3d8', line: '#ffffff' },
		sky: sky('#ffc778', '#ffe0a8', '#fff5da'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 44 * f.u, '#fffae0', '#fff3cc') +
			air(f, '#fff3d8', '#ffe0b0', '#a8603a') +
			strip(f, 56, '#f5c98c', 4, 12) +
			strip(f, 82, '#eeb077', 9, 8) +
			`<g transform="translate(0 ${n(f.y + 124 * f.u)}) scale(${n(f.u * 0.62)})">` +
			range(Math.ceil(f.w / f.u / 0.62 / 102) + 1, (i) =>
				group(
					i * 102 + 20,
					0,
					1,
					houses(
						[
							['#f6dfba', '#e7a27a', '#f3c98f', '#d98468'],
							['#eebf92', '#f6dfba', '#dd9272', '#f3c98f']
						][i % 2],
						'#b5614a',
						['#a8472f', '#8a3a3a', '#b8582f'],
						'#7a3a3a'
					)
				)
			).join('') +
			group(f.w / f.u / 0.62 / 2 - 30, 0, 3.1, L.church('#f9e6c6', '#dba57f', '#8a3a3a')) +
			'</g>' +
			strip(f, 124, '#e9b985', 2, 0.6) +
			shine(f, 130, '#fff6df', 5),
		stone: buoy('#d9652c', '#b04a1c'),
		trees: (list, j) =>
			j % 3 === 1
				? quay(
						62,
						'#f1ddb9',
						'#b98a6a',
						group(
							0,
							-2,
							1,
							houses(
								['#f6dfba', '#e7a27a', '#f3c98f', '#d98468'],
								'#b5614a',
								['#a8472f', '#8a3a3a', '#b8582f'],
								'#6b3340'
							)
						)
					)
				: quay(wide(list), '#d9c98a', '#b98a6a', ROUND('#ffd98a4a', '#6b3a2a')(list)),
		// The last bridge, with everybody on it.
		finish: () =>
			group(0, 8, 2.5, WATERS.bridge('#f4dcc0', '#c79a78')) +
			crowd(
				-118,
				118,
				6,
				['#7d2f3c', '#1d8388', '#e2694a', '#6a56c8', '#fbb13c'],
				1.9,
				(x) => -30 + (x / 150) ** 2 * 18
			) +
			fill('M-40 -26H40V-12H-40z', '#fffaf0') +
			fill(range(10, (i) => box(-40 + i * 8, -26 + (i % 2) * 7, 8, 7)).join(''), '#3a2130') +
			group(-96, -20, 1.5, L.flag('#fbb13c')) +
			group(112, -20, 1.5, L.flag('#1d8388')),
		get end() {
			return shore(
				(list) => this.trees(list, 0),
				() => this.trees(ROW, 1)
			);
		},
		extras: [
			stands(
				160,
				0.4,
				1.15,
				100,
				() =>
					P.barge() + group(-6, -12, 0.9, P.trees([[0, 0, 20]], '#d9652c', '#f2963c', '#6b3a2a'))
			),
			stands(165, 0.35, 1.2, 100, () =>
				quay(
					50,
					'#d9c98a',
					'#b98a6a',
					group(0, 0, 1.25, WATERS.boathouse('#a8472f', '#3b2320', '#5b2a2a'))
				)
			),
			stands(140, 0.5, 1.5, 70, () => WATERS.swan()),
			stands(190, 0.4, 0.6, 90, () => AFT.rower('gold', 'catch')),
			stands(140, 0.5, 1.5, 70, () => P.duck() + group(18, 8, 0.9, P.duck('#8a6a4c', '#c6a27c')))
		]
	};
	/** A street lamp that is on. */
	const lamp = () =>
		dot([0, -61], 15, '#ffe08a', 'opacity=".22"') +
		line('M0 0V-55', '#14143c', 2.6) +
		fill('M-5 0H5L3 -6H-3zM-5.500 -66H5.500L4 -54H-4z', '#14143c') +
		fill('M-3.600 -64H3.600L2.600 -56H-2.600z', '#fff0b4') +
		fill('M-6.500 -66L0 -72L6.500 -66z', '#14143c');
	/** The half marathon on the machine: the lit town that you see through the window. */
	const rowhalf = {
		...SPORT.row,
		full: 0.85,
		name: 'Half marathon',
		place: 'On the machine',
		ink: '#ffffff',
		ground: ['#7d63b4', '#45408c', '#1d2058'],
		wood: ['#4a3f88', '#2c2b68', '#151744'],
		rim: '#d9c9ff',
		dark: '#0f1138',
		road: { top: ['#b79fe0', '#7f76c8', '#4f56a8'], edge: '#cfc0f2', line: '#ffe08a' },
		old: { top: '#6a68be', edge: '#ffe9b4', line: '#ffe9b4' },
		sky: sky('#2b2a72', '#6a4a9c', '#c47fb0'),
		far: (f) => {
			const roll = dice(6);
			const stars = fill(
				range(46, () =>
					circle(roll() * f.w, f.y - (150 - roll() * 190) * f.u, (0.5 + roll() * 0.9) * f.u)
				).join(''),
				'#fff',
				'opacity=".9"'
			);
			/** A row of towers, with lights in them. */
			const towers = (low, color, seed, full, lit) => {
				const dark = dice(seed);
				let [d, glass] = ['', ''];
				for (let x = -20; x < f.w + 20;) {
					const across = (15 + dark() * 18) * f.u * full;
					const high = (28 + dark() * 62) * f.u * full * (f.flat ? 0.7 : 1);
					const top = f.y + low * f.u - high;
					d += box(x, top, across + 0.6, high + 60 * f.u);
					if (dark() > 0.7) d += box(x + across * 0.44, top - 13 * f.u, across * 0.1, 14 * f.u);
					for (let row = top + 7 * f.u; row < f.y + low * f.u - 6 * f.u; row += 9 * f.u)
						for (let at = x + 3.5 * f.u; at < x + across - 5 * f.u; at += 6.5 * f.u)
							if (dark() > 0.5) glass += box(at, row, 2.6 * f.u, 3.8 * f.u);
					x += across + (dark() > 0.7 ? 5 * f.u : 0);
				}
				return fill(d, color) + fill(glass, lit, 'opacity=".9"');
			};
			const [mx, my] = [f.w * 0.8, f.sun ?? f.y - 16 * f.u];
			return (
				stars +
				dot([mx, my], 40 * f.u, '#fff3cf', 'opacity=".12"') +
				fill(
					`M${n(mx - 6 * f.u)} ${n(my - 22 * f.u)}A${n(22 * f.u)} ${n(22 * f.u)} 0 1 0 ${n(mx + 20 * f.u)} ${n(my + 10 * f.u)}A${n(18 * f.u)} ${n(18 * f.u)} 0 0 1 ${n(mx - 6 * f.u)} ${n(my - 22 * f.u)}z`,
					'#fff3cf'
				) +
				towers(114, '#6a4f9e', 5, 1.05, '#ffcf8a') +
				towers(126, '#3d3680', 12, 0.8, '#ffe08a') +
				strip(f, 125, '#7d63b4', 2, 0.6) +
				shine(f, 129, '#ffe08a', 5)
			);
		},
		stone: buoy('#fbb13c', '#d98a1c'),
		trees: (list, j) =>
			j % 2
				? quay(
						66,
						'#6a5aa8',
						'#33306e',
						group(
							0,
							-2,
							1,
							houses(
								['#5a4f9a', '#4a4188', '#6a5aa8', '#52478f'],
								'#2c2b68',
								['#25245c', '#1d1d4e'],
								'#ffd98a'
							)
						) + group(-64, 0, 1, lamp())
					)
				: quay(
						wide(list),
						'#5f6aa8',
						'#33306e',
						ROUND('#a9a0ff2e', '#151744')(list) + group(0, 4, 1, lamp())
					),
		finish: () =>
			quay(110, '#6a5aa8', '#33306e', '') +
			crowd(-76, -28, 4, ['#8fe3c8', '#ff8fa9', '#fbb13c', '#b6a8ff'], 1.9, () => -3) +
			crowd(28, 80, 8, ['#8fe3c8', '#ff8fa9', '#fbb13c', '#b6a8ff'], 1.9, () => -3) +
			group(0, 0, 1, L.arch('#ffb13c', '#e0861c')) +
			// Fireworks.
			[
				[-58, -112, '#ff8fa9'],
				[14, -134, '#ffe08a'],
				[74, -108, '#8fe3c8']
			]
				.map(([x, y, c], j) =>
					line(
						range(12, (i) => {
							const a = (i / 12) * 6.283 + j;
							const r = 20 + (i % 2) * 7;
							return `M${n(x + Math.cos(a) * 7)} ${n(y + Math.sin(a) * 7)}L${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r)}`;
						}).join(''),
						c,
						2.2
					)
				)
				.join(''),
		get end() {
			return shore(
				(list) => this.trees(list, 0),
				() => this.trees(ROW, 1)
			);
		},
		extras: [
			stands(
				165,
				0.4,
				1.15,
				100,
				() =>
					P.barge() +
					dot([-20, -16], 9, '#ffe08a', 'opacity=".3"') +
					dot([-20, -16], 2.6, '#fff0b4')
			),
			stands(150, 0.4, 1.2, 80, () =>
				quay(
					40,
					'#5f6aa8',
					'#33306e',
					group(-22, 0, 1, lamp()) + group(22, 0, 1, lamp()) + group(0, 0, 1.1, F.cat?.() ?? '')
				)
			),
			stands(140, 0.5, 1.5, 70, () => WATERS.swan()),
			stands(190, 0.4, 0.6, 90, () => AFT.rower('gold', 'finish'))
		]
	};
	const ALL = { swim1500, open3, open5, row2000, head, rowhalf };

	/* ---- the season as one long swell ---- */
	/**
	 * The water of a season, asked by SEASON.land: `layers` are the three bands, `points` the crest,
	 * `done` up to where it is behind you and `me` where you are.
	 */
	const season = (look, { w, h, layers, points, done = null, me = null, who = 'man' }) => {
		const u = h < 220 ? 0.62 : w > 600 ? 1.35 : 1;
		const y = L.heightOf(points);
		const swim = look.sport === 'swim';
		const [[sx], [gx, gy]] = [points[0], points[points.length - 1]];
		const whole = [[-12, points[0][1]], ...points, [w + 12, gy]];
		/** A line along the crest, `down` lower. */
		const track = (list, down = 0) =>
			`M${list.map(([a, b]) => `${n(a)} ${n(b + down)}`).join('L')}`;
		const behind = done === null ? [] : whole.slice(0, done + 2);
		const k = (swim ? 0.3 : 0.27) * u;
		const x = clamp(me === null ? sx + 60 * u : points[me][0], 84 * k * 1.3, w - 84 * k * 1.3);
		const half = 50 * k;
		const tilt = (Math.atan2(y(x + half) - y(x - half), half * 2) * 180) / Math.PI;
		const roll = dice(12);
		/** What floats on the crest. */
		const props = [
			[0.34, 0],
			[0.64, 1]
		]
			.map(([share, i]) => {
				const { art, size } = look.extras[i % look.extras.length];
				const px = w * share;
				return group(px, n(y(px) + 2 * u), n(size * 0.4 * u), art());
			})
			.join('');
		/** Lines in the water that follow the crest. */
		const flow = range(4, (i) => {
			let art = '';
			for (let at = roll() * 40; at < w; at += (50 + roll() * 60) * u)
				art += L.along((p) => y(p) + (11 + i * 10) * u, at, at + (18 + roll() * 30) * u, 5);
			return art;
		}).join('');
		return (
			props +
			fill(layers[0], look.ground[0]) +
			line(flow, look.rim, 1.3 * u, 'opacity=".55"') +
			fill(layers[1], look.ground[1]) +
			(swim
				? fill(
						range(14, (i) =>
							WATERS.fish(
								w * 0.52 + ((i % 5) * 13 + Math.floor(i / 5) * 7) * u,
								h - (30 - Math.floor(i / 5) * 8 - ((i * 5) % 4)) * u,
								0.8 * u
							)
						).join(''),
						look.rim,
						'opacity=".5"'
					)
				: line(
						range(
							16,
							() => `M${n(roll() * w)} ${n(h - (8 + roll() * 30) * u)}h${n((8 + roll() * 16) * u)}`
						).join(''),
						look.rim,
						1.3 * u,
						'opacity=".4"'
					)) +
			fill(layers[2], look.ground[2]) +
			line(track(whole), look.road.edge, 5 * u) +
			(behind.length > 1 ? line(track(behind), look.old.line, 5 * u) : '') +
			line(track(whole), '#fff', 1.6 * u, `stroke-dasharray="${n(0.1)} ${n(8 * u)}"`) +
			group(gx - 20 * u, gy + 2 * u, 0.42 * u, look.finish()) +
			`<g data-is="me" transform="translate(${n(x)} ${n(y(x))}) rotate(${n(tilt)}) scale(${Math.round(k * 1000) / 1000})">${
				swim
					? `<g transform="translate(-6 -5)">${W.swimmer('easy', who)}${WATERS.splash(-86, 1, 12, 3)}</g>`
					: `<g transform="translate(-60 -24)">${W.rower('drive', who, { long: 360 })}</g>`
			}</g>` +
			// The surface runs over who is in it.
			(swim ? line(track(whole, 0.6 * u), look.road.edge, 1.8 * u) : '')
		);
	};
	for (const look of Object.values(ALL)) Object.assign(look, { season: (f) => season(look, f) });
	return ALL;
})();
