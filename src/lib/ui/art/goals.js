// SPDX-License-Identifier: Apache-2.0
// The places of the goals, as far as the moving road and the season need them: the sky, the far
// land, the colors of the hills and what stands on them.
//
// `far` draws the land behind the hills for { w, h, y, u }: y is its top and u how large things are.
// `flat` is a low picture with a title above it, and `sun` the height of the sun there.
// Copied from docs/prototypes/home/app/goals.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
export const GOALS = (() => {
	const { cloud, birds, pines, trees, poplars, group, hotAir, box, circle, range } = P;
	const { fill, line, dice, n } = D;
	const { dot } = F;
	/** A row of trees of different heights, each [x, y, height]. */
	const ROW = [
		[-62, 0, 66],
		[-34, 4, 88],
		[-6, 0, 72],
		[24, 5, 94],
		[52, 1, 64]
	];
	/** A village around a church, in the colors of walls, their shade, roofs and windows. */
	const village = ([wall, shade, roof, lit] = ['#ffe6c4', '#dba57f', '#7d2f3c', '#ffd98a']) =>
		group(-46, 0, 1, L.house(wall, shade, roof, lit)) +
		group(34, 0, 1, L.house(wall, shade, roof, lit)) +
		group(-6, 4, 1.12, L.church(wall, shade, roof)) +
		group(-28, 14, 1.08, L.house(wall, shade, roof, lit)) +
		group(20, 16, 1.08, L.house(wall, shade, roof, lit));
	/** Warm evening light, orange peaks and dark pines: the Gran fondo. */
	const fondo = {
		name: 'Gran fondo',
		ink: '#3a1f0b',
		ground: ['#c65f45', '#8a3b41', '#4c2238'],
		wood: ['#a94c43', '#6a2a3c', '#2a0c20'],
		rim: '#ffd9a0',
		dark: '#3c1230',
		road: { top: ['#f0c193', '#dca083', '#c98a80'], edge: '#fff0d8', line: '#fff0d8' },
		old: { top: '#ffe2b6', edge: '#fff6e6', line: '#e9b98a' },
		sky: (w, h) => L.sky(w, h, '#ffc65c', '#ffd98f', '#ffeec6'),
		far: ({ w, h, y, u, wide, sun, flat, narrow = Math.min(1, (h * 1.7) / w) }) =>
			L.sun(w * 0.76, sun ?? y - 6 * u, 50 * u, '#fff6dc', '#fff1c9') +
			clouds({ w, y: y + 6 * u, u, flat }, '#fff3d4', '#ffe4b0') +
			flock({ w, y, u, flat }, '#b5674a') +
			[
				[0.93, 6, 0.42, 0.34, 5],
				[0.1, 4, 0.36, 0.4, 12],
				[0.37, 34, 0.24, 0.26, 21],
				[0.7, 30, 0.26, 0.24, 9]
			]
				.map(([x, dy, l, r, seed]) =>
					L.peak({
						x: w * x,
						y: y + (4 + dy) * u,
						base: y + 190 * u,
						left: w * l * narrow,
						right: w * r * narrow,
						seed,
						tones: ['#ffcb87', '#fcb873', '#f29f68', '#e98d5e'],
						snow: ['#fff8e8', '#ffdcb2'],
						cap: 0.36
					})
				)
				.join('') +
			`<g transform="translate(0 ${Math.round(y + 128 * u)})">${fill(
				L.under(
					L.waves(8, [
						[10 * u, 70 * u],
						[4 * u, 21 * u]
					]),
					-60,
					w + 60,
					h
				),
				'#e28a5c'
			)}</g>` +
			(flat ? '' : group(w * (wide ? 0.2 : 0.17), y - 22 * u, 0.9 * u, hotAir())),
		trees: (list) => pines(list, 'currentColor', '#ffb98a2e'),
		finish: () =>
			L.people(-66, -26, 3, ['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'], 1.9, () => -3) +
			L.people(28, 70, 8, ['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'], 1.9, () => -3) +
			group(0, 0, 1, L.arch('#e5301f', '#b0221a')) +
			group(-62, 0, 1.6, L.flag('#fbb13c')) +
			group(82, 0, 1.6, L.flag('#1d8388')),
		end: [
			{ aside: -330, deep: -0.02, size: 1, art: () => pines(ROW, 'currentColor', '#ffb98a2e') },
			{ aside: 300, deep: -0.02, size: 1.05, art: () => pines(ROW, 'currentColor', '#ffb98a2e') },
			{ aside: -150, deep: 0.02, size: 1.05, art: () => village() },
			{
				aside: -120,
				deep: 0.55,
				size: 1,
				art: () => pines(ROW.slice(1, 4), 'currentColor', '#ffb98a2e')
			},
			{
				aside: 170,
				deep: 0.42,
				size: 1.1,
				art: () => pines(ROW.slice(0, 4), 'currentColor', '#ffb98a2e')
			}
		],
		extras: [
			{
				aside: 150,
				deep: 0.3,
				size: 1.1,
				wide: 90,
				outside: true,
				art: () => L.chalet('#a94d3c', '#4f1c30', '#e9b98c', '#ffe39a')
			},
			{
				aside: 120,
				deep: 0.45,
				size: 1.1,
				wide: 80,
				outside: true,
				art: () =>
					group(-26, 0, 0.95, L.sheep('#ffe9d2', '#4a1a30')) +
					group(6, 9, 1.05, L.sheep('#fff3e2', '#4a1a30')) +
					group(-12, 18, 1.1, L.sheep('#fff3e2', '#4a1a30'))
			},
			{
				aside: 190,
				deep: 0.3,
				size: 1.2,
				wide: 130,
				outside: true,
				art: () => village()
			},
			{
				aside: 135,
				deep: 0.5,
				size: 1.15,
				wide: 80,
				outside: true,
				art: () => P.cow('#6d2c3a') + group(44, -14, 0.9, P.cow('#8a3b41'))
			},
			{
				aside: 170,
				deep: 0.35,
				size: 1,
				wide: 80,
				outside: true,
				art: () => P.hut('#c2674a', '#6b2f3d', '#e0a070', '#ffe9a6')
			}
		]
	};

	/* ---- pieces that several places share ---- */
	/** A soft row of hills over the whole width; the land below it is filled. */
	const ridge = ({ w, h, y, u }, low, color, seed, high = 10) =>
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
	/** Clouds left, in the middle and right. */
	const clouds = ({ w, y, u, flat }, light, shade) =>
		cloud(w * 0.03, y + (flat ? 34 : -6) * u, 1.4 * u, light, shade) +
		cloud(w * (flat ? 0.56 : 0.5), y + (flat ? 22 : -54) * u, 0.95 * u, light) +
		cloud(w * 0.86, y + 22 * u, 1.05 * u, light, shade);
	/** Three birds. */
	const flock = ({ w, y, u, flat }, color) =>
		birds(
			[
				[w * 0.42, y + (flat ? 24 : -14) * u],
				[w * 0.45, y + (flat ? 30 : -8) * u],
				[w * 0.39, y + (flat ? 32 : -6) * u]
			],
			color,
			u
		);
	/** Mountains in the distance; each [x, y, left, right, seed]. */
	const peaks = ({ w, h, y, u, narrow = Math.min(1, (h * 1.7) / w) }, tones, snow, cap = 0.36) =>
		[
			[0.93, 6, 0.42, 0.34, 5],
			[0.1, 4, 0.36, 0.4, 12],
			[0.37, 34, 0.24, 0.26, 21],
			[0.7, 30, 0.26, 0.24, 9]
		]
			.map(([x, dy, l, r, seed]) =>
				L.peak({
					x: w * x,
					y: y + (4 + dy) * u,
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
	/** Houses, towers and spires of a city, in one color, with lit windows if asked. */
	const skyline = ({ w, y, u, flat }, low, color, seed, full = 1, lit = '') => {
		const size = full * (flat ? 0.74 : 1);
		const roll = dice(seed);
		let [d, glass] = ['', ''];
		for (let x = -20; x < w + 20;) {
			const wide = (13 + roll() * 17) * u * size;
			const high = (26 + roll() * 56) * u * size;
			const top = y + low * u - high;
			d += box(x, top, wide + 0.6, high + 90 * u);
			const kind = roll();
			if (kind > 0.8)
				d += `M${n(x + wide * 0.2)} ${n(top)}L${n(x + wide / 2)} ${n(top - wide * 1.5)}L${n(x + wide * 0.8)} ${n(top)}z`;
			else if (kind > 0.6) d += box(x + wide * 0.44, top - 13 * u, wide * 0.1, 14 * u);
			else if (kind > 0.42) d += circle(x + wide / 2, top, wide * 0.42);
			for (let row = top + 7 * u; row < y + low * u - 6 * u; row += 9 * u)
				for (let at = x + 3.5 * u; at < x + wide - 5 * u; at += 6.5 * u)
					if (roll() > 0.45) glass += box(at, row, 2.6 * u, 3.8 * u);
			x += wide + (roll() > 0.7 ? 5 * u : 0);
		}
		return fill(d, color) + (lit ? fill(glass, lit) : '');
	};
	/** A finish: an arch with a flag on both sides and people who wait. */
	const finish =
		(arch, dark, left, right, tones, text = '') =>
		() =>
			L.people(-66, -26, 3, tones, 1.9, () => -3) +
			L.people(28, 70, 8, tones, 1.9, () => -3) +
			group(0, 0, 1, L.arch(arch, dark, text)) +
			group(-62, 0, 1.6, L.flag(left)) +
			group(82, 0, 1.6, L.flag(right));
	/** A thing on the outside of a bend: how far from the road, how deep on the hill, its size and room. */
	const stands = (aside, deep, size, wide, art) => ({
		aside,
		deep,
		size,
		wide,
		outside: true,
		art
	});
	/** What stands around the finish: a village or houses, and trees on both sides. */
	const around = (wood, houses) => [
		{ aside: -330, deep: -0.02, art: () => wood(ROW) },
		{ aside: 300, deep: -0.02, art: () => wood(ROW) },
		{ aside: -150, deep: 0.02, size: 1.05, art: houses },
		{ aside: -120, deep: 0.55, art: () => wood(ROW.slice(1, 4)) },
		{ aside: 170, deep: 0.42, size: 1.1, art: () => wood(ROW.slice(0, 4)) }
	];
	/** Trees by kind, in the color of their hill, with light on one side. */
	const PINES = (light) => (list) => pines(list, 'currentColor', light);
	/** Trees with a round crown. */
	const ROUND = (light, trunk) => (list) =>
		trees(
			list.map(([x, y, h]) => [x, y, h * 0.82]),
			'currentColor',
			light,
			trunk
		);
	/** Tall, narrow trees. */
	const SLIM = (light) => (list) => poplars(list, 'currentColor', light, 'currentColor', 0.05);
	/** Some hills with one kind of tree, some with the other. */
	const MIXED = (one, two) => (list, j) => (j % 3 === 1 ? two(list) : one(list));
	/** A street lamp. */
	const lamp = (dark, lit) =>
		dot([0, -61], 13, lit, 'opacity=".2"') +
		line('M0 0V-55', dark, 2.6) +
		fill('M-5 0H5L3 -6H-3zM-5.500 -66H5.500L4 -54H-4z', dark) +
		fill('M-3.600 -64H3.600L2.600 -56H-2.600z', lit) +
		fill('M-6.500 -66L0 -72L6.500 -66z', dark);
	/** Three town houses side by side. */
	const street = (walls, shade, roofs, glass) =>
		[
			[-38, 26, 58],
			[-12, 24, 70],
			[12, 28, 52]
		]
			.map(
				([x, wide, high], i) =>
					fill(box(x, -high, wide, high), walls[i % walls.length]) +
					fill(box(x + wide - 6, -high, 6, high), shade) +
					fill(
						i === 1
							? `M${x - 2} ${-high}H${x + wide + 2}L${x + wide / 2} ${-high - 17}z`
							: `M${x - 2} ${-high}H${x + wide + 2}L${x + wide - 3} ${-high - 11}H${x + 3}z`,
						roofs[i % roofs.length]
					) +
					fill(
						range(
							Math.floor((high - 18) / 14),
							(r) => box(x + 4.5, -high + 6 + r * 14, 5, 8) + box(x + 13, -high + 6 + r * 14, 5, 8)
						).join('') + box(x + 8, -12, 6, 12),
						glass
					)
			)
			.join('');
	/** People beside the road. */
	const crowd = (tones, seed) => () => L.people(-44, 44, seed, tones, 1.7, () => 0);

	/* ---- the other places ---- */
	/** Flat green land with mills and poplars: 100 km in one day. */
	const century = {
		name: '100 km ride',
		ink: '#10333f',
		ground: ['#86c97d', '#4c9a62', '#1f5c45'],
		wood: ['#4f9f63', '#28704e', '#123f33'],
		rim: '#eef9c4',
		dark: '#0f3d33',
		road: { top: ['#dfe6cb', '#c0ceb4', '#9db39d'], edge: '#fbfdec', line: '#fbfdec' },
		old: { top: '#fff0c4', edge: '#fffdf4', line: '#dcbf7f' },
		sky: (w, h) => L.sky(w, h, '#8fd6f2', '#c4ebf8', '#f1fbff'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 46 * f.u, '#fffbe6', '#fffdf0') +
			clouds(f, '#ffffff', '#dff2fb') +
			flock(f, '#3f7c93') +
			ridge(f, 96, '#c3e6b2', 4, 8) +
			poplars(
				range(Math.ceil(f.w / (11 * f.u)), (i) => [
					i * 11 * f.u,
					f.y + (112 + ((i * 7) % 5)) * f.u,
					(26 + ((i * 13) % 17)) * f.u
				]),
				'#86c391',
				'#a3d6a2',
				'#86c391',
				0.05
			) +
			ridge(f, 108, '#a5d794', 9, 5) +
			group(f.w * 0.17, f.y + 112 * f.u, 0.85 * f.u, P.mill('#8a5a4a', '#5d3a35', '#fff6e4', 18)),
		trees: MIXED(SLIM('#d9f5a038'), ROUND('#d9f5a038', '#12402f')),
		finish: finish('#2f7fd0', '#1f5c9c', '#fbb13c', '#e8483f', [
			'#1f5c9c',
			'#e8483f',
			'#123f33',
			'#fbd08a'
		]),
		end: around(SLIM('#d9f5a038'), () => village(['#fffaf0', '#dccfb4', '#c9503f', '#7fb7c6'])),
		extras: [
			stands(165, 0.3, 1.25, 90, () => P.mill('#8a5a4a', '#5d3a35', '#fff6e4', 30)),
			stands(135, 0.5, 1.15, 80, () => P.cow('#4a3a34') + group(44, -14, 0.9, P.cow('#8a5a4a'))),
			stands(190, 0.3, 1.2, 130, () => village(['#fffaf0', '#dccfb4', '#c9503f', '#7fb7c6'])),
			stands(
				130,
				0.45,
				1.2,
				80,
				() =>
					P.bale('#f6d98a', '#e3b95a', '#c7963f') +
					group(34, 9, 1.05, P.bale('#f6d98a', '#e3b95a', '#c7963f'))
			),
			stands(
				120,
				0.45,
				1.1,
				80,
				() =>
					group(-20, 0, 1, L.sheep()) +
					group(10, 9, 1.05, L.sheep()) +
					group(-8, 18, 1.1, L.sheep())
			)
		]
	};
	/** The coast at the end of the day: sea, sand and white houses. */
	const holiday = {
		name: 'Holiday rides',
		ink: '#5b1a2c',
		ground: ['#efb184', '#cf7468', '#7a2c3e'],
		wood: ['#b9685f', '#8a3f50', '#451427'],
		rim: '#ffe9c4',
		dark: '#5b1a2c',
		road: { top: ['#fbe0b8', '#efc3a0', '#d79b8c'], edge: '#fff7e6', line: '#fff7e6' },
		old: { top: '#fff0c4', edge: '#fffdf2', line: '#e6b472' },
		sky: (w, h) => L.sky(w, h, '#ffb3a1', '#ffc9a6', '#ffe6bd'),
		far: (f) => {
			const sea = f.y + 62 * f.u;
			return (
				L.sun(f.w * 0.72, sea - 10 * f.u, 48 * f.u, '#ffe27a', '#fff0b8') +
				clouds({ ...f, y: f.y - 26 * f.u }, '#ffe3d6', '#ffd0bd') +
				flock(f, '#a8505a') +
				fill(
					`M-40 ${n(sea)}L${n(f.w * 0.06)} ${n(sea - 44 * f.u)}L${n(f.w * 0.16)} ${n(sea - 50 * f.u)}L${n(f.w * 0.26)} ${n(sea - 30 * f.u)}L${n(f.w * 0.42)} ${n(sea)}z`,
					'#4f9fb0'
				) +
				fill(
					`M${n(f.w * 0.16)} ${n(sea - 50 * f.u)}L${n(f.w * 0.26)} ${n(sea - 30 * f.u)}L${n(f.w * 0.42)} ${n(sea)}H${n(f.w * 0.2)}z`,
					'#3b8598'
				) +
				fill(box(-60, sea, f.w + 120, f.h), '#1f8fa8') +
				fill(box(-60, sea, f.w + 120, 3 * f.u), '#7fd0dc') +
				fill(
					range(9, (i) => {
						const wide = (62 - i * 4) * f.u * (i % 2 ? 0.7 : 1);
						return box(f.w * 0.72 - wide / 2, sea + (5 + i * 8) * f.u, wide, 2.4 * f.u);
					}).join(''),
					'#ffe9a6'
				) +
				[
					[0.46, 20, 0.9],
					[0.14, 34, 1.15]
				]
					.map(([x, dy, k]) =>
						group(
							f.w * x,
							sea + dy * f.u,
							k * f.u,
							fill('M-14 -4H15L10 3H-10z', '#fff6ea') +
								fill('M-12 -1H13L10 3H-10z', '#e8483f') +
								fill('M1.500 -37C12 -26 14 -14 13 -7H1.500z', '#fffaf2') +
								fill('M-1.500 -32C-8 -22 -11 -13 -11.500 -7H-1.500z', '#ffd9c2')
						)
					)
					.join('')
			);
		},
		trees: ROUND('#ffd9a03a', '#5b1a2c'),
		finish: finish('#1f8fa8', '#15697d', '#fbb13c', '#e8483f', [
			'#7a2c3e',
			'#e8483f',
			'#1f8fa8',
			'#fbd08a'
		]),
		end: around(ROUND('#ffd9a03a', '#5b1a2c'), () =>
			village(['#fffaf2', '#f0cdb8', '#d0523f', '#5fa9ba'])
		),
		extras: [
			stands(165, 0.3, 1.1, 100, () => P.mas('#fff1dc', '#e9bf9f', '#c9503f', '#3f6f5a')),
			stands(
				130,
				0.5,
				1.1,
				80,
				() =>
					fill('M-3 0L1 -44H4L1 0z', '#8a4a44') +
					fill('M-32 -34C-26 -58 28 -62 36 -40C14 -46 -12 -44 -32 -34z', '#e8483f') +
					fill('M-12 -39C-8 -52 0 -56 4 -56C8 -52 14 -46 14 -42C4 -43 -4 -42 -12 -39z', '#fff6ea') +
					fill('M20 -2H52L58 -14H54L49 -5H20z', '#fff6ea')
			),
			stands(190, 0.3, 1.2, 130, () => village(['#fffaf2', '#f0cdb8', '#d0523f', '#5fa9ba'])),
			stands(
				130,
				0.45,
				1.1,
				80,
				() =>
					group(-18, 0, 1, L.sheep('#fff3e2', '#5b1a2c')) +
					group(12, 9, 1.05, L.sheep('#fff3e2', '#5b1a2c'))
			),
			stands(150, 0.35, 1.05, 90, () => P.mas('#ffe6c4', '#dba57f', '#a93f3a', '#33604e'))
		]
	};
	/** Blue high mountains with snow: days in a row uphill. */
	const mountain = {
		name: 'Mountain stage race',
		ink: '#ffffff',
		ground: ['#4a7cc0', '#264d8c', '#142e58'],
		wood: ['#33619f', '#1c3f75', '#0a1c3c'],
		rim: '#d6e6ff',
		dark: '#081a3a',
		road: { top: ['#c4d6ef', '#9db5db', '#7c95c4'], edge: '#f2f7ff', line: '#f2f7ff' },
		old: { top: '#ffe9b0', edge: '#fffaf0', line: '#dcae58' },
		sky: (w, h) => L.sky(w, h, '#2456a6', '#5a8ad0', '#bcd6f5'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 10 * f.u, 34 * f.u, '#fff6dc', '#dfeafb') +
			clouds(f, '#dfeafb', '#bfd4f2') +
			flock(f, '#dfeafb') +
			peaks(f, ['#8fb0e2', '#7ea1d8', '#5880c2', '#456bae'], ['#ffffff', '#d3e2f8'], 0.46) +
			ridge(f, 128, '#5f8fd0', 8),
		trees: PINES('#bcd6ff30'),
		finish: finish('#e5301f', '#b0221a', '#fbb13c', '#ffffff', [
			'#142e58',
			'#e8483f',
			'#fbb13c',
			'#dfeafb'
		]),
		end: around(PINES('#bcd6ff30'), () => village(['#eef4ff', '#b9cbe6', '#1b3a6d', '#ffe08a'])),
		extras: [
			stands(150, 0.3, 1.1, 90, () => L.chalet('#7a4a5a', '#142e58', '#c9d8ee', '#ffe08a')),
			stands(
				120,
				0.45,
				1.1,
				80,
				() =>
					group(-26, 0, 0.95, L.sheep('#eef4ff', '#142e58')) +
					group(6, 9, 1.05, L.sheep('#ffffff', '#142e58')) +
					group(-12, 18, 1.1, L.sheep('#ffffff', '#142e58'))
			),
			stands(190, 0.3, 1.2, 130, () => village(['#eef4ff', '#b9cbe6', '#1b3a6d', '#ffe08a'])),
			stands(170, 0.35, 1, 80, () => P.hut('#8a5a5a', '#142e58', '#c9d8ee', '#ffe08a')),
			stands(135, 0.5, 1.15, 80, () => P.cow('#142e58') + group(44, -14, 0.9, P.cow('#7a4a5a')))
		]
	};
	/** Over the river into a green city: the half marathon. */
	const half = {
		name: 'Half marathon',
		ink: '#0b443e',
		run: true,
		ground: ['#63b7a0', '#23806f', '#0b443e'],
		wood: ['#3a9382', '#155f54', '#062f2b'],
		rim: '#e6faf0',
		dark: '#04302b',
		road: { top: ['#e4efe2', '#bfd4c7', '#93b0a4'], edge: '#fffdf4', line: '#fffdf4' },
		old: { top: '#fff0c0', edge: '#fffdf4', line: '#dcbb62' },
		sky: (w, h) => L.sky(w, h, '#bfe5d6', '#d9f1e6', '#f4fbf4'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 16 * f.u, 42 * f.u, '#fffdf0', '#fffdf4') +
			clouds({ ...f, y: f.y - 20 * f.u }, '#ffffff', '#e3f4ec') +
			flock(f, '#4f9f8d') +
			skyline(f, 104, '#aadcc9', 3, 1.25) +
			skyline(f, 118, '#86c9b3', 7, 0.95, '#e6faf0') +
			ridge(f, 112, '#7cc4ac', 8, 5),
		trees: ROUND('#d9f5e63a', '#062f2b'),
		finish: finish('#f2b02e', '#c98716', '#e8483f', '#1b7466', [
			'#0b443e',
			'#e8483f',
			'#f2b02e',
			'#e6faf0'
		]),
		end: around(ROUND('#d9f5e63a', '#062f2b'), () =>
			street(['#fff6ea', '#f7d9c0', '#e6f2e4'], '#cfc4ac', ['#c9574a', '#2f6f66'], '#5fa598')
		),
		extras: [
			stands(165, 0.3, 1.2, 100, () =>
				street(['#fff6ea', '#f7d9c0', '#e6f2e4'], '#cfc4ac', ['#c9574a', '#2f6f66'], '#5fa598')
			),
			stands(74, 0.4, 1.05, 30, () => lamp('#0b443e', '#ffe9a0')),
			stands(140, 0.42, 1, 70, crowd(['#0b443e', '#e8483f', '#f2b02e', '#e6faf0'], 4)),
			stands(170, 0.3, 1.2, 100, () =>
				street(['#e6f2e4', '#fff6ea', '#f3c9a8'], '#c6bfa6', ['#2f6f66', '#c9574a'], '#5fa598')
			),
			stands(74, 0.5, 1.05, 30, () => lamp('#0b443e', '#ffe9a0'))
		]
	};
	/** A big city full of people: the marathon. */
	const marathon = {
		name: 'Marathon',
		ink: '#1e1249',
		run: true,
		ground: ['#9f8be2', '#543ca8', '#1e1249'],
		wood: ['#7863c8', '#3a2885', '#110a30'],
		rim: '#efe8ff',
		dark: '#120a30',
		road: { top: ['#e2dbf6', '#beb1e4', '#9486c8'], edge: '#fcfaff', line: '#fcfaff' },
		old: { top: '#ffe6ac', edge: '#fffaf0', line: '#dcab52' },
		sky: (w, h) => L.sky(w, h, '#e9e4fb', '#ddd3fa', '#fbeef0'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 16 * f.u, 42 * f.u, '#fbb13c', '#ffe3b0') +
			clouds({ ...f, y: f.y - 20 * f.u }, '#ffffff', '#efe9fd') +
			flock(f, '#8a76cc') +
			skyline(f, 104, '#d3c8f5', 13, 1.3) +
			skyline(f, 118, '#b7a7ea', 5, 1, '#fff0d0') +
			ridge(f, 112, '#ac9ae6', 8, 5),
		trees: ROUND('#e2d8ff3a', '#110a30'),
		finish: finish('#f0533f', '#b3271c', '#fbb13c', '#46319d', [
			'#1e1249',
			'#f0533f',
			'#fbb13c',
			'#efe8ff'
		]),
		end: around(ROUND('#e2d8ff3a', '#110a30'), () =>
			street(['#fff3e6', '#f3d2c8', '#efe8ff'], '#d6c3d8', ['#c2466a', '#46319d'], '#8a76cc')
		),
		extras: [
			stands(140, 0.42, 1, 70, crowd(['#1e1249', '#f0533f', '#fbb13c', '#efe8ff'], 6)),
			stands(165, 0.3, 1.2, 100, () =>
				street(['#fff3e6', '#f3d2c8', '#efe8ff'], '#d6c3d8', ['#c2466a', '#46319d'], '#8a76cc')
			),
			stands(74, 0.4, 1.05, 30, () => lamp('#1e1249', '#ffe9a0')),
			stands(150, 0.42, 1, 70, crowd(['#efe8ff', '#c2466a', '#fbb13c', '#1e1249'], 11)),
			stands(170, 0.3, 1.2, 100, () =>
				street(['#efe8ff', '#fff3e6', '#f6dcae'], '#cdbfd8', ['#46319d', '#c2466a'], '#8a76cc')
			)
		]
	};
	/** A path through green mountains: the trail stage race. */
	const trail = {
		name: 'Trail stage race',
		ink: '#1b3d2a',
		run: true,
		trail: true,
		ground: ['#8fbd6c', '#3f7446', '#1b3d2a'],
		wood: ['#5f9457', '#2b5a38', '#0e2a1c'],
		rim: '#f1f9c8',
		dark: '#0e2a1c',
		road: { top: ['#e6cf9c', '#d3b482', '#b8966c'], edge: '#8f6f4c', line: '#8f6f4c' },
		old: { top: '#fdeec6', edge: '#c9a46c', line: '#c9a46c' },
		sky: (w, h) => L.sky(w, h, '#cfe29a', '#e6f0c0', '#f7f9e0'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 44 * f.u, '#fffbe0', '#fffbe6') +
			clouds(f, '#fbfdee', '#e6f0c4') +
			flock(f, '#5c8f55') +
			peaks(f, ['#bcd992', '#abcd84', '#8fb970', '#7ca863'], ['#f7fbe6', '#dcebb8'], 0.2) +
			ridge(f, 122, '#a3ca7c', 8),
		trees: MIXED(PINES('#d8f0a030'), ROUND('#d8f0a03a', '#0e2a1c')),
		finish: finish('#e8553a', '#b53a24', '#fbb13c', '#fffaf0', [
			'#1b3d2a',
			'#e8553a',
			'#fbb13c',
			'#f1f9c8'
		]),
		end: around(PINES('#d8f0a030'), () => village(['#fffaf0', '#dccfb4', '#a8553d', '#ffe9a6'])),
		extras: [
			stands(170, 0.35, 1, 80, () => P.hut('#a8653d', '#5d3a2a', '#c7ceb4', '#ffe9a6')),
			stands(
				110,
				0.5,
				1.3,
				60,
				() =>
					fill('M-20 0L-17 -11L-6 -18L8 -16L18 -7L21 0z', '#8f9c86') +
					fill('M-6 -18L8 -16L18 -7L21 0H4L0 -8z', '#6f7d68') +
					fill('M-17 -11L-6 -18L0 -8L-9 -4z', '#b3bfa6') +
					group(30, 4, 0.55, fill('M-20 0L-14 -12L4 -16L18 -7L21 0z', '#9aa790'))
			),
			stands(
				120,
				0.45,
				1.1,
				80,
				() =>
					group(-26, 0, 0.95, L.sheep()) +
					group(6, 9, 1.05, L.sheep()) +
					group(-12, 18, 1.1, L.sheep())
			),
			stands(
				72,
				0.45,
				1.05,
				34,
				() =>
					fill(box(-2, -52, 4.4, 52), '#7a5236') +
					fill('M-4 -46H20L27 -40L20 -34H-4z', '#e8553a') +
					fill('M4 -32H-18L-25 -26L-18 -20H4z', '#fffaf0')
			),
			stands(150, 0.3, 1.1, 90, () => L.chalet('#a8653d', '#5d3a2a', '#dfe3cb', '#ffe9a6'))
		]
	};
	/** Your own road over the fields, to the pin on the map. */
	const route = {
		name: 'Your route',
		ink: '#17212b',
		ground: ['#93bd62', '#467c4c', '#17463f'],
		wood: ['#5f9650', '#2c6148', '#0b2e2a'],
		rim: '#fdf3b8',
		dark: '#0b2e2a',
		road: { top: ['#f0e6c4', '#d8cda9', '#b5ae90'], edge: '#fffbe8', line: '#fffbe8' },
		old: { top: '#ffd9cf', edge: '#e23a2a', line: '#e23a2a' },
		sky: (w, h) => L.sky(w, h, '#f7c948', '#fbdc7c', '#fff3c8'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y - 6 * f.u, 46 * f.u, '#fffbe6', '#fff6d0') +
			clouds(f, '#fff6d8', '#fbe3a0') +
			flock(f, '#a9812a') +
			ridge(f, 92, '#e9cf6c', 14, 13) +
			ridge(f, 112, '#c3c465', 8, 9),
		trees: MIXED(ROUND('#f6f0a03a', '#0b2e2a'), SLIM('#f6f0a033')),
		finish: () =>
			`<ellipse cx="0" cy="1" rx="26" ry="5" fill="#0b2e2a" opacity=".3"/>` +
			group(
				0,
				0,
				1.7,
				fill('M0 0C-3 -13 -15 -20 -15 -33A15 15 0 0 1 15 -33C15 -20 3 -13 0 0z', '#e23a2a') +
					fill('M0 0C3 -13 15 -20 15 -33A15 15 0 0 0 5 -47C9 -36 5 -18 0 0z', '#b3271c') +
					dot([0, -33], 6, '#fffaf0')
			),
		end: around(ROUND('#f6f0a03a', '#0b2e2a'), () =>
			village(['#fffaf0', '#dccfb4', '#c9503f', '#7fb7c6'])
		),
		extras: [
			stands(165, 0.3, 1.1, 100, () => P.mas('#fff6e4', '#dccfa9', '#c9503f', '#2c6148')),
			stands(135, 0.5, 1.15, 80, () => P.cow('#4a3a34') + group(44, -14, 0.9, P.cow('#8a5a4a'))),
			stands(190, 0.3, 1.2, 130, () => village(['#fffaf0', '#dccfb4', '#c9503f', '#7fb7c6'])),
			stands(
				130,
				0.45,
				1.2,
				80,
				() =>
					P.bale('#fbe08a', '#e8be52', '#c7963f') +
					group(34, 9, 1.05, P.bale('#fbe08a', '#e8be52', '#c7963f'))
			),
			stands(165, 0.3, 1.25, 90, () => P.mill('#8a5a4a', '#5d3a35', '#fff6e4', 40))
		]
	};
	/** Around the city in the evening, without an event: getting fitter. */
	const fitness = {
		name: 'Get fitter',
		ink: '#4c100a',
		ground: ['#e0573a', '#a5301c', '#4c100a'],
		wood: ['#b53f28', '#741d10', '#2b0705'],
		rim: '#ffd2b0',
		dark: '#2b0705',
		road: { top: ['#fbc8a8', '#e59c80', '#c47460'], edge: '#ffefe2', line: '#ffefe2' },
		old: { top: '#ffe2a8', edge: '#fffaf0', line: '#e5a352' },
		sky: (w, h) => L.sky(w, h, '#ff7a56', '#ff9d76', '#ffcfa6'),
		far: (f) =>
			L.sun(f.w * 0.76, f.sun ?? f.y + 4 * f.u, 48 * f.u, '#ffe9b8', '#ffdca0') +
			clouds({ ...f, y: f.y - 20 * f.u }, '#ffc3a0', '#ffae88') +
			flock(f, '#a5301c') +
			skyline(f, 104, '#f58a64', 17, 1.25) +
			skyline(f, 118, '#e8694a', 23, 0.95, '#ffe2a8') +
			ridge(f, 112, '#e4623f', 8, 5),
		trees: ROUND('#ffb98a33', '#2b0705'),
		finish: finish('#1d8388', '#0f565f', '#fbb13c', '#fff0e2', [
			'#4c100a',
			'#1d8388',
			'#fbb13c',
			'#ffd2b0'
		]),
		end: around(ROUND('#ffb98a33', '#2b0705'), () =>
			street(['#fff0e2', '#ffd2b0', '#ffe2c4'], '#dfa98c', ['#8f2412', '#1d8388'], '#ffe08a')
		),
		extras: [
			stands(165, 0.3, 1.2, 100, () =>
				street(['#fff0e2', '#ffd2b0', '#ffe2c4'], '#dfa98c', ['#8f2412', '#1d8388'], '#ffe08a')
			),
			stands(74, 0.4, 1.05, 30, () => lamp('#2b0705', '#ffe9a0')),
			stands(
				130,
				0.45,
				1.2,
				70,
				() =>
					line('M-20 0V-12M20 0V-12', '#2b0705', 2.6) +
					fill('M-26 -14H26V-10H-26zM-26 -28H26V-23H-26zM-26 -21H26V-17H-26z', '#8f2412')
			),
			stands(170, 0.3, 1.2, 100, () =>
				street(['#ffe2c4', '#fff0e2', '#ffd2b0'], '#dfa98c', ['#1d8388', '#8f2412'], '#ffe08a')
			),
			stands(74, 0.5, 1.05, 30, () => lamp('#2b0705', '#ffe9a0'))
		]
	};
	return { fondo, century, holiday, mountain, half, marathon, trail, route, fitness };
})();
