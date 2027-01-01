// SPDX-License-Identifier: Apache-2.0
// The six goals of the water sports as posters, each for a wide tile on a phone, a tall strip on a
// computer and a small tile in an opened goal.
// Copied from docs/prototypes/home/../water/posters.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
export const WATERPOSTERS = (() => {
	const { fill, line, n, limb } = D;
	const { WHO, inside, dot, leaf, flat } = F;
	const { range, box, circle, group, cloud, birds, pines, trees, bunting, ridge, crags, spread } =
		P;

	/** The shape of a poster: tall, wide or small, and where its words end. */
	const form = (w, h) => {
		const tall = h > w * 2;
		const small = !tall && w < 130;
		return { w, h, tall, small, top: tall ? 108 : small ? 38 : 58 };
	};
	/** A view with [0, 0] of the drawing at x, y of the poster and k pixels per centimetre. */
	const look = (f, { x, y, k, foot = -20, peak = -80, steps = [[1, 0.6]] }) => ({
		move: `translate(${n(x)} ${n(y)}) scale(${Math.round(k * 1000) / 1000})`,
		v: {
			x0: -x / k,
			x1: (f.w - x) / k,
			y0: -y / k,
			y1: (f.h - y) / k,
			clear: (f.top - y) / k,
			foot,
			peak,
			steps,
			who: 'man',
			water: 0.6,
			dark: false,
			rise: () => 0
		}
	});
	/** Place poster artwork in the coordinate system chosen for that poster. */
	const scene = (move, art) => `<g transform="${move}">${art}</g>`;
	/** A swimmer in the water of a poster, with the surface and the foam over them. */
	const swims = (v, pose, who, veil, w = WATERS.swell(0, 1.6, 17, 1)) =>
		W.swimmer(pose, who) +
		fill(WATERS.below(v, w, v.y1 + 20), veil, 'opacity=".08"') +
		line(WATERS.across(v, w), '#fff', 2) +
		WATERS.splash(-86, w(-86) + 1, 15, 3) +
		WATERS.splash(84, w(84) + 1, 7, 6, '#fff', true);
	/** Only what you see of a swimmer far away: a cap, an arm and some foam. */
	const faraway = (x, y, s, cap, arm = true) =>
		group(
			x,
			y,
			s,
			(arm ? line('M-16 -1C-15 -16 -11 -19 -6 -17L4 -11', '#eebf9b', 5) : '') +
				fill('M-30 1C-26 -6 -12 -7 -8 1z', '#fbdcc1') +
				fill('M-8 1C-9 -12 11 -13 11 1z', cap) +
				fill('M-36 2C-30 -3 -22 0 -18 -1C-10 -3 0 1 8 -1C14 -3 18 0 20 2z', '#fff')
		);

	/** A swimmer from above, moving to the right; `side` is the arm that reaches, 1 or -1. */
	const above = (c, side = 1) => {
		const her = !!c.tail;
		/** Turns the drawing over when the other arm reaches. */
		const y = (v) => v * side;
		const skin = c.skin;
		const wet = c.skinShade;
		const body = `M-46 ${y(-12)}C-30 ${y(-15)} -18 ${y(-13)} -6 ${y(-14)}C6 ${y(-16)} 14 ${y(-20)} 20 ${y(-21)}C27 ${y(-18)} 29 ${y(-8)} 28 0C29 ${y(8)} 26 ${y(17)} 18 ${y(20)}C10 ${y(19)} 2 ${y(15)} -8 ${y(14)}C-20 ${y(13)} -32 ${y(15)} -46 ${y(12)}z`;
		/** A hand with the fingers together. */
		const hand = (p, a) =>
			`<ellipse cx="${n(p[0])}" cy="${n(p[1])}" rx="8" ry="3.800" transform="rotate(${a} ${n(p[0])} ${n(p[1])})" fill="${wet}"/>`;
		return (
			// The wake.
			fill(
				`M-118 -18C-150 -26 -170 -20 -196 -24C-176 -8 -176 8 -196 24C-170 18 -150 24 -118 16C-104 9 -104 -9 -118 -18z`,
				'#fff',
				'opacity=".55"'
			) +
			fill(
				range(11, (i) => circle(-122 - i * 7, ((i * 13) % 27) - 13, 4 + (i % 3) * 2.4)).join(''),
				'#fff',
				'opacity=".8"'
			) +
			fill(
				limb([-44, y(-6)], [-84, y(-9)], 7.5, 5.4) +
					limb([-84, y(-9)], [-116, y(-7)], 5.4, 3.4) +
					leaf([-112, y(-9)], [-124, y(-13)], [-136, y(-9)], 4),
				wet
			) +
			fill(
				limb([-44, y(6)], [-82, y(8)], 7.5, 5.4) +
					limb([-82, y(8)], [-112, y(12)], 5.4, 3.4) +
					leaf([-108, y(12)], [-120, y(17)], [-132, y(14)], 4),
				skin
			) +
			// The arm that pulls, under the body.
			fill(
				limb([18, y(17)], [12, y(38)], 5.6, 4.4) + limb([12, y(38)], [-14, y(42)], 4.4, 3),
				wet
			) +
			hand([-20, y(42)], 180) +
			fill(body, skin) +
			inside(
				body,
				(her
					? fill(`M-50 -24H8C12 -12 12 12 8 24H-50z`, c.kit) +
						line('M4 -14L24 -8M4 14L24 8', c.kit, 4) +
						line('M-14 -24V24', c.white, 4, flat) +
						line('M-9.500 -24V24', c.yellow, 1.2, flat)
					: fill('M-50 -24H-24V24H-50z', c.kitDark) +
						line('M-24 -24V24', c.kit, 2.6, flat) +
						line('M-20 0H22', c.skinDeep, 1, 'opacity=".4"')) +
					line(
						`M-46 ${y(14)}C-20 ${y(13)} 0 ${y(16)} 20 ${y(20)}`,
						her ? c.kitDark : c.skinShade,
						5,
						'opacity=".7"'
					)
			) +
			(her
				? ''
				: fill(
						limb([-42, y(-7)], [-62, y(-8)], 8.4, 7) + limb([-42, y(7)], [-60, y(8)], 8.4, 7),
						c.kitDark
					)) +
			// The arm that reaches.
			fill(
				limb([19, y(-17)], [46, y(-24)], 6, 4.6) + limb([46, y(-24)], [76, y(-14)], 4.6, 3),
				skin
			) +
			hand([83, y(-11)], y(18)) +
			fill('M28 -6H40V6H28z', skin) +
			`<ellipse cx="44" cy="0" rx="14" ry="11" fill="${c.yellow}"/><path d="M31 0H58" stroke="#fff" stroke-width="3"/><path d="M34 ${y(7)}C42 ${y(11)} 52 ${y(9)} 57 ${y(3)}" fill="none" stroke="${c.yellowDark}" stroke-width="3" stroke-linecap="round"/>` +
			line(`M60 -9C66 -6 66 6 60 9M52 -16C74 -12 74 12 52 16`, '#fff', 2, 'opacity=".8"')
		);
	};

	const ART = {
		/** 1,500 m: three lanes of a pool from above. */
		swim1500(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.42 : small ? 0.3 : 0.4;
			const lane = 82;
			const angle = tall ? -72 : -18;
			const mid = tall
				? [w * 0.5, h * 0.62]
				: [w * (small ? 0.56 : 0.58), h * (small ? 0.66 : 0.66)];
			const long = tall ? 1100 : 420;
			/** Draw one pool lane rope with alternating colored floats. */
			const ropes = (y) =>
				line(`M${-long} ${y}H${long}`, '#fff', 2) +
				range(
					Math.ceil((long * 2) / 9),
					(i) =>
						`<rect x="${-long + i * 9}" y="${y - 3.6}" width="7.600" height="7.200" rx="1.600" fill="${Math.floor(i / 7) % 2 ? '#fffaf0' : y === lane / 2 || y === -lane / 2 ? '#fbb13c' : '#f0533f'}"/>`
				).join('');
			const roll = D.dice(3);
			return (
				L.sky(w, h, '#a5f0ee', '#4fd3dc', '#1fa9c0') +
				`<g transform="translate(${n(mid[0])} ${n(mid[1])}) rotate(${angle}) scale(${k})">` +
				fill(
					range(5, (i) => box(-long, -lane * 2 + i * lane - 7, long * 2, 14)).join(''),
					'#15778f',
					'opacity=".55"'
				) +
				line(
					range(
						tall ? 180 : 90,
						() => `M${n(-long + roll() * long * 2)} ${n(-220 + roll() * 440)}q8 -6 16 0t16 0`
					).join(''),
					'#fff',
					2,
					'opacity=".38"'
				) +
				range(6, (i) => ropes(-lane * 2.5 + i * lane)).join('') +
				(tall
					? group(-10, 0, 1, above(WHO.woman)) +
						group(-170, lane, 1, above(WHO.gold, -1)) +
						group(150, -lane, 1, above(WHO.man, -1)) +
						group(-330, -lane, 1, above(WHO.rose))
					: group(6, 0, 1, above(WHO.woman)) + group(-64, lane, 1, above(WHO.man, -1)) + '') +
				`</g>` +
				// Calm water under the words.
				(() => {
					const name = D.id('calm');
					return `<linearGradient id="${name}" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#a5f0ee" stop-opacity=".92"/><stop offset="1" stop-color="#8fe9ea" stop-opacity="0"/></linearGradient><rect width="${w}" height="${f.top + 14}" fill="url(#${name})"/>`;
				})()
			);
		},
		/** 3 km: a lake, a field of caps and the orange buoy they all swim to. */
		open3(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.5 : small ? 0.5 : 0.62;
			const { v, move } = look(f, {
				x: tall ? w * 0.46 : small ? w * 0.5 : w * 0.5,
				y: tall ? h * 0.7 : h * (small ? 0.72 : 0.74),
				k,
				foot: tall ? -70 : -34,
				peak: tall ? -250 : -74
			});
			const shore = v.foot;
			/** The big buoy of the course. */
			const buoy = (x, y, s) =>
				group(
					x,
					y,
					s,
					`<ellipse cx="0" cy="2" rx="27" ry="4" fill="#0c4a63" opacity=".35"/>` +
						fill(
							'M0 -58C5 -58 7 -54 9 -50L25 -6C27 0 22 3 16 3H-16C-22 3 -27 0 -25 -6L-9 -50C-7 -54 -5 -58 0 -58z',
							'#ff7a33'
						) +
						fill('M0 -58C5 -58 7 -54 9 -50L25 -6C27 0 22 3 16 3H6C12 -10 6 -40 0 -58z', '#dc5a1c') +
						line('M-17 -24C-6 -19 6 -19 17 -24', '#fff', 7) +
						line('M-9 -47L-19 -18', '#ffb184', 3)
				);
			const caps = ['#f0533f', '#fbb13c', '#ffffff', '#6a56c8', '#1d8388'];
			return scene(
				move,
				P.sky(v, '#a9d8f7', '#fff0d2') +
					dot([v.x1 - (tall ? 60 : 44), v.clear + (tall ? 50 : 4)], tall ? 30 : 17, '#fffbe6') +
					cloud(v.x0 + 10, v.clear + (tall ? 70 : 16), tall ? 1.2 : 0.8, '#fff') +
					crags(
						{ ...v, x1: v.x1 + 40 },
						shore - (tall ? 62 : 20),
						tall ? 74 : 26,
						tall ? 26 : 24,
						4,
						'#a9bfe0'
					) +
					crags(
						{ ...v, x1: v.x1 + 40 },
						shore - (tall ? 24 : 9),
						tall ? 40 : 16,
						17,
						9,
						'#7f9fd0'
					) +
					pines(
						spread(v, 8, 21, (x, r) => [x, shore + 1, 11 + r() * 9]),
						'#2f6b7a',
						'#3f8391'
					) +
					WATERS.deepening(v, shore, 4, ['#8fd0e0', '#3c9dbb'], 6) +
					WATERS.ripples(v, shore + 3, -3, 6, 27, '#e9fbff', 1.2) +
					range(tall ? 16 : small ? 6 : 9, (i) =>
						faraway(
							v.x0 + 14 + ((i * 47) % Math.round(v.x1 - v.x0 - 20)),
							shore + (tall ? 12 + i * 2.9 : 9 + i * 1.5),
							(tall ? 0.34 : 0.3) + i * 0.022,
							caps[i % 5],
							i % 2 === 0
						)
					).join('') +
					buoy(tall ? 76 : small ? 78 : 112, tall ? -30 : -11, tall ? 1.15 : small ? 0.72 : 0.84) +
					fill(WATERS.below(v, WATERS.swell(0, 1.6, 17, 1), v.y1 + 20), '#2b86a8') +
					WATERS.deepening(v, 6, v.y1, ['#2b86a8', '#15587c']) +
					(tall
						? fill(WATERS.below(v, WATERS.swell(150, 12, 30, 2), v.y1 + 20), '#1a6385') +
							fill(
								range(15, (i) =>
									WATERS.fish(
										-62 + (i % 5) * 20 + Math.floor(i / 5) * 9,
										84 + Math.floor(i / 5) * 13 + ((i * 5) % 4),
										1.1
									)
								).join(''),
								'#9fd6df',
								'opacity=".7"'
							) +
							fill(WATERS.below(v, WATERS.swell(196, 12, 24, 0.4), v.y1 + 20), '#124e70') +
							WATERS.kelp(
								spread(v, 24, 83, (x, r) => [x, v.y1 + 6, 50 + r() * 60]),
								'#1c7a78'
							)
						: '') +
					swims(v, 'steady', 'woman', '#39b3c9')
			);
		},
		/** 5 km: a small swimmer, a whole sea and a whale below. */
		open5(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.42 : small ? 0.34 : 0.4;
			const { v, move } = look(f, {
				x: tall ? w * 0.5 : small ? w * 0.52 : w * 0.62,
				y: tall ? h * 0.36 : h * (small ? 0.48 : 0.5),
				k,
				foot: -14
			});
			const s = tall ? 1.75 : small ? 1.5 : 1.9;
			const whale =
				fill(
					'M-92 6C-80 -16 -40 -28 4 -24C40 -21 62 -10 84 -8C92 -16 100 -24 112 -26C110 -16 106 -8 98 -2C106 2 112 8 116 18C104 18 94 12 86 4C60 14 30 24 -10 26C-50 28 -86 24 -92 6z',
					'#2a5d92'
				) +
				fill(
					'M-92 6C-86 12 -60 14 -30 12C0 10 30 10 60 9C36 20 14 25 -10 26C-50 28 -86 24 -92 6z',
					'#9cc3dd'
				) +
				line(
					'M-84 15C-64 19 -44 19 -26 17M-80 19.500C-62 24 -44 23 -28 21M-70 23.500C-56 26 -44 26 -32 25',
					'#5f93ba',
					1.3
				) +
				fill('M-30 14C-26 30 -14 42 2 46C2 34 -6 20 -12 12z', '#1d4876') +
				fill('M30 -18C34 -28 42 -32 48 -32C48 -26 46 -20 44 -15z', '#2a5d92') +
				dot([-66, 3], 2, '#0d2c4c') +
				line('M-90 7C-80 10 -70 9 -62 7', '#0d2c4c', 1);
			/** Draw a small shoal beneath the open-water poster surface. */
			const fishes = (x, y, count, color) =>
				fill(
					range(count, (i) =>
						WATERS.fish(
							x + (i % 5) * 14 + Math.floor(i / 5) * 7,
							y + Math.floor(i / 5) * 10 + ((i * 5) % 4),
							0.9
						)
					).join(''),
					color,
					'opacity=".8"'
				);
			return scene(
				move,
				P.sky(v, '#ffb27d', '#ffe9b4') +
					dot([v.x0 + (v.x1 - v.x0) * (tall ? 0.66 : 0.7), v.foot - 4], tall ? 52 : 36, '#fff6d8') +
					(tall ? cloud(v.x0 + 14, v.foot - 76, 1.3, '#ffd3a4') : '') +
					birds(
						[
							[v.x0 + 40, v.foot - 34],
							[v.x0 + 52, v.foot - 40],
							[v.x0 + 56, v.foot - 30]
						],
						'#a8485a',
						1.3
					) +
					WATERS.deepening(v, v.foot, 4, ['#f4b27f', '#2f8fae'], 6) +
					WATERS.ripples(v, v.foot + 2, -2, 8, 27, '#fff3cf', 1.4) +
					fill(WATERS.below(v, WATERS.swell(0, 2, 21, 1), v.y1 + 20), '#1c7f9f') +
					(WATERS.deepening(
						v,
						8,
						v.y1,
						tall ? ['#1c7f9f', '#115a86', '#0b3765', '#08244b'] : ['#1c7f9f', '#0f4a78']
					) ?? '') +
					fill(
						range(
							4,
							(i) =>
								`M${n(v.x0 + 20 + i * (v.x1 - v.x0) * 0.27)} 3h16L${n(v.x0 - 30 + i * (v.x1 - v.x0) * 0.27)} ${n(v.y1)}h-46z`
						).join(''),
						'#fff',
						'opacity=".07"'
					) +
					(tall
						? fishes(-70, 190, 13, '#8fd0cf') + fishes(0, 560, 8, '#4d86b5')
						: small
							? ''
							: fishes(-150, 40, 8, '#8fd0cf')) +
					group(
						tall ? -10 : small ? -6 : -36,
						tall ? 390 : small ? 118 : 104,
						tall ? 1.05 : small ? 1.15 : s * 0.72,
						whale
					) +
					WATERS.bubbles(tall ? -60 : -90, tall ? 340 : 74, 30, tall ? 110 : 40, 12, 4) +
					swims(v, 'easy', 'man', '#39b3c9', WATERS.swell(0, 2, 21, 1))
			);
		},
		/** 2,000 m: two boats side by side between the buoys, the stand full. */
		row2000(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.42 : small ? 0.36 : 0.47;
			const { v, move } = look(f, {
				x: tall ? w * 0.24 : small ? w * 0.3 : w * 0.36,
				y: tall ? h * 0.72 : h * (small ? 0.74 : 0.72),
				k,
				foot: tall ? -110 : -60
			});
			const shore = v.foot;
			/** Draw a receding line of course buoys across the poster. */
			const buoys = (y, r, step, off) =>
				range(Math.ceil((v.x1 - v.x0) / step) + 1, (i) =>
					dot([v.x0 + off + i * step, y], r, i % 4 ? '#ffe9a8' : '#ff5d47')
				).join('');
			/** One boat in its lane, with a line of foam. */
			const boat = (x, y, s, pose, who) =>
				group(
					x,
					y,
					s,
					line('M-220 25.500H260', '#fff', 2.4, 'opacity=".8"') + W.rower(pose, who, { long: 560 })
				);
			return scene(
				move,
				P.sky(v, '#7ec3f2', '#dff3fb') +
					cloud(v.x0 + 12, v.clear + (tall ? 60 : 12), tall ? 1.3 : 0.9, '#fff') +
					(tall ? cloud(v.x1 - 70, v.clear + 130, 1.1, '#fff') : '') +
					ridge(v, shore - (tall ? 46 : 22), 7, 40, 1, '#a9d8b4') +
					trees(
						spread(v, 26, 4, (x, r) => [x, shore - 8, 30 + r() * 14]),
						'#4f9f6d',
						'#73bb82',
						'#5b6b4c'
					) +
					// The stand with the crowd.
					fill(box(v.x0 - 8, shore - 20, v.x1 - v.x0 + 16, 22), '#f4ead6') +
					P.crowd(v, shore - 7, ['#f0533f', '#fbb13c', '#1d8388', '#6a56c8'], 5) +
					P.crowd(v, shore + 2, ['#1d8388', '#f2853c', '#6a56c8', '#e8568a'], 23) +
					fill(box(v.x0 - 8, shore - 4, v.x1 - v.x0 + 16, 7), '#fff') +
					bunting([v.x0 - 4, shore - (tall ? 64 : 46)], [v.x1 + 4, shore - (tall ? 70 : 50)], 9, [
						'#f0533f',
						'#fbb13c',
						'#fff',
						'#1d8388'
					]) +
					WATERS.deepening(v, shore + 3, v.y1, ['#6fb8ea', '#2f7fcb', '#1b559f']) +
					WATERS.ripples(v, shore + 7, v.y1, 4, 27, '#d3ecff', 1.4) +
					buoys(shore + 12, 2, 26, 4) +
					boat(tall ? 62 : small ? 50 : 96, tall ? -52 : -26, 0.72, 'drive', 'gold') +
					buoys(tall ? -14 : 2, 3, 34, 15) +
					(tall ? '' : '') +
					boat(0, tall ? 34 : 14, 1, 'catch', 'woman') +
					WATERS.splash(138, tall ? 92 : 70, 11, 4) +
					buoys(tall ? 128 : 92, 5, 52, 26) +
					(tall ? buoys(230, 7, 74, 10) : '')
			);
		},
		/** The head race: one long river in autumn, under the bridges of a town. */
		head(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.44 : small ? 0.38 : 0.5;
			const { v, move } = look(f, {
				x: tall ? w * 0.26 : small ? w * 0.28 : w * 0.34,
				y: tall ? h * 0.74 : h * (small ? 0.76 : 0.75),
				k,
				foot: tall ? -60 : -26
			});
			const shore = v.foot;
			const wide = v.x1 - v.x0;
			/** Draw one simple waterfront house at the requested position and height. */
			const house = (x, hh, wall, roof) =>
				fill(box(x, shore - hh, 22, hh), wall) +
				fill(
					`M${x - 2} ${shore - hh + 1}L${x + 11} ${shore - hh - 15}L${x + 24} ${shore - hh + 1}z`,
					roof
				) +
				fill(
					range(
						Math.floor(hh / 13),
						(i) =>
							box(x + 4, shore - hh + 5 + i * 12, 4.5, 6) +
							box(x + 13, shore - hh + 5 + i * 12, 4.5, 6)
					).join(''),
					'#5b2f3c'
				);
			const b = tall ? 1.9 : small ? 1.5 : 1.9;
			return scene(
				move,
				P.sky(v, '#ffcf87', '#fff1cf') +
					dot([v.x0 + wide * 0.78, v.clear + (tall ? 70 : 16)], tall ? 34 : 20, '#fffae0') +
					(tall ? cloud(v.x0 + 12, v.clear + 50, 1.3, '#fff3d8') : '') +
					ridge(v, shore - (tall ? 80 : 30), 8, 34, 1, '#f2b777') +
					range(Math.ceil(wide / 25) + 1, (i) =>
						house(
							v.x0 - 6 + i * 25,
							26 + ((i * 17) % 23) + (tall ? 20 : 0),
							['#f6dfba', '#e7a27a', '#f3c98f', '#d98468'][i % 4],
							['#a8472f', '#8a3a3a', '#b8582f'][i % 3]
						)
					).join('') +
					trees(
						spread(v, 30, 8, (x, r) => [x, shore, 30 + r() * 12]),
						'#d9652c',
						'#f2963c',
						'#6b3a2a'
					) +
					WATERS.deepening(v, shore, v.y1, ['#e8a86a', '#4f8f95', '#1f5d6b']) +
					fill(
						spread(v, 12, 8, (x, r) => `M${n(x - 6)} ${shore}q6 ${n(16 + r() * 14)} 12 0z`).join(
							''
						),
						'#d9652c',
						'opacity=".45"'
					) +
					group(
						v.x0 + wide * (tall ? 0.5 : 0.62),
						shore + 5,
						b,
						WATERS.bridge('#f4dcc0', '#c79a78')
					) +
					fill(
						`M${n(v.x0 + wide * (tall ? 0.5 : 0.62) - 62 * b)} ${shore + 5}q${n(62 * b)} ${n(22 * b)} ${n(124 * b)} 0z`,
						'#6b4a4a',
						'opacity=".25"'
					) +
					WATERS.ripples(v, shore + 8, v.y1, 4.5, 27, '#ffe9c4', 1.3) +
					(tall ? group(60, -20, 0.5, W.rower('finish', 'gold', { long: 520 })) : '') +
					group(
						0,
						tall ? 46 : 12,
						1,
						line('M-220 25.500H260', '#fff', 2.2, 'opacity=".8"') +
							W.rower('catch', 'man', { long: 560 })
					) +
					WATERS.splash(138, tall ? 104 : 68, 11, 4) +
					// Leaves on the water.
					fill(
						range(tall ? 26 : 11, (i) =>
							leaf(
								[v.x0 + ((i * 53) % Math.round(wide)), 52 + ((i * 31) % Math.round(v.y1 - 44))],
								[v.x0 + ((i * 53) % Math.round(wide)) + 4, 48 + ((i * 31) % Math.round(v.y1 - 44))],
								[v.x0 + ((i * 53) % Math.round(wide)) + 9, 53 + ((i * 31) % Math.round(v.y1 - 44))],
								2
							)
						).join(''),
						'#f2963c'
					)
			);
		},
		/** The half marathon on the rowing machine: 21,097 m and the window stays dark. */
		rowhalf(f) {
			const { w, h, tall, small } = f;
			const k = tall ? 0.46 : small ? 0.44 : 0.64;
			const floor = tall ? h * 0.78 : h * (small ? 0.86 : 0.86);
			const s = tall ? 1 : small ? 0.55 : 0.72;
			const roll = D.dice(6);
			const [wx, wy, ww, wh] = tall
				? [14, 128, 82, 118]
				: small
					? [50, 44, 46, 36]
					: [116, 42, 46, 42];
			const pane = box(wx, wy, ww, wh);
			/** A shelf with what you need for an hour and a half. */
			const shelf = group(
				tall ? 22 : 16,
				tall ? 292 : small ? 74 : 92,
				tall ? 1 : 0.62,
				fill(box(-10, 0, 62, 4), '#5a2f57') +
					fill('M0 0V-13H9V0z', '#fffaf0') +
					line('M9 -10C14 -10 14 -4 9 -4', '#fffaf0', 1.8) +
					fill('M17 0V-18C17 -20 19 -20 19 -22H24C24 -20 26 -20 26 -18V0z', '#8fe3c8') +
					fill('M33 0L31 -9H47L45 0z', '#f0533f') +
					fill(
						[
							[-7, -14],
							[-2, -24],
							[4, -25],
							[9, -13]
						]
							.map(([x, y]) => leaf([39, -8], [39 + x * 0.5, y * 0.7 - 4], [39 + x, y], 3))
							.join(''),
						'#3fae8c'
					)
			);
			return (
				L.sky(w, h, '#b06bb8', '#9a559f', '#86468d') +
				line(
					range(Math.ceil(w / 15), (i) => `M${i * 15 + 7} 0V${n(floor)}`).join(''),
					'#8f4d96',
					1
				) +
				fill(box(wx - 4 * s, wy - 4 * s, ww + 8 * s, wh + 8 * s), '#fff0e2') +
				inside(
					pane,
					fill(pane, '#2f3a86') +
						fill(
							range(16, () =>
								circle(wx + roll() * ww, wy + roll() * wh * 0.7, 0.5 + roll() * 0.7)
							).join(''),
							'#fff'
						) +
						dot([wx + ww * 0.7, wy + wh * 0.3], 8 * s, '#fff3cf') +
						dot([wx + ww * 0.7 - 4 * s, wy + wh * 0.3 - 2 * s], 7 * s, '#2f3a86') +
						fill(
							range(9, (i) =>
								box(wx + (i * ww) / 8 - 3, wy + wh * (0.66 + ((i * 5) % 4) * 0.07), ww / 9, wh)
							).join(''),
							'#1c2258'
						) +
						fill(
							range(12, () => box(wx + roll() * ww, wy + wh * (0.76 + roll() * 0.2), 1.6, 2)).join(
								''
							),
							'#ffe08a'
						)
				) +
				line(
					`M${n(wx + ww / 2)} ${n(wy)}V${n(wy + wh)}M${n(wx)} ${n(wy + wh * 0.46)}H${n(wx + ww)}`,
					'#fff0e2',
					3 * s
				) +
				fill(box(wx - 7 * s, wy + wh + 3 * s, ww + 14 * s, 5 * s), '#f3c9dc') +
				(small ? '' : tall ? shelf : '') +
				fill(box(-10, floor - 7 * s, w + 20, 7 * s), '#f3c9dc') +
				fill(box(-10, floor, w + 20, h), '#4f2452') +
				fill(box(-10, floor + 9 * s, w + 20, 1.6), '#5f3062') +
				`<ellipse cx="${n(w * 0.5)}" cy="${n(floor + 7 * s)}" rx="${n(w * (tall ? 0.52 : 0.47))}" ry="${n(6 * s)}" fill="#8fe3c8" opacity=".85"/>` +
				(tall
					? `<ellipse cx="${n(w * 0.6)}" cy="${n(floor + 75)}" rx="40" ry="5" fill="#321335" opacity=".6"/>` +
						group(w * 0.6, floor + 74, 1.7, F.cat())
					: '') +
				`<g transform="translate(${n(w * (tall ? 0.5 : 0.5) - 32 * k)} ${n(floor + 4 * s - 33.5 * k)}) scale(${k})">${W.machine(small || tall ? 'drive' : 'finish', 'woman', { screen: '#8fe3c8' })}</g>`
			);
		}
	};
	/** The color of the words on each poster. */
	const INK = {
		swim1500: '#07353d',
		open3: '#12344f',
		open5: '#5a1f2c',
		row2000: '#0d3257',
		head: '#5a2415',
		rowhalf: '#ffffff'
	};
	/** One poster for a box of w by h pixels. */
	const draw = (name, w, h) => ART[name](form(w, h));

	/** The water of one lane from above: light that dances, the black line and the rope under it. */
	const waterOf = (w, h, seed, near) => {
		const roll = D.dice(seed + 3);
		const y = h * (near ? 0.68 : 0.5);
		const floats = range(Math.ceil(w / 15) + 1, (i) => {
			const red = Math.floor(i / 4) % 2;
			return `<rect x="${i * 15 - 6}" y="${n(h - 8)}" width="12.500" height="8" rx="3.200" fill="${red ? '#f0533f' : '#fffaf0'}"/><rect x="${i * 15 - 6}" y="${n(h - 3.4)}" width="12.500" height="3.400" rx="1.700" fill="${red ? '#b0281f' : '#d8cdb8'}"/>`;
		}).join('');
		return (
			fill(
				box(-10, y - (near ? 8 : 4), w + 20, near ? 16 : 8),
				'#0d5a6c',
				`opacity="${near ? 0.3 : 0.2}"`
			) +
			line(
				range(Math.ceil((w * h) / 2600), () => {
					const [x, yy, s] = [roll() * w, roll() * (h - 14), 0.7 + roll() * 0.7];
					return `M${n(x)} ${n(yy)}q${n(7 * s)} ${n(-5 * s)} ${n(14 * s)} 0t${n(14 * s)} 0`;
				}).join(''),
				'#fff',
				1.4,
				`opacity="${near ? 0.6 : 0.3}"`
			) +
			`<rect x="-4" y="${n(h - 5.4)}" width="${w + 8}" height="2" fill="#0d5a6c"/>` +
			floats
		);
	};
	/**
	 * One lane of the card to read at the pool, w by h pixels; `i` counts the lanes. The lane you are in
	 * also gets you, the man or the woman of `who`; the group around you has the class `you`.
	 */
	const lane = (w, h, i, who = null) =>
		waterOf(w, h, i, !!who) +
		(who
			? `<g class="you"><g transform="translate(${n(w * 0.68)} ${n(h * 0.68)}) scale(${n(Math.min(1.5, (0.3 * w) / 90, (h - 76) / 92))})">${above(WHO[who], i % 2 ? -1 : 1)}</g></g>`
			: '');
	return { draw, INK, above, lane };
})();
