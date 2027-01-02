// SPDX-License-Identifier: Apache-2.0
// The places of home prototype 16: one for every kind of day. Units are centimetres, as in
// figures.js, so the land and the rider share one scale. The highest hills are the workout itself:
// as wide as it is long, as high as it is hard.
// Copied from docs/prototypes/home/places.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
export const P = (() => {
	const { fill, line, n, at, dice, id } = D;
	const { leaf, inside, dot, ring } = F;
	/** Keeps a number between a and b. */
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	/** A list made by calling `fn` for 0, 1, 2 and so on. */
	const range = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));

	/* ---- small things ---- */
	const circle = (x, y, r) =>
		`M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0z`;
	/** A rectangle as a path. */
	const box = (x, y, w, h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
	/** A shape with straight sides through a list of points. */
	const poly = (points) => `M${points.map(at).join('L')}z`;
	/** A flat-bottomed cloud. */
	const cloud = (x, y, s, color = '#fff', shade = '') => {
		/** A size of the cloud, scaled along. */
		const u = (v) => n(v * s);
		const d = `M${n(x)} ${n(y)}a${u(6)} ${u(6)} 0 0 1 ${u(3)} ${u(-11)}a${u(11)} ${u(11)} 0 0 1 ${u(20)} ${u(-5)}a${u(9)} ${u(9)} 0 0 1 ${u(15)} ${u(6)}a${u(5.4)} ${u(5.4)} 0 0 1 ${u(4)} ${u(10)}z`;
		return (
			fill(d, color) +
			(shade
				? line(
						`M${n(x + 4 * s)} ${n(y - 1.4 * s)}h${u(30)}M${n(x + 14 * s)} ${n(y - 5 * s)}h${u(12)}`,
						shade,
						n(1.5 * s)
					)
				: '')
		);
	};
	/** Birds, far away. */
	const birds = (list, color, s = 1) =>
		line(
			list
				.map(
					([x, y]) =>
						`M${n(x - 4 * s)} ${n(y - 1.6 * s)}q${n(2.4 * s)} ${n(-1.4 * s)} ${n(4 * s)} ${n(1.6 * s)}q${n(1.6 * s)} ${n(-3 * s)} ${n(4 * s)} ${n(-1.6 * s)}`
				)
				.join(''),
			color,
			0.8 * s
		);
	/** Tufts of grass along a line, in one shape. */
	const grass = (list, color) =>
		fill(
			list
				.map(([x, y, s]) =>
					[-1, -0.45, 0.1, 0.6, 1]
						.map((i) =>
							leaf(
								[x + i * s * 0.16, y],
								[x + i * s * 0.3, y - s * 0.6],
								[x + i * s * 0.62, y - s * (1 - Math.abs(i) * 0.3)],
								s * 0.09
							)
						)
						.join('')
				)
				.join(''),
			color
		);
	/** Slim poplars, bent by the wind; each [x, y, height]. */
	const poplars = (list, dark, light, trunk = dark, lean = 0.06) => {
		/** The crown of one tree, from a share `a` to a share `b` of its height. */
		const crown = (x, y, h, a, b) => {
			const t = x + h * lean;
			return `M${n(x)} ${n(y - h * 0.14)}C${n(x - h * a)} ${n(y - h * 0.24)} ${n(t - h * a * 0.9)} ${n(y - h * 0.8)} ${n(t)} ${n(y - h)}C${n(t + h * b * 0.9)} ${n(y - h * 0.8)} ${n(x + h * b)} ${n(y - h * 0.24)} ${n(x)} ${n(y - h * 0.14)}z`;
		};
		return (
			line(
				list
					.map(([x, y, h]) => `M${n(x)} ${n(y)}L${n(x + h * lean * 0.3)} ${n(y - h * 0.4)}`)
					.join(''),
				trunk,
				1.5
			) +
			fill(list.map(([x, y, h]) => crown(x, y, h, 0.15, 0.13)).join(''), dark) +
			fill(
				list.map(([x, y, h]) => crown(x - h * 0.012, y - h * 0.05, h * 0.9, 0.12, -0.02)).join(''),
				light
			)
		);
	};
	/** Pines in four tiers; each [x, y, height]. */
	const pines = (list, dark, light) => {
		/** One side of a pine, as four tiers. */
		const tiers = (x, y, h, side) =>
			range(4, (i) => {
				const [top, low, w] = [
					y - h * (1 - i * 0.2),
					y - h * (0.62 - i * 0.175),
					h * (0.12 + i * 0.05)
				];
				return side
					? `M${n(x)} ${n(top)}L${n(x - w)} ${n(low)}Q${n(x - w * 0.5)} ${n(low + h * 0.02)} ${n(x - w * 0.16)} ${n(low - h * 0.02)}z`
					: `M${n(x)} ${n(top)}L${n(x + w)} ${n(low)}Q${n(x)} ${n(low + h * 0.05)} ${n(x - w)} ${n(low)}z`;
			}).join('');
		return (
			fill(
				list
					.map(([x, y, h]) => box(x - h * 0.025, y - h * 0.12, h * 0.05, h * 0.13) + tiers(x, y, h))
					.join(''),
				dark
			) + (light ? fill(list.map(([x, y, h]) => tiers(x, y, h, true)).join(''), light) : '')
		);
	};
	/** Round trees; each [x, y, height]. */
	const trees = (list, dark, light, trunk) =>
		line(
			list
				.map(
					([x, y, h]) =>
						`M${n(x)} ${n(y)}V${n(y - h * 0.5)}M${n(x)} ${n(y - h * 0.34)}l${n(h * 0.1)} ${n(-h * 0.12)}`
				)
				.join(''),
			trunk,
			2.2
		) +
		fill(
			list
				.map(
					([x, y, h]) =>
						circle(x, y - h * 0.7, h * 0.29) +
						circle(x - h * 0.2, y - h * 0.52, h * 0.2) +
						circle(x + h * 0.21, y - h * 0.54, h * 0.19) +
						circle(x + h * 0.02, y - h * 0.46, h * 0.18)
				)
				.join(''),
			dark
		) +
		fill(
			list
				.map(
					([x, y, h]) =>
						circle(x - h * 0.07, y - h * 0.76, h * 0.19) +
						circle(x - h * 0.24, y - h * 0.56, h * 0.12) +
						circle(x + h * 0.16, y - h * 0.6, h * 0.09)
				)
				.join(''),
			light
		);
	/** The line on top of the hills: the road over them. */
	const crest = (s, color) => line(s.crest, color, 1.5);
	/** A soft far ridge. */
	const ridge = (v, y, amp, wave, off, color) => {
		let d = `M${n(v.x0 - 6)} ${v.foot + 60}`;
		for (let x = v.x0 - 6; x <= v.x1 + 6; x += 6)
			d += `L${n(x)} ${n(y - amp * (Math.sin(x / wave + off) + 0.42 * Math.sin((x / wave) * 2.3 + off * 2)))}`;
		return fill(`${d}V${v.foot + 60}z`, color);
	};
	/** The sky of a place, by day or by night. */
	const sky = (v, day, noon) => {
		const [top, low] = v.dark ? ['#2b3a86', '#a597dd'] : [day, noon];
		const name = id('sky');
		return `<linearGradient id="${name}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient><rect x="${n(v.x0 - 60)}" y="${n(v.y0 - 4)}" width="${n(v.x1 - v.x0 + 120)}" height="${n(v.foot - v.y0 + 8)}" fill="url(#${name})"/>`;
	};
	/** The ground from one height down to the next, following the slope of the road. */
	const band = (v, y, color) =>
		fill(
			`M${n(v.x0 - 60)} ${n(y + v.rise(v.x0 - 60))}L${n(v.x1 + 60)} ${n(y + v.rise(v.x1 + 60))}V${n(v.y1 + 60)}H${n(v.x0 - 60)}z`,
			color
		);
	/** The height of the road at x, with `y` added. */
	const on = (v, x, y = 0) => y + v.rise(x);
	/** Things along the whole width: `fn` gets the place and a dice for each. */
	const spread = (v, step, seed, fn) => {
		const roll = dice(seed);
		const list = [];
		for (let x = v.x0 - 10; x < v.x1 + 10; x += step * (0.6 + roll() * 0.8)) list.push(fn(x, roll));
		return list;
	};
	/** A drawing moved to x, y and scaled by s. */
	const group = (x, y, s, inner, more = '') =>
		`<g transform="translate(${n(x)} ${n(y)}) scale(${s}) ${more}">${inner}</g>`;

	/* ---- buildings and animals, each on [0, 0] ---- */
	/** A mountain hut with a stone foot and lit windows. */
	const hut = (wall, roof, stone, lit) =>
		fill(box(-17, -7, 34, 7), stone) +
		fill(box(-16, -18, 32, 11), wall) +
		fill('M-21 -17L-13 -29H13L21 -17z', roof) +
		fill(box(6, -34, 4.5, 8), stone) +
		fill(box(-12, -15, 5, 5) + box(-3, -15, 5, 5) + box(6, -15, 5, 5), lit) +
		line('M-9.500 -15v5M-.500 -15v5M8.500 -15v5M-16 -12.500H16', wall, 0.7, 'opacity=".5"') +
		fill(box(-3, -7, 5, 7), roof);

	/** A Flemish post mill; the sails stand still at `turn` degrees. */
	const mill = (wood, dark, sail, turn = 18) => {
		/** One sail of the mill, turned by some degrees. */
		const arm = (deg) =>
			`<g transform="translate(0 -37) rotate(${deg})">${line('M0 0V-30', dark, 1.3)}${fill(box(0.6, -29, 6, 23), sail)}${line('M.600 -29h6v23h-6zM.600 -24.400h6M.600 -19.800h6M.600 -15.200h6M.600 -10.600h6M3.600 -29v23', dark, 0.5)}</g>`;
		return (
			line('M0 -18L-13 0M0 -18L13 0M0 -20V0M-8 -7H8', dark, 1.8) +
			line('M-8 -18L-24 0M-5 -18L-21 0', dark, 0.8) +
			line(range(6, (i) => `M${-20.4 + i * 2.5} ${-1.6 - i * 2.8}h3.400`).join(''), dark, 0.6) +
			fill('M-10 -16L-8.600 -43H8.600L10 -16z', wood) +
			fill('M2 -16V-43H8.600L10 -16z', dark, 'opacity=".28"') +
			line(
				'M-6 -42.500L-7 -16.500M-2.500 -42.500L-3 -16.500M1.500 -42.500V-16.500M5.500 -42.500L6.200 -16.500',
				dark,
				0.45,
				'opacity=".7"'
			) +
			fill('M-11 -42Q0 -57 11 -42z', dark) +
			fill(box(-3, -29, 4, 5), '#fff6d8') +
			[0, 90, 180, 270].map((d) => arm(d + turn)).join('') +
			dot([0, -37], 1.8, dark)
		);
	};
	/** A village with a belfry, small and far away. */
	const village = (light, dark, roof) =>
		fill(
			box(-30, -9, 12, 9) + box(-15, -11, 13, 11) + box(12, -10, 13, 10) + box(28, -8, 11, 8),
			light
		) +
		fill(
			'M-31.500 -9L-24 -15.500L-16.500 -9zM-16.500 -11L-8.500 -18L-.500 -11zM10.500 -10L18.500 -17L26.500 -10zM26.500 -8L33.500 -14L40.500 -8z',
			roof
		) +
		fill(box(-1, -34, 10, 34), light) +
		fill(box(4.4, -34, 4.6, 34), dark, 'opacity=".45"') +
		fill(
			'M-2.500 -34L-2.500 -37H0V-35.400H3V-37H5V-35.400H8V-37H10.500V-34zM0 -36L4 -50L8 -36z',
			roof
		) +
		line('M4 -50V-54', roof, 0.7) +
		fill(
			box(2.4, -30, 3, 4.6) +
				box(-26, -6.5, 2.4, 3) +
				box(-21.5, -6.5, 2.4, 3) +
				box(-11, -7.5, 2.4, 3) +
				box(-6.5, -7.5, 2.4, 3) +
				box(16, -7, 2.4, 3) +
				box(20.5, -7, 2.4, 3) +
				box(32, -5.5, 2.4, 3),
			dark,
			'opacity=".55"'
		);
	/** A barge with a wheelhouse, washing and a bike on the roof. */
	const barge = () =>
		fill(
			'M-52 -2C-52 -8 -50 -11 -46 -12H36C43 -12 49 -9.500 53 -4L48 4H-47C-50 3 -52 1 -52 -2z',
			'#24506e'
		) +
		fill('M-51.500 0H50.800L48 4H-47C-49.600 3.200 -51 2 -51.500 0z', '#d8543f') +
		line('M-50 -9.500H42', '#8fc4dc', 0.9) +
		fill(box(-14, -16.5, 46, 4.5), '#e9b44c') +
		line(
			'M-6 -16.500v4.500M2 -16.500v4.500M10 -16.500v4.500M18 -16.500v4.500M26 -16.500v4.500',
			'#c58d2b',
			0.7
		) +
		fill(box(-44, -22, 26, 10), '#fdf7e8') +
		fill(box(-46, -24, 30, 2.4), '#d8543f') +
		fill(box(-41, -19.5, 5, 4.4) + box(-33.5, -19.5, 5, 4.4) + box(-26, -19.5, 5, 4.4), '#4a90b5') +
		line('M-48 -11V-31', '#24506e', 0.8) +
		fill(box(-59, -31, 3.7, 7), '#1f2a30') +
		fill(box(-55.3, -31, 3.7, 7), '#fbc93c') +
		fill(box(-51.6, -31, 3.7, 7), '#e5402f') +
		line(
			'M-40 -24.800a2.600 2.600 0 1 0 .100 0M-31 -24.800a2.600 2.600 0 1 0 .100 0M-40 -27.400L-37.500 -31.400H-33L-31 -27.400M-37.500 -31.400L-35 -27.400L-33 -31.400',
			'#24506e',
			0.6
		);
	/** A duck on the water. */
	const duck = (head = '#1f7a5a', body = '#b98d63') =>
		fill(
			'M-4.600 -.600C-4.600 -3.600 0 -4 3.400 -2.800L6.400 -4.400L5.200 0C2.600 1.800 -4 1.800 -4.600 -.600z',
			body
		) +
		fill(
			'M-1 -2.600C1 -3.600 3.600 -3 4.600 -1.600C2.600 -.600 .400 -1 -1 -2.600z',
			'#fff',
			'opacity=".55"'
		) +
		fill('M-6.700 -5.200A2.100 2.100 0 1 1 -2.900 -4.200L-3 -1.400L-5.200 -1.600z', head) +
		fill('M-6.500 -5L-8.800 -4L-6.200 -3.700z', '#fbb13c') +
		line('M-9 2.600h5M-1 3h9M2 4.600h4', '#fff', 0.6, 'opacity=".8"');
	/** A cow in the grass. */
	const cow = (patch = '#4a3a34') =>
		line('M-9 -6V0M-6 -6V0M6.500 -6V0M9.500 -6V0', '#e9e1d4', 1.8) +
		fill(
			'M-11.500 -14C-7 -15.800 8 -15.600 11.400 -14C13 -12.600 12.600 -6.600 11.400 -5H-11C-12.800 -7.600 -13 -12.400 -11.500 -14z',
			'#fffaf0'
		) +
		fill(
			'M-6 -15.200C-1 -15.600 0 -10 -4 -8.600C-8 -8 -9.600 -13 -6 -15.200zM4 -15.400C9 -15.400 9.600 -11 7.400 -9.600C4 -8.600 2 -13 4 -15.400zM0 -5C1 -8 4.600 -7.600 5 -5z',
			patch
		) +
		fill(
			'M-11 -13C-14.500 -14 -18 -9 -19.600 -4.600C-19.400 -2.600 -16.600 -2.400 -15.400 -4C-13 -5.400 -10.600 -8 -10.400 -10z',
			'#fffaf0'
		) +
		fill('M-14.500 -12.500C-17 -11.500 -18.500 -8 -19 -6L-16 -6.600z', patch) +
		line('M12 -13.500Q14.600 -10 13.400 -5.500', '#e9e1d4', 0.8);
	/** A round hay bale. */
	const bale = (light, mid, dark) =>
		fill('M-2 -11H7C12.500 -11 12.500 0 7 0H-2z', mid) +
		dot([-2, -5.5], 5.5, light) +
		ring([-2, -5.5], 3.6, 0.7, dark) +
		ring([-2, -5.5], 1.6, 0.7, dark) +
		line('M4 -10.500V-.500M8 -9.800V-1', dark, 0.5);
	/** A house in the south, with cypresses. */
	const mas = (wall, shade, roof, tree) =>
		fill(
			leaf([24, 1], [18, -22], [24, -44], 5) +
				leaf([33, 1], [28, -16], [33, -33], 4) +
				leaf([-25, 1], [-30, -16], [-25, -34], 4),
			tree
		) +
		fill(box(-18, -14, 36, 14), wall) +
		fill(box(4, -14, 14, 14), shade) +
		fill(box(-6, -21, 16, 8), wall) +
		fill(
			'M-21 -13.500L-6 -19V-13.500zM-8.500 -20.500L2 -26L12.500 -20.500zM4 -13.500V-17.500L21 -13.500z',
			roof
		) +
		fill(
			box(-13, -10, 3.4, 5) + box(-4, -10, 3.4, 5) + box(9, -10, 3.4, 5) + box(0.4, -18.5, 3, 3.6),
			'#5b4f9c'
		) +
		fill(box(3.4, -7, 4, 7), '#5b4f9c');
	/** A hot-air balloon. */
	const hotAir = () =>
		inside(
			'M0 -22C13 -22 20 -13 20 -3C20 9 9 16 5.500 24H-5.500C-9 16 -20 9 -20 -3C-20 -13 -13 -22 0 -22z',
			fill(box(-24, -26, 48, 54), '#f0533f') +
				fill(
					'M-5 -24C-11 -10 -9 10 -3.500 26H3.500C9 10 11 -10 5 -24zM-14 -24C-24 -8 -18 10 -6 26H-12L-28 6V-18zM14 -24C24 -8 18 10 6 26H12L28 6V-18z',
					'#fff3df'
				) +
				line('M-24 -1Q0 6 24 -1', '#fbb13c', 4.6) +
				fill('M6 -24C20 -12 18 8 6 26H26V-24z', '#7a2140', 'opacity=".16"')
		) +
		line('M-5 24L-3.600 31M5 24L3.600 31M0 24V31', '#5b3a3a', 0.6) +
		fill('M-4.200 31H4.200L3.600 36.500H-3.600z', '#a8683c') +
		line('M-4 33H4', '#7a4726', 0.6);

	/** Reeds along the water. */
	const reeds = (list, y) =>
		line(
			list.map((x, i) => `M${n(x)} ${y}q1 -20 ${2 + (i % 3)} ${-32 - (i % 4) * 5}`).join(''),
			'#1c5a41',
			1.1
		) +
		line(
			list.map((x, i) => `M${n(x + 2 + (i % 3))} ${n(y - 31 - (i % 4) * 5)}l.700 -8`).join(''),
			'#8a5a34',
			3.2
		);
	/** Poppies on their stems. */
	const poppies = (list) =>
		line(
			list.map(([x, y, h]) => `M${n(x)} ${n(y)}q1 ${n(-h / 2)} 0 ${n(-h)}`).join(''),
			'#1f4e2f',
			0.8
		) +
		fill(
			list.map(([x, y, h]) => circle(x - 1, y - h, 1.9) + circle(x + 1.1, y - h - 0.3, 2)).join(''),
			'#f0533f'
		) +
		fill(list.map(([x, y, h]) => circle(x, y - h, 0.8)).join(''), '#3a2130');
	/** A closed road: the coach holds this day back. */
	const barrier = () =>
		line('M-17 2L-13 -40M-9 2L-13 -40M9 2L13 -40M17 2L13 -40', '#5a6b70', 2.2) +
		['M-23 -40H23V-29H-23z', 'M-23 -22H23V-13H-23z']
			.map(
				(d) =>
					fill(d, '#fff') +
					inside(
						d,
						fill(
							'M-26 -12L-14 -42H-6L-18 -12zM-8 -12L4 -42H12L0 -12zM10 -12L22 -42H30L18 -12z',
							'#e5402f'
						)
					) +
					line(d, '#fff', 0.9)
			)
			.join('') +
		dot([-18, -44], 3.4, '#fbb13c') +
		dot([18, -44], 3.4, '#fbb13c') +
		dot([-19, -45], 1.1, '#fff2c9') +
		dot([17, -45], 1.1, '#fff2c9');
	/** Someone in the crowd, in the tones of the place. */
	const crowd = (v, y0, tones, seed) => {
		const roll = dice(seed);
		return spread(v, 9.5, seed, (x) => {
			const y = n(on(v, x, y0));
			const h = 21 + roll() * 6;
			const tone = tones[Math.floor(roll() * tones.length)];
			const up = roll() > 0.6;
			return `${fill(`M${n(x - 5)} ${y}V${n(y - h + 5)}C${n(x - 5)} ${n(y - h)} ${n(x + 5)} ${n(y - h)} ${n(x + 5)} ${n(y - h + 5)}V${y}z`, tone)}${up ? line(`M${n(x + 4)} ${n(y - h + 4)}l3 -9l-1 -6M${n(x - 4)} ${n(y - h + 4)}l-3 -9l1 -6`, tone, 2.6) : ''}${dot([x, y - h - 3.4], 3.7, roll() > 0.4 ? '#f3c9a8' : '#b98563')}${fill(`M${n(x - 3.8)} ${n(y - h - 3)}C${n(x - 4.6)} ${n(y - h - 8.6)} ${n(x + 4.6)} ${n(y - h - 8.6)} ${n(x + 3.8)} ${n(y - h - 3)}C${n(x + 2)} ${n(y - h - 5.4)} ${n(x - 2)} ${n(y - h - 5.4)} ${n(x - 3.8)} ${n(y - h - 3)}z`, ['#3a2e2a', '#6b4a35', '#c98b3c', '#5b5560'][Math.floor(roll() * 4)])}`;
		}).join('');
	};
	/** Windows with the lamp on, each a light and its glow. */
	const lights = (list, size) =>
		fill(list.map(([x, y]) => circle(x, y, size * 1.9)).join(''), '#ffd76a', 'opacity=".22"') +
		fill(list.map(([x, y]) => box(x - size / 2, y - size / 2, size, size)).join(''), '#ffe08a');
	/** The beam of the front light and the glow of the rear one. */
	const beams = () => {
		const [glow, beam] = [id('glow'), id('beam')];
		return `<radialGradient id="${glow}"><stop offset="0" stop-color="#ff4a3a" stop-opacity=".85"/><stop offset="1" stop-color="#ff4a3a" stop-opacity="0"/></radialGradient><linearGradient id="${beam}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6cf" stop-opacity=".95"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></linearGradient><path d="M107 -47L230 -58V38L107 -43z" fill="url(#${beam})"/><circle cx="2.600" cy="-55" r="13" fill="url(#${glow})"/>`;
	};
	/** The road the wheels stand on, and the ground in front of it. */
	const road = (v, c) => {
		const roll = dice(41);
		const dots = spread(
			v,
			6,
			43,
			(x, r) => `M${n(x)} ${n(on(v, x, 29 + r() * 9))}h${n(0.6 + r() * 1.6)}`
		).join('');
		return (
			band(v, 24.5, c.edge) +
			band(v, 27, c.line) +
			band(v, 28.2, c.top) +
			line(dots, c.low, 0.8) +
			band(v, 42, c.low) +
			band(v, 45.5, c.near) +
			line(
				spread(v, 9, 44, (x) => `M${n(x)} ${n(on(v, x, 49 + roll() * 20))}q3 -1.800 6 0`).join(''),
				c.far,
				1.1
			)
		);
	};

	return {
		hut,
		mill,
		village,
		cow,
		bale,
		barge,
		duck,
		mas,
		poppies,
		reeds,
		lights,
		beams,
		hotAir,
		crowd,
		barrier,
		crest,
		road,
		on,
		band,
		cloud,
		birds,
		grass,
		poplars,
		pines,
		trees,
		circle,
		box,
		poly,
		group,
		spread,
		ridge,
		sky,
		clamp,
		range
	};
})();
