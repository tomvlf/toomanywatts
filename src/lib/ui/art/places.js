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

	/* ---- the workout as hills ---- */
	/**
	 * The hills of a workout across the whole view: `y(x)` is the height of the land, `tops` the
	 * middle of every hard part. `sharp` makes rock of it.
	 */
	const stage = (v, steps, { sharp = false, seed = 3, rough = 1 } = {}) => {
		const total = steps.reduce((sum, [m]) => sum + m, 0);
		/** Where a minute of the workout lies, from left to right. */
		const X = (min) => v.x0 + (min / total) * (v.x1 - v.x0);
		/** How high an effort is, from 0 to 1, for a share of FTP. */
		const share = (p) =>
			p < 0.75 ? clamp((p - 0.38) / 0.54, 0.05, 1) ** 1.25 : Math.min(1, 0.95 + (p - 0.82) * 0.4);
		const parts = [];
		let sum = 0;
		for (const [m, p] of steps) {
			parts.push({ a: X(sum), b: X(sum + m), min: m, p, high: share(p) });
			sum += m;
		}
		const roll = dice(seed);
		const bumps = range(5, (i) => [
			(0.05 + roll() * 0.05) * (i + 1),
			roll() * 6,
			(rough * 2.4) / (i + 1)
		]);
		/** Small bumps, so that no hill is perfectly smooth. */
		const noise = (x) => bumps.reduce((s, [f, off, amp]) => s + Math.sin(x * f + off) * amp, 0);
		/** How high the workout is at x, with soft slopes between its parts. */
		const height = (x) => {
			let i = parts.findIndex((p) => x < p.b);
			if (i < 0) i = parts.length - 1;
			const now = parts[i];
			/** How wide the slope beside a part is. */
			const wide = (p) => Math.min((p.b - p.a) * (sharp ? 0.3 : 0.5), 34);
			/** Starts and ends softly; t runs from 0 to 1. */
			const ease = (t) => t * t * (3 - 2 * t);
			const next = parts[i + 1];
			const last = parts[i - 1];
			if (next && x > now.b - wide(now)) {
				const [from, to] = [now.b - wide(now), now.b + wide(next)];
				return now.high + (next.high - now.high) * ease((x - from) / (to - from));
			}
			if (last && x < now.a + wide(now)) {
				const [from, to] = [now.a - wide(last), now.a + wide(now)];
				return last.high + (now.high - last.high) * ease((x - from) / (to - from));
			}
			return now.high;
		};
		/** The line of the hills at x, from the top. */
		const y = (x) => v.foot - height(clamp(x, v.x0, v.x1)) * (v.foot - v.peak) + noise(x);
		const xs = [];
		for (let x = v.x0 - 8; x <= v.x1 + 8; x += sharp ? 2.6 + roll() * 4.4 : 3.4) xs.push(x);
		const points = xs.map((x) => [x, y(x) + (sharp ? (roll() - 0.5) * 2.2 : 0)]);
		const crest = `M${points.map(at).join('L')}`;
		return {
			y,
			parts,
			crest,
			shape: `${crest}V${v.foot + 60}H${n(v.x0 - 8)}z`,
			tops: parts
				.filter((p) => p.p >= 0.75)
				.map((p) => ({ x: (p.a + p.b) / 2, y: y((p.a + p.b) / 2), a: p.a, b: p.b, min: p.min }))
		};
	};
	/** The line on top of the hills: the road over them. */
	const crest = (s, color) => line(s.crest, color, 1.5);
	/** Short marks on a slope, so that it is not a flat colour. */
	const marks = (v, s, count, seed, color, deep = 46) => {
		const roll = dice(seed);
		return line(
			range(count, () => {
				const x = v.x0 + roll() * (v.x1 - v.x0);
				const y = s.y(x) + 7 + roll() * deep;
				const w = 3 + roll() * 7;
				return y < v.foot + 4 ? `M${n(x)} ${n(y)}q${n(w / 2)} ${n(-w * 0.22)} ${n(w)} 0` : '';
			}).join(''),
			color,
			0.9
		);
	};
	/** A soft far ridge. */
	const ridge = (v, y, amp, wave, off, color) => {
		let d = `M${n(v.x0 - 6)} ${v.foot + 60}`;
		for (let x = v.x0 - 6; x <= v.x1 + 6; x += 6)
			d += `L${n(x)} ${n(y - amp * (Math.sin(x / wave + off) + 0.42 * Math.sin((x / wave) * 2.3 + off * 2)))}`;
		return fill(`${d}V${v.foot + 60}z`, color);
	};
	/** A jagged far ridge. */
	const crags = (v, y, amp, step, seed, color) => {
		const roll = dice(seed);
		let d = `M${n(v.x0 - 8)} ${v.foot + 60}V${n(y)}`;
		for (let x = v.x0 - 8; x <= v.x1 + 8; x += step * (0.5 + roll()))
			d += `L${n(x)} ${n(y - amp * (roll() * 1.4 - 0.2))}`;
		return fill(`${d}V${v.foot + 60}z`, color);
	};
	/** The sky of a place, by day or by night. */
	const sky = (v, day, noon) => {
		const [top, low] = v.dark ? ['#2b3a86', '#a597dd'] : [day, noon];
		const name = id('sky');
		return `<linearGradient id="${name}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${low}"/></linearGradient><rect x="${n(v.x0 - 60)}" y="${n(v.y0 - 4)}" width="${n(v.x1 - v.x0 + 120)}" height="${n(v.foot - v.y0 + 8)}" fill="url(#${name})"/>`;
	};
	/** A cloud of a place; `v.calm` keeps the left half, with the words, empty. */
	const drift = (v, x, y, s, color, shade) =>
		v.calm && x < v.x0 + (v.x1 - v.x0) * 0.62 ? '' : cloud(x, y, s, color, shade);
	/** Sun, clouds and birds: only when it is light. */
	const daylight = (v, art) => (v.dark ? '' : art);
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
	/** A rabbit that sits up. */
	const rabbit = (fur = '#8d6a5a', light = '#f6e2d3') =>
		fill('M-6 0C-8.600 -4 -6.400 -9.500 -1 -10C1 -10.200 2.600 -9.600 3.800 -8.400L6 0z', fur) +
		dot([3.4, -11.4], 3.5, fur) +
		fill(
			leaf([2.4, -13.4], [-0.6, -17.6], [0, -21.4], 1.7) +
				leaf([4.2, -14], [3.6, -18.6], [5.4, -22], 1.7),
			fur
		) +
		fill(
			leaf([2.2, -14.4], [0.4, -17.6], [0.6, -20], 0.7) +
				leaf([4.4, -15], [4.4, -18.4], [5.2, -20.6], 0.7),
			light
		) +
		dot([-6.4, -2.6], 2, light) +
		fill('M2 -7.500C4.600 -6 5 -2 4 0H.600z', light);
	/** A birch; its marks and thin branches. */
	const birch = (x, y, h, leaves) => {
		const w = h * 0.028;
		return (
			fill(
				`M${n(x - w)} ${n(y)}L${n(x - w * 0.5)} ${n(y - h)}H${n(x + w * 0.5)}L${n(x + w)} ${n(y)}z`,
				'#fffaf5'
			) +
			fill(
				`M${n(x + w * 0.2)} ${n(y)}L${n(x + w * 0.1)} ${n(y - h)}H${n(x + w * 0.5)}L${n(x + w)} ${n(y)}z`,
				'#d9c3cb'
			) +
			line(
				`M${n(x)} ${n(y - h * 0.5)}q${n(h * 0.06)} ${n(-h * 0.1)} ${n(h * 0.15)} ${n(-h * 0.15)}M${n(x)} ${n(y - h * 0.62)}q${n(-h * 0.06)} ${n(-h * 0.08)} ${n(-h * 0.15)} ${n(-h * 0.12)}M${n(x)} ${n(y - h * 0.76)}q${n(h * 0.05)} ${n(-h * 0.08)} ${n(h * 0.12)} ${n(-h * 0.1)}`,
				'#e6d3d8',
				w * 0.7
			) +
			fill(
				range(7, (i) =>
					leaf(
						[x - w, y - h * (0.09 + i * 0.12)],
						[x, y - h * (0.095 + i * 0.12)],
						[x + w * (i % 2 ? 0.2 : 0.9), y - h * (0.09 + i * 0.12)],
						h * 0.009
					)
				).join(''),
				'#5c2e47'
			) +
			fill(
				circle(x + h * 0.02, y - h * 0.92, h * 0.13) +
					circle(x - h * 0.13, y - h * 0.78, h * 0.1) +
					circle(x + h * 0.15, y - h * 0.74, h * 0.105) +
					circle(x + h * 0.02, y - h * 0.72, h * 0.08),
				leaves[0],
				'opacity=".92"'
			) +
			fill(
				circle(x - h * 0.02, y - h * 0.95, h * 0.08) +
					circle(x - h * 0.15, y - h * 0.81, h * 0.055) +
					circle(x + h * 0.12, y - h * 0.78, h * 0.055),
				leaves[1]
			)
		);
	};
	/** Heather: low domes with blossom. */
	const heather = (list, dark, light) =>
		fill(
			list
				.map(
					([x, y, s]) =>
						`M${n(x - s)} ${n(y)}C${n(x - s * 0.9)} ${n(y - s * 0.9)} ${n(x + s * 0.9)} ${n(y - s * 0.9)} ${n(x + s)} ${n(y)}z`
				)
				.join(''),
			dark
		) +
		fill(
			list
				.map(([x, y, s], k) =>
					range(9, (i) => {
						const [u, w] = [-0.72 + i * 0.18, 0.2 + ((i * 7 + k * 3) % 5) * 0.1];
						return circle(x + u * s, y - s * w * (1.15 - u * u), s * 0.085);
					}).join('')
				)
				.join(''),
			light
		);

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
	/** Small flags on a string from a to b. */
	const bunting = ([x0, y0], [x1, y1], sag, colors) => {
		/** A point of the string, `t` of the way along. */
		const spot = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 4 * sag * t * (1 - t)];
		const count = Math.max(4, Math.round((x1 - x0) / 13));
		return (
			line(
				`M${n(x0)} ${n(y0)}Q${n((x0 + x1) / 2)} ${n((y0 + y1) / 2 + 2 * sag)} ${n(x1)} ${n(y1)}`,
				'#fff',
				0.8
			) +
			colors
				.map((color, c) =>
					fill(
						range(count, (i) => {
							if (i % colors.length !== c) return '';
							const [a, b] = [spot((i + 0.14) / count), spot((i + 0.86) / count)];
							return `M${at(a)}L${at(b)}L${n((a[0] + b[0]) / 2)} ${n((a[1] + b[1]) / 2 + 11)}z`;
						}).join(''),
						color
					)
				)
				.join('')
		);
	};
	/** Paper in the air, always in the same place. */
	const confetti = (v, colors) => {
		const roll = dice(7);
		return range(64, () => {
			const [x, y] = [
				v.x0 + roll() * (v.x1 - v.x0),
				v.clear + 6 + roll() * (v.foot - v.clear - 24)
			];
			return `<rect x="${n(x)}" y="${n(y)}" width="${n(2.4 + roll() * 2.4)}" height="${n(1.8 + roll() * 3.4)}" rx=".6" transform="rotate(${Math.round(roll() * 180)} ${n(x)} ${n(y)})" fill="${colors[Math.floor(roll() * colors.length)]}"/>`;
		}).join('');
	};
	/** A flag planted on every hard part that was held, or at the end of a steady day. */
	const flags = (s) => {
		const tops = s.tops.length
			? s.tops
			: [s.parts.reduce((a, b) => (b.min > a.min ? b : a))].map((p) => ({
					x: p.b - (p.b - p.a) * 0.3
				}));
		return tops
			.map(({ x }) => {
				const y = s.y(x);
				return (
					line(`M${n(x)} ${n(y + 1)}V${n(y - 21)}`, '#fff', 1.6) +
					fill(
						`M${n(x)} ${n(y - 21)}C${n(x + 5)} ${n(y - 24)} ${n(x + 9)} ${n(y - 18)} ${n(x + 15)} ${n(y - 20.5)}V${n(y - 10.5)}C${n(x + 9)} ${n(y - 8)} ${n(x + 5)} ${n(y - 14)} ${n(x)} ${n(y - 11)}z`,
						'#e5402f'
					) +
					line(`M${n(x + 4)} ${n(y - 16)}l2.400 2.600l4.600 -5`, '#fff', 1.5)
				);
			})
			.join('');
	};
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
	/** A garden shed. */
	const shed = (wall, dark, roof, lit) =>
		fill(box(-30, -34, 60, 34), wall) +
		line(range(9, (i) => `M${-24 + i * 6} -34V0`).join(''), dark, 0.6) +
		fill('M-35 -32L-30 -46H30L35 -32z', roof) +
		line('M-31 -39H31M-33 -35.500H33', dark, 0.6) +
		fill(box(12, -27, 12, 11), lit) +
		line('M12 -27h12v11h-12zM18 -27v11M12 -21.500h12', '#fff', 1);
	/** A house with a stepped gable. */
	const gable = (x, w, h, wall, dark, glass) => {
		const [step, up] = [w * 0.11, h * 0.055];
		const top = -h * 0.72;
		let d = `M${n(x)} 0V${n(top)}`;
		for (let i = 0; i < 4; i++) d += `v${n(-up)}h${n(step)}`;
		d += `h${n(w - step * 8)}`;
		for (let i = 0; i < 4; i++) d += `h${n(step)}v${n(up)}`;
		d += `V0z`;
		const cols = w > 32 ? 3 : 2;
		const pane = w * 0.17;
		/** Where column `c` of windows starts. */
		const at2 = (c) => x + (w * (c + 1)) / (cols + 1) - pane / 2;
		return (
			fill(d, wall) +
			fill(
				`${range(3, (r) => range(cols, (c) => box(at2(c), top + h * 0.05 + r * h * 0.19, pane, h * 0.115)).join('')).join('')}${box(x + w / 2 - pane / 2, top - h * 0.1, pane, h * 0.08)}`,
				glass
			) +
			line(
				`${range(3, (r) => range(cols, (c) => `M${n(at2(c) - 0.5)} ${n(top + h * 0.165 + r * h * 0.19)}h${n(pane + 1)}M${n(at2(c) + pane / 2)} ${n(top + h * 0.05 + r * h * 0.19)}v${n(h * 0.115)}`).join('')).join('')}`,
				'#fff',
				0.9
			) +
			line(`M${n(x)} ${n(-h * 0.13)}h${n(w)}`, dark, 1) +
			line(`M${n(x + w)} 0V${n(top)}`, dark, 0.8)
		);
	};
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
	/** A banner over the road. */
	const banner = (v, y, text, color) =>
		line(`M${n(v.x0 + 7)} 26V${n(y - 4)}M${n(v.x1 - 7)} 26V${n(y - 4)}`, '#f4f7f7', 3.4) +
		line(`M${n(v.x0 + 8)} 26V${n(y - 4)}M${n(v.x1 - 6)} 26V${n(y - 4)}`, '#b9c9cd', 1.2) +
		fill(box(v.x0 + 4, y, v.x1 - v.x0 - 8, 24), color) +
		fill(
			range(Math.ceil((v.x1 - v.x0 - 8) / 5), (i) =>
				box(v.x0 + 4 + i * 5, y + (i % 2 ? 24 : 26.5), 2.5 + 2.5, 2.5)
			).join(''),
			'#fff'
		) +
		fill(
			range(Math.ceil((v.x1 - v.x0 - 8) / 5), (i) =>
				box(v.x0 + 4 + i * 5, y + (i % 2 ? 26.5 : 24), 5, 2.5)
			).join(''),
			'#16282c'
		) +
		`<text x="${n((v.x0 + v.x1) / 2)}" y="${n(y + 18.4)}" text-anchor="middle" font-size="18" font-weight="850" letter-spacing="7" fill="#fff">${text}</text>`;

	/* ---- the places ---- */
	const SCENES = {
		/** Three peaks in evening light: every hard part is a tower of rock. */
		hard(v) {
			const s = stage(v, v.steps, { sharp: true, seed: 5, rough: 0.12 });
			const roll = dice(11);
			const faces = s.tops
				.map((t) => {
					const w = t.b - t.a;
					const deep = v.foot - t.y;
					/** A place on the rock tower: 0 is its left side, 1 its right side. */
					const X = (u) => t.a + w * u;
					/** A height on the rock tower: 0 is its top, 1 its foot. */
					const Y = (u) => t.y + deep * u;
					/** A small step aside, always different, so that the edge looks broken. */
					const jag = (u) => (roll() - 0.5) * w * u;
					// The shaded right side, split from the lit side by a broken edge.
					const edge = range(7, (i) => [X(0.52 + i * 0.012) + jag(0.16), Y(0.02 + i * 0.13)]);
					const shade = fill(poly([...edge, [X(1.5), Y(0.86)], [X(1.5), Y(0)]]), '#c44a35');
					const deepShade = fill(
						poly([
							[X(0.8), Y(0.03)],
							[X(0.76) + jag(0.1), Y(0.2)],
							[X(0.86), Y(0.34)],
							[X(0.82), Y(0.62)],
							[X(1.4), Y(0.8)],
							[X(1.4), Y(0)]
						]),
						'#a63a34'
					);
					const lit = fill(
						poly([
							[X(0.1), Y(0.02)],
							[X(0.36) + jag(0.1), Y(0.02)],
							[X(0.28), Y(0.17)],
							[X(0.35), Y(0.3)],
							[X(0.22), Y(0.52)],
							[X(0.26), Y(0.74)],
							[X(-0.3), Y(0.9)],
							[X(-0.3), Y(0.3)]
						]),
						'#ff9d52'
					);
					const cracks = fill(
						range(5, () => {
							const [u, y0, l] = [0.14 + roll() * 0.72, 0.08 + roll() * 0.4, 0.12 + roll() * 0.2];
							return leaf(
								[X(u), Y(y0)],
								[X(u + 0.05), Y(y0 + l / 2)],
								[X(u + (roll() - 0.5) * 0.1), Y(y0 + l)],
								1
							);
						}).join(''),
						'#8c2f31',
						'opacity=".55"'
					);
					const snow = fill(
						poly([
							[X(0.2), Y(-0.03)],
							[X(0.86), Y(-0.03)],
							[X(0.8), Y(0.05)],
							[X(0.7), Y(0.035)],
							[X(0.62), Y(0.09)],
							[X(0.52), Y(0.045)],
							[X(0.42), Y(0.11)],
							[X(0.33), Y(0.05)],
							[X(0.2), Y(0.075)]
						]),
						'#fff1d6'
					);
					return shade + deepShade + lit + cracks + snow;
				})
				.join('');
			const trail = spread(v, 13, 21, (x, r) => [x, on(v, x, -9 + r() * 5), 22 + r() * 16]);
			return {
				ink: '#3b1320',
				lit: group(
					125,
					on(v, 125, -27),
					0.62,
					lights(
						[
							[-9.5, -12.5],
							[-0.5, -12.5],
							[8.5, -12.5]
						],
						5
					)
				),
				fans: ['#c25a4a', '#8a3a4a', '#d9764f', '#6d2a3e'],
				crest: '#fff1d6',
				stage: s,
				back:
					sky(v, '#ffc95e', '#ffeab8') +
					daylight(
						v,
						dot([v.x0 + (v.x1 - v.x0) * 0.8, v.peak + 26], 40, '#fff3cf') +
							drift(v, v.x0 + 6, v.peak + 44, 1.1, '#fff3d4') +
							cloud(v.x1 - 44, v.peak + 74, 0.9, '#fff3d4')
					) +
					crags(v, -62, 34, 17, 4, '#ffc37a') +
					crags(v, -46, 22, 13, 9, '#fbae66') +
					fill(s.shape, '#ee7a3f') +
					inside(s.shape, faces) +
					ridge(v, -34, 5, 26, 1.1, '#f7a357') +
					line(
						spread(v, 9, 8, (x, r) => `M${n(x)} ${n(-30 + r() * 12)}q3 -1.600 6 0`).join(''),
						'#e58a43',
						0.9
					) +
					group(125, on(v, 125, -27), 0.62, hut('#a8553d', '#5b2136', '#d98a5c', '#ffe9a6')) +
					band(v, -16, '#ffcf83') +
					line(
						spread(
							v,
							8,
							31,
							(x, r) => `M${n(x)} ${n(on(v, x, -11 + r() * 24))}q2.500 -1.400 5 0`
						).join(''),
						'#f0b05f',
						0.9
					) +
					pines(
						trail.filter(([x]) => x < -12 || x > 118),
						'#7c2f3d',
						'#a34644'
					),
				road: {
					edge: '#c9643f',
					top: '#b67a7c',
					low: '#9b616b',
					line: '#ffe6b8',
					near: '#4b1f36',
					far: '#3a162b'
				},
				front: (y) =>
					grass(
						spread(v, 9, 17, (x, r) => [x, on(v, x, y), 9 + r() * 9]),
						'#36142a'
					) +
					pines(
						[
							[v.x0 + 2, on(v, v.x0, y + 16), 66],
							[v.x0 + 19, on(v, v.x0, y + 20), 44],
							[v.x1 - 5, on(v, v.x1, y + 20), 40]
						],
						'#2c0f22',
						'#45192f'
					)
			};
		},
		/** Wooded hills and striped fields with a mill. */
		medium(v) {
			const s = stage(v, v.steps, { seed: 8, rough: 0.5 });
			const roll = dice(5);
			const forest = [];
			for (let i = 0; i < 95; i++) {
				const x = v.x0 + roll() * (v.x1 - v.x0);
				const y = s.y(x) + 9 + roll() * 62;
				const summit = s.tops.some((t) => Math.abs(t.x - x) < 15 && y - s.y(x) < 26);
				if (y < v.foot - 4 && !summit) forest.push([x, y, 11 + roll() * 7]);
			}
			forest.sort((a, b) => a[1] - b[1]);
			return {
				ink: '#17351f',
				lit: group(126, -24, 0.86, lights([[-1, -26.5]], 4.4)),
				crest: '#f8fde0',
				stage: s,
				back:
					sky(v, '#c4e384', '#f3f9d6') +
					daylight(
						v,
						dot([v.x0 + (v.x1 - v.x0) * 0.84, v.peak + 14], 27, '#fbfde6') +
							drift(v, v.x0 + 14, v.peak + 40, 1, '#fbfdee') +
							cloud(v.x1 - 60, v.peak + 62, 0.85, '#fbfdee')
					) +
					ridge(v, -64, 9, 38, 0.6, '#b2d980') +
					ridge(v, -52, 7, 27, 2.2, '#9ccd70') +
					fill(s.shape, '#5fab57') +
					inside(
						s.shape,
						s.tops
							.map((t) =>
								fill(
									`M${n(t.x + 4)} ${n(t.y - 6)}C${n(t.x + 6)} ${n(t.y + 40)} ${n(t.x - 6)} ${n(v.foot - 30)} ${n(t.x + 8)} ${v.foot + 20}H${n(t.b + 26)}C${n(t.b + 2)} ${n(v.foot - 40)} ${n(t.b - 2)} ${n(t.y + 30)} ${n(t.b - 6)} ${n(t.y - 6)}z`,
									'#4b974c'
								)
							)
							.join('')
					) +
					pines(forest, '#2f7443', '#478f4c') +
					ridge(v, -28, 3, 31, 0.4, '#a9d468') +
					fill(
						range(
							9,
							(i) =>
								`M${n(v.x0 - 30 + i * 46)} -8L${n(v.x0 + 14 + i * 40)} -31H${n(v.x0 + 24 + i * 40)}L${n(v.x0 - 8 + i * 46)} -8z`
						).join(''),
						'#c5e383'
					) +
					group(126, -24, 0.86, mill('#b9683f', '#6b3a2a', '#fff6dc')) +
					group(-29, -20, 0.8, cow('#7a4a32')) +
					band(v, -9, '#e2efa3') +
					line(
						spread(v, 7, 13, (x, r) => `M${n(x)} ${n(-3 + r() * 24)}q2.500 -1.400 5 0`).join(''),
						'#c3da78',
						0.9
					) +
					group(-22, 13, 0.95, bale('#ffe39a', '#f0c25a', '#cc9434')) +
					group(137, 8, 0.7, bale('#ffe39a', '#f0c25a', '#cc9434')) +
					grass(
						spread(v, 15, 14, (x, r) => [x, 25, 6 + r() * 5]),
						'#8dbf56'
					),
				road: {
					edge: '#79ad4b',
					top: '#c3c9ae',
					low: '#a7b094',
					line: '#fdfdf0',
					near: '#2f6b3c',
					far: '#235631'
				},
				front: (y) =>
					grass(
						spread(v, 8, 17, (x, r) => [x, on(v, x, y), 9 + r() * 9]),
						'#1f4e2f'
					) + poppies(spread(v, 15, 19, (x, r) => [x, y, 11 + r() * 9]))
			};
		},
		/** A canal with leaning poplars, a barge and ducks: flat, like the day. */
		easy(v) {
			const s = stage(v, v.steps, { seed: 2, rough: 0.7 });
			const rows = spread(v, 17, 23, (x, r) => [x, -13, 50 + r() * 10]);
			return {
				ink: '#0d3338',
				lit:
					group(
						126,
						-34,
						0.82,
						lights(
							[
								[3.9, -27.7],
								[-24.8, -5],
								[-9.8, -6],
								[-5.3, -6],
								[17.2, -5.5],
								[21.7, -5.5],
								[33.2, -4]
							],
							2.8
						)
					) +
					group(
						v.x1 > 200 ? 196 : -72,
						0,
						0.92,
						lights(
							[
								[-38.5, -17.3],
								[-31, -17.3],
								[-23.5, -17.3]
							],
							4.8
						)
					),
				crest: '#ffffff',
				stage: s,
				back:
					sky(v, '#86d1f0', '#e3f6fb') +
					daylight(
						v,
						dot([v.x0 + (v.x1 - v.x0) * 0.8, v.peak + 6], 25, '#f6fcf2') +
							drift(v, v.x0 + 5, v.peak + 32, 1.2, '#fff', '#d5eef8') +
							cloud(v.x1 - 66, v.peak + 60, 0.95, '#fff', '#d5eef8') +
							birds(
								[
									[100, v.peak + 22],
									[109, v.peak + 28],
									[92, v.peak + 30]
								],
								'#3d7f96'
							)
					) +
					ridge(v, -52, 5, 44, 1.6, '#b4e0b4') +
					fill(s.shape, '#93d087') +
					marks(v, s, 70, 6, '#7dbf74') +
					trees(
						range(7, (i) => [v.x0 + 9 + i * (v.x1 - v.x0) * 0.155, 0, 13 + (i % 3) * 3]).map(
							([x, , h]) => [x, s.y(x) + 9 + (x % 7), h]
						),
						'#5cac68',
						'#7cc47b',
						'#4d8757'
					) +
					group(126, -34, 0.82, village('#fdf2df', '#8a6d5c', '#d9694b')) +
					group(-22, -40, 0.72, cow()) +
					group(-6, -35, 0.62, cow('#8a5a3c')) +
					ridge(v, -32, 2, 40, 0.2, '#7cc572') +
					band(v, -17, '#64b266') +
					poplars(rows, '#3f9466', '#5cb27a', '#6b5a48', 0.09) +
					// The water, with the trees in it.
					band(v, -12, '#8fd6f0') +
					fill(
						rows
							.map(
								([x]) =>
									`M${n(x - 5)} -12C${n(x - 5)} -2 ${n(x + 1)} 6 ${n(x + 1)} 12C${n(x + 1)} 6 ${n(x + 7)} -2 ${n(x + 7)} -12z`
							)
							.join(''),
						'#67bcc9',
						'opacity=".55"'
					) +
					line(
						spread(v, 9, 27, (x, r) => `M${n(x)} ${n(-8 + r() * 20)}h${n(5 + r() * 12)}`).join(''),
						'#dff5fc',
						1
					) +
					group(v.x1 > 200 ? 196 : -72, 0, 0.92, barge()) +
					group(137, 5, 0.8, duck()) +
					group(126, 10, 0.62, duck('#8a6a4c', '#c6a27c')) +
					band(v, 14, '#6fbd63') +
					grass(
						spread(v, 6, 14, (x, r) => [x, 17, 6 + r() * 6]),
						'#4b9f58'
					) +
					grass(
						spread(v, 14, 15, (x, r) => [x, 25, 6 + r() * 4]),
						'#4b9f58'
					),
				road: {
					edge: '#58a657',
					top: '#e3d3b6',
					low: '#cdb994',
					line: '#fff7e6',
					near: '#2f8056',
					far: '#236a47'
				},
				front: (y) =>
					grass(
						spread(v, 8, 17, (x, r) => [x, on(v, x, y), 9 + r() * 9]),
						'#1c5a41'
					) + reeds([v.x0 + 4, v.x0 + 9, v.x0 + 15, v.x0 + 24, v.x1 - 5, v.x1 - 11, v.x1 - 19], y)
			};
		},
		/** Ridge after ridge and rows of lavender: a day that goes far. */
		long(v) {
			const s = stage(v, v.steps, { seed: 14, rough: 1.5 });
			return {
				ink: '#2a1a57',
				lit: group(
					127,
					-23,
					0.88,
					lights(
						[
							[-11.3, -7.5],
							[-2.3, -7.5],
							[10.7, -7.5],
							[1.9, -16.7]
						],
						3.8
					)
				),
				crest: '#fff1dc',
				stage: s,
				back:
					sky(v, '#ffb98f', '#ffeec9') +
					daylight(
						v,
						dot([v.x0 + (v.x1 - v.x0) * 0.2, v.peak + 62], 33, '#fff6dc') +
							drift(v, v.x0 + 4, v.peak + 34, 1.1, '#fff0dc') +
							drift(v, v.x0 + 86, v.peak + 14, 0.8, '#fff0dc') +
							group(Math.min(v.x1 - 34, 158), Math.min(v.peak + 46, -141), 1.12, hotAir()) +
							birds(
								[
									[102, v.peak + 12],
									[110, v.peak + 8],
									[118, v.peak + 4],
									[110, v.peak + 17],
									[118, v.peak + 22]
								],
								'#6a4b8a',
								0.8
							)
					) +
					crags(v, -84, 20, 22, 12, '#f3b4ab') +
					ridge(v, -86, 8, 33, 2.4, '#d99ab8') +
					fill(s.shape, '#8a7fd3') +
					marks(v, s, 80, 9, '#776bc4') +
					ridge(v, -46, 6, 24, 0.9, '#6d62bd') +
					trees(
						spread(v, 21, 33, (x, r) => [x, -36 + r() * 5, 11 + r() * 5]),
						'#4f4699',
						'#6158ad',
						'#3a3278'
					) +
					ridge(v, -30, 2, 28, 1.7, '#e9c8d8') +
					group(127, -23, 0.88, mas('#fff0d8', '#edcfae', '#d9694b', '#3d3583')) +
					// Lavender in rows that run to the hills.
					band(v, -20, '#d9c3ee') +
					fill(
						range(19, (i) => {
							const [a, b] = [v.x0 - 60 + i * 26, 50 + (i - 9) * 11];
							return `M${n(a)} 26L${n(b)} -20H${n(b + 5)}L${n(a + 13)} 26z`;
						}).join(''),
						'#8f79d6'
					) +
					line(
						range(19, (i) => {
							const [a, b] = [v.x0 - 60 + i * 26, 50 + (i - 9) * 11];
							return `M${n(a + 5)} 26L${n(b + 2)} -20`;
						}).join(''),
						'#b19be8',
						1.6,
						'stroke-dasharray="1.500 2.500"'
					),
				road: {
					edge: '#6b5bb5',
					top: '#efd9cd',
					low: '#d8b9b4',
					line: '#fff6e8',
					near: '#3c327f',
					far: '#2c2466'
				},
				front: (y) =>
					grass(
						spread(v, 9, 17, (x, r) => [x, on(v, x, y), 10 + r() * 9]),
						'#2b2363'
					) +
					line(
						spread(
							v,
							11,
							20,
							(x, r) => `M${n(x)} ${n(y)}l${n(1 + r() * 2)} ${n(-14 - r() * 8)}`
						).join(''),
						'#2b2363',
						0.9
					) +
					line(
						spread(v, 11, 20, (x, r) => {
							const [a, b] = [1 + r() * 2, -14 - r() * 8];
							return `M${n(x + a)} ${n(y + b)}l.800 -7`;
						}).join(''),
						'#a78df0',
						3,
						'stroke-dasharray=".600 2.800"'
					)
			};
		},
		/** The heath in bloom, birches and a sandy path. */
		run(v) {
			const s = stage(v, v.steps, { seed: 21, rough: 0.9 });
			return {
				ink: '#4a1230',
				crest: '#fff4f4',
				stage: s,
				back:
					sky(v, '#ffbfd2', '#fff1ee') +
					daylight(
						v,
						dot([v.x0 + (v.x1 - v.x0) * 0.72, v.peak + 50], 34, '#fff8f1') +
							drift(v, v.x0 + 10, v.peak + 40, 1.1, '#fff5f6') +
							cloud(v.x1 - 48, v.peak + 14, 0.9, '#fff5f6') +
							birds(
								[
									[92, v.peak + 22],
									[102, v.peak + 28]
								],
								'#a8446f'
							)
					) +
					ridge(v, -58, 6, 41, 0.4, '#f8b3c8') +
					fill(s.shape, '#e2799c') +
					marks(v, s, 80, 9, '#cf6189') +
					pines(
						spread(v, 22, 31, (x, r) => [x, s.y(x) + 7 + r() * 8, 13 + r() * 6]),
						'#a8446f',
						'#bd5880'
					) +
					ridge(v, -28, 3, 30, 1.4, '#f2a2b4') +
					heather(
						spread(v, 13, 25, (x, r) => [x, -20 + r() * 8, 7 + r() * 4]),
						'#c94f80',
						'#f49dbd'
					) +
					band(v, -13, '#fbd3c4') +
					heather(
						spread(v, 19, 26, (x, r) => [x, 2 + r() * 8, 8 + r() * 5]),
						'#b8437a',
						'#f49dbd'
					) +
					line('M104 -21H190M104 -13H190', '#a9705c', 2) +
					line('M110 -27V1M134 -27V1M158 -27V1M182 -27V1', '#8f5a4a', 3) +
					birch(-33, 6, 128, ['#f28f6b', '#ffb184']) +
					birch(-17, 1, 98, ['#e87b66', '#ffa27c']) +
					(v.x0 < -60 ? birch(-74, 8, 140, ['#f28f6b', '#ffb184']) : '') +
					(v.x1 > 200 ? birch(206, 6, 132, ['#f28f6b', '#ffb184']) : '') +
					heather(
						spread(v, 15, 28, (x, r) => [x, 22 + r() * 4, 7 + r() * 4]),
						'#a23468',
						'#ee8fb4'
					) +
					group(130, 23, 0.95, rabbit()),
				road: {
					edge: '#c2527f',
					top: '#f7e0c8',
					low: '#e6c5a8',
					line: '#fff6e8',
					near: '#7a2450',
					far: '#5f183d'
				},
				front: (y) =>
					grass(
						spread(v, 10, 17, (x, r) => [x, on(v, x, y), 9 + r() * 9]),
						'#521334'
					) +
					heather(
						spread(v, 21, 20, (x, r) => [x, y + 2, 9 + r() * 6]),
						'#521334',
						'#d9588a'
					)
			};
		}
	};
	/** The garden at the end of the day: a hammock, lights and the bike against the shed. */
	SCENES.rest = (v) => {
		const top = Math.max(-152, v.clear + 48);
		/** The crown of one garden tree; `m` is -1 for its mirror image. */
		const crown = (x, m) =>
			fill(
				circle(x, top, 42) +
					circle(x - 32 * m, top + 26, 27) +
					circle(x + 33 * m, top + 22, 28) +
					circle(x + 10 * m, top + 36, 25),
				'#5546b3'
			) +
			fill(
				circle(x - 8 * m, top - 8, 29) +
					circle(x + 28 * m, top + 14, 19) +
					circle(x - 32 * m, top + 20, 17),
				'#6d5dcd'
			) +
			fill(
				circle(x - 13 * m, top - 15, 15) +
					circle(x + 25 * m, top + 7, 9) +
					circle(x - 35 * m, top + 15, 8),
				'#8b7ce2'
			) +
			fill(
				range(16, (i) =>
					leaf(
						[x - 36 + i * 4.8, top + 10 + ((i * 17) % 40)],
						[x - 33 + i * 4.8, top + 5 + ((i * 17) % 40)],
						[x - 30 + i * 4.8, top + 9 + ((i * 17) % 40)],
						1.6
					)
				).join(''),
				'#9d90ea'
			);
		/** The trunk of one garden tree with a branch; `m` is -1 for its mirror image. */
		const trunk = (x, m) =>
			fill(
				`M${x - 7} 32C${x - 4} 0 ${x - 5} -60 ${x - 6} ${n(top + 20)}H${x + 5}C${x + 4} -60 ${x + 3} 0 ${x + 8} 32z`,
				'#43348f'
			) +
			line(`M${x} -60C${x + 8 * m} -82 ${x + 17 * m} -92 ${x + 25 * m} -104`, '#43348f', 5) +
			line(`M${x - 2} 20C${x - 1} 0 ${x - 2} -30 ${x - 1} -48M${x + 2} -10V-44`, '#5a4aa8', 1);
		const bulbs = range(9, (i) => {
			const t = (i + 0.5) / 9;
			return [-30 + 174 * t, -119 + 4 * 11 * t * (1 - t)];
		});
		return {
			ink: '#2a1f5e',
			lawn: true,
			back:
				sky(v, '#bdb2f4', '#fbe2ec') +
				fill(
					`M${n(v.x0 + (v.x1 - v.x0) * 0.62)} ${n(v.clear + 8)}a17 17 0 1 0 17 23a20 20 0 0 1 -17 -23z`,
					'#fff8e2'
				) +
				fill(
					range(9, (i) => {
						const [x, y] = [18 + ((i * 47) % 108), v.clear + 6 + ((i * 29) % 56)];
						return `M${n(x)} ${n(y - 2)}L${n(x + 0.6)} ${n(y - 0.6)}L${n(x + 2)} ${n(y)}L${n(x + 0.6)} ${n(y + 0.6)}L${n(x)} ${n(y + 2)}L${n(x - 0.6)} ${n(y + 0.6)}L${n(x - 2)} ${n(y)}L${n(x - 0.6)} ${n(y - 0.6)}z`;
					}).join(''),
					'#fff8e2'
				) +
				ridge(v, -88, 5, 30, 1.2, '#c9bff5') +
				trees(
					spread(v, 24, 12, (x, r) => [x, -66, 34 + r() * 12]),
					'#ad9fec',
					'#bfb4f3',
					'#9486e0'
				) +
				fill(
					spread(v, 8, 3, (x) => circle(x, -70, 8)).join('') +
						box(v.x0 - 10, -72, v.x1 - v.x0 + 20, 14),
					'#9485e2'
				) +
				band(v, -62, '#b7aaf0') +
				line(
					spread(v, 6, 31, (x, r) => `M${n(x)} ${n(-58 + r() * 80)}q2.500 -1.600 5 0`).join(''),
					'#a395e8',
					0.9
				) +
				group(76, -60, 0.86, shed('#cf8a5f', '#a9653f', '#4d3f9f', '#ffe08a')) +
				group(49, -71, 0.34, F.alone(v.who, { water: v.water })) +
				trunk(-36, 1) +
				trunk(150, -1) +
				crown(-36, 1) +
				crown(150, -1) +
				fill('M141 -78h17v-13l-8.500 -8l-8.500 8z', '#fbb13c') +
				fill('M138 -89L149.500 -101L161 -89z', '#f0533f') +
				dot([149.5, -85], 2.6, '#43348f') +
				line('M-33 -121Q57 -97 147 -120', '#43348f', 0.8) +
				fill(bulbs.map(([x, y]) => circle(x, y + 3, 6.4)).join(''), '#fff3b8', 'opacity=".38"') +
				fill(bulbs.map(([x, y]) => circle(x, y + 3, 2.6)).join(''), '#ffd45c') +
				grass(
					spread(v, 7, 14, (x, r) => [x, 14 + r() * 22, 6 + r() * 5]),
					'#8b7ce0'
				) +
				fill(spread(v, 15, 16, (x, r) => circle(x, 10 + r() * 24, 1.3)).join(''), '#fff') +
				F.helmet([-13, 36], -8, F.WHO[v.who]) +
				F.rideShoe([121, 23], 4, F.WHO[v.who], true) +
				F.rideShoe([130, 26], -4, F.WHO[v.who], false) +
				// A glass within reach.
				group(
					55,
					35,
					1,
					fill('M-4.600 -14H4.600L3.600 0H-3.600z', '#fff', 'opacity=".75"') +
						fill('M-4 -10H4L3.500 -.800H-3.500z', '#ffc93d') +
						line('M1 -8L5 -20', '#f0533f', 1.2) +
						dot([-3.6, -14.4], 3, '#ffe27a') +
						ring([-3.6, -14.4], 2.2, 0.5, '#f0a92c')
				),
			front: (y) =>
				band(v, y - 4, '#5b49b4') +
				grass(
					spread(v, 8, 17, (x, r) => [x, y, 9 + r() * 9]),
					'#4b3a9f'
				) +
				line(
					spread(v, 9, 44, (x, r) => `M${n(x)} ${n(y + 7 + r() * 20)}q3 -1.800 6 0`).join(''),
					'#4b3a9f',
					1.1
				)
		};
	};
	/** The front door: the bike is ready, the helmet hangs on the bars, you are still inside. */
	SCENES.new = (v) => {
		const top = Math.max(-182, v.clear + 14);
		/** A window of the house, with its shutters. */
		const window = (x) =>
			group(
				x,
				-62,
				1,
				fill(box(-25, -64, 50, 62), '#fffaf2') +
					fill(box(-21, -60, 42, 54), '#a9dbe6') +
					fill('M-21 -60H-6C-8 -38 -14 -26 -21 -20zM21 -60H6C8 -38 14 -26 21 -20z', '#fff1df') +
					fill('M-21 -30L4 -60H12L-21 -20z', '#fff', 'opacity=".4"') +
					line('M0 -60V-6M-21 -34H21', '#fffaf2', 2.4) +
					// The cat waits as well.
					group(
						-8,
						-6,
						0.8,
						fill(
							'M-7 0C-9 -8 -7 -15 -3 -17L-5 -23L-1 -20.500H4L8 -23L6.500 -16C9 -12 9 -5 8 0z',
							'#f2a03d'
						) +
							line('M7 -3C13 -3 14 -9 12 -13', '#f2a03d', 2.4) +
							line('M-1 -12v5M3 -12v5', '#cf7a1f', 1)
					) +
					fill(box(-42, -62, 15, 58) + box(27, -62, 15, 58), '#1d8388') +
					line(
						range(9, (i) => `M-40 ${-57 + i * 6}h11M29 ${-57 + i * 6}h11`).join(''),
						'#0f565f',
						1.1
					) +
					fill(box(-27, -4, 54, 11), '#a04a30') +
					fill(range(11, (i) => circle(-25 + i * 5, -6 - ((i * 5) % 4), 4.4)).join(''), '#3f8f5a') +
					fill(
						range(11, (i) => circle(-24 + i * 4.8, -9 - ((i * 7) % 5), 2.2)).join(''),
						'#f0533f'
					) +
					fill(range(6, (i) => circle(-20 + i * 8, -7 - ((i * 3) % 4), 1.7)).join(''), '#ffc93d')
			);
		const bricks = id('bricks');
		return {
			ink: '#4a1d14',
			back:
				`<pattern id="${bricks}" width="40" height="15" patternUnits="userSpaceOnUse"><rect width="40" height="15" fill="#fde6d2"/><path d="M0 .500H40M0 8H40M10 .500V8M30 8V15" stroke="#f4cfb2" stroke-width="1" fill="none"/></pattern><rect x="${n(v.x0 - 60)}" y="${n(v.y0 - 4)}" width="${n(v.x1 - v.x0 + 120)}" height="${n(v.y1 - v.y0)}" fill="url(#${bricks})"/>` +
				(v.x0 < -92 ? window(-112) : '') +
				window(v.x1 > 215 ? 178 : 160) +
				// The door, with its frame, light and step.
				fill(
					`M-4 24V${n(top + 34)}C-4 ${n(top - 12)} 104 ${n(top - 12)} 104 ${n(top + 34)}V24z`,
					'#fffaf2'
				) +
				fill(`M5 24V${n(top + 38)}H95V24z`, '#1d8388') +
				fill(`M5 ${n(top + 32)}C7 ${n(top - 1)} 93 ${n(top - 1)} 95 ${n(top + 32)}z`, '#ffe9a6') +
				line(
					`M50 ${n(top + 32)}V${n(top + 6)}M50 ${n(top + 32)}L20 ${n(top + 13)}M50 ${n(top + 32)}L80 ${n(top + 13)}`,
					'#fffaf2',
					2
				) +
				fill(box(14, top + 47, 72, 46), '#0f565f') +
				fill(box(17, top + 50, 66, 40), '#bfe6ea') +
				fill(`M17 ${n(top + 78)}L45 ${n(top + 50)}H58L17 ${n(top + 90)}z`, '#fff', 'opacity=".5"') +
				line(`M50 ${n(top + 50)}v40`, '#0f565f', 2.4) +
				fill(box(14, top + 102, 32, 92) + box(54, top + 102, 32, 92), '#17706f') +
				line(`M14 ${n(top + 102)}h32v92M54 ${n(top + 102)}h32v92`, '#3aa9a9', 1) +
				fill(box(38, top + 97, 24, 4), '#fbb13c') +
				dot([89, top + 112], 3.4, '#fbb13c') +
				fill(box(-12, 18, 124, 8), '#e6d3c4') +
				fill(box(-12, 18, 124, 2.4), '#fff6ec') +
				// House number and lamp.
				fill(box(108, top + 52, 15, 12), '#0f565f') +
				line(
					`M112 ${n(top + 55.5)}l1.800 -1v7.400M118.600 ${n(top + 55)}c-3 1 -3.600 6 -.800 6.600c3 .400 3 -4 .200 -3.800`,
					'#fff',
					1.1
				) +
				line(`M-15 ${n(top + 48)}h-7v6`, '#0f3b41', 1.8) +
				fill(`M-28 ${n(top + 54)}H-16L-18 ${n(top + 70)}H-26z`, '#ffe08a') +
				fill(
					`M-30 ${n(top + 54)}L-22 ${n(top + 47)}L-14 ${n(top + 54)}zM-27 ${n(top + 70)}h10v2.400h-10z`,
					'#0f3b41'
				) +
				band(v, 13, '#c9694a') +
				fill(box(-12, 15, 124, 11), '#e6d3c4') +
				fill(box(-12, 15, 124, 2.4), '#fff6ec') +
				line(`M${n(v.x0 - 10)} 19.500H-12M112 19.500H${n(v.x1 + 10)}`, '#a94f34', 0.8) +
				// A pot with a small olive tree.
				group(
					-27,
					25,
					1,
					fill('M-11 -20H11L8 0H-8z', '#e08a4e') +
						fill(box(-12.5, -23, 25, 4.5), '#c9703a') +
						line('M0 -22V-52', '#7a5a42', 2.4) +
						fill(circle(0, -62, 14) + circle(-10, -54, 9) + circle(10, -55, 9.5), '#3f8f5a') +
						fill(circle(-3, -66, 8.4) + circle(9, -59, 5) + circle(-11, -56, 4.4), '#5fb277')
				),
			road: {
				edge: '#d9cdc4',
				top: '#e9ded5',
				low: '#cfc0b4',
				line: '#fffaf4',
				near: '#c4b2a5',
				far: '#b19d8f'
			},
			front: (y) =>
				line(
					range(
						16,
						(i) => `M${n(v.x0 - 20 + i * 24)} ${y - 6}L${n(v.x0 - 34 + i * 26)} ${y + 40}`
					).join('') + `M${n(v.x0 - 10)} ${y + 12}H${n(v.x1 + 10)}`,
					'#b19d8f',
					1
				)
		};
	};
	/** The market square on the day itself: the start, the crowd and stepped gables. */
	SCENES.goal = (v) => {
		const walls = ['#e58a6f', '#f8dca4', '#f7efe3', '#d9735f', '#a9cfb4', '#f3bd6b', '#efb3aa'];
		const darks = ['#c46c54', '#dcb873', '#d8cbb8', '#b85848', '#86b094', '#d69d49', '#d08f86'];
		const roll = dice(19);
		let houses = '';
		let i = 0;
		for (let x = v.x0 - 14; x < v.x1 + 6; i++) {
			const w = 27 + roll() * 11;
			houses += gable(x, w, 112 + roll() * 26, walls[i % 7], darks[i % 7], '#5d8ea6');
			x += w;
		}
		const y = v.clear + 6;
		return {
			ink: '#10333f',
			back:
				sky(v, '#8fd6f2', '#effaff') +
				cloud(v.x0 + 20, y + 58, 1.1, '#fff') +
				cloud(v.x1 - 70, y + 50, 0.9, '#fff') +
				`<g transform="translate(0 -20)">${houses}</g>` +
				bunting([v.x0, y + 40], [(v.x0 + v.x1) / 2, y + 38], 9, [
					'#f0533f',
					'#fbb13c',
					'#1d8388',
					'#fff'
				]) +
				bunting([(v.x0 + v.x1) / 2, y + 38], [v.x1, y + 40], 9, [
					'#fbb13c',
					'#1d8388',
					'#fff',
					'#f0533f'
				]) +
				band(v, -21, '#e9d9c4') +
				crowd(v, -4, ['#7fb6d3', '#5f9cc0', '#9cc8de', '#4a86ad'], 5) +
				crowd(v, 6, ['#5f9cc0', '#3f7ba3', '#86bad6', '#33688e'], 23) +
				// The fence in front of them.
				fill(
					box(v.x0 - 10, -7, v.x1 - v.x0 + 20, 3) + box(v.x0 - 10, 18, v.x1 - v.x0 + 20, 2.4),
					'#dfe8ea'
				) +
				line(
					range(Math.ceil((v.x1 - v.x0) / 5) + 3, (k) => `M${n(v.x0 - 8 + k * 5)} -6V19`).join(''),
					'#dfe8ea',
					1
				) +
				line(
					range(Math.ceil((v.x1 - v.x0) / 46) + 1, (k) => `M${n(v.x0 + 10 + k * 46)} -7V25`).join(
						''
					),
					'#b7c6ca',
					2.4
				) +
				banner(v, y, 'START', '#d23222'),
			road: {
				edge: '#cbb89f',
				top: '#a9b2b6',
				low: '#8f9a9f',
				line: '#fff',
				near: '#5f6d74',
				far: '#4e5b61'
			},
			front: (at0) =>
				line(
					range(14, (k) => `M${n(v.x0 - 20 + k * 26)} ${at0}h13`).join(''),
					'#fff',
					2.4,
					'opacity=".7"'
				)
		};
	};
	/** Windows with the lamp on, each a light and its glow. */
	const lights = (list, size) =>
		fill(list.map(([x, y]) => circle(x, y, size * 1.9)).join(''), '#ffd76a', 'opacity=".22"') +
		fill(list.map(([x, y]) => box(x - size / 2, y - size / 2, size, size)).join(''), '#ffe08a');
	/** Night over any place: a dark veil, stars beside the words and above the hills, a moon and lit windows. */
	const night = (v, place) => {
		const roll = dice(29);
		const wide = v.x1 - v.x0;
		const [mx, my] = [v.x0 + wide * 0.83, v.y0 + 15];
		const stars = range(150, () => [
			v.x0 + roll() * wide,
			v.y0 + 4 + roll() * (v.foot - v.y0),
			0.35 + roll() ** 4
		])
			.filter(([x, y]) => y > v.clear + 5 || x > v.x0 + wide * 0.68)
			.filter(
				([x, y]) =>
					y < (place.stage?.y(x) ?? v.foot) - 8 && Math.hypot(x - mx - 1, y - my - 15) > 24
			)
			// Nor in the words on a hill.
			.filter(([x, y]) => !place.stage?.tops.some((t) => Math.abs(x - t.x) < 22 && y > t.y - 27));
		return (
			`<rect x="${n(v.x0 - 60)}" y="${n(v.y0 - 4)}" width="${n(wide + 120)}" height="${n(v.y1 - v.y0 + 8)}" fill="#0f1a4c" opacity=".6"/>` +
			fill(stars.map(([x, y, r]) => circle(x, y, r)).join(''), '#fff') +
			dot([mx + 1, my + 15], 40, '#fff3cf', 'opacity=".07"') +
			dot([mx + 1, my + 15], 27, '#fff3cf', 'opacity=".1"') +
			fill(`M${n(mx)} ${n(my)}a15 15 0 1 0 15 20a17.500 17.500 0 0 1 -15 -20z`, '#fff3cf') +
			(place.lit ?? '')
		);
	};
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
		SCENES,
		hut,
		mill,
		village,
		cow,
		bale,
		barge,
		duck,
		mas,
		rabbit,
		birch,
		heather,
		poppies,
		reeds,
		gable,
		shed,
		lights,
		night,
		beams,
		hotAir,
		crowd,
		bunting,
		confetti,
		flags,
		barrier,
		stage,
		crest,
		road,
		marks,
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
		crags,
		sky,
		clamp,
		range
	};
})();
