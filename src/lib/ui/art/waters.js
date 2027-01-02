// SPDX-License-Identifier: Apache-2.0
// The places of the water sports, in the same centimetres as the people. A swimmer's water lies on
// y = 0 and you also see what is under it; a boat lies on y = 21 with the far shore at y = -14. The
// hills behind the water are still the workout: as wide as it is long, as high as it is hard. Hard
// days have rougher water. Load after places.js and swimmers.js.
// Copied from docs/prototypes/home/../water/waters.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
export const WATERS = (() => {
	const { fill, line, n, at, dice, id } = D;
	const { leaf, inside, dot, ring } = F;
	const { range, circle, box, spread } = P;

	/* ---- water ---- */
	/** A wavy line: its height at any x. */
	const swell =
		(y, amp, len, off = 0) =>
		(x) =>
			y + amp * (0.7 * Math.sin(x / len + off) + 0.3 * Math.sin((x / len) * 2.3 + off * 2));
	/** The line of a wave across the whole view. */
	const across = (v, w) => {
		const points = [];
		for (let x = v.x0 - 8; x <= v.x1 + 8; x += 4) points.push([x, w(x)]);
		return `M${points.map(at).join('L')}`;
	};
	/** Everything under a wave, down to `low`. */
	const below = (v, w, low) => `${across(v, w)}V${n(low)}H${n(v.x0 - 8)}z`;
	/** A color that runs from the top to the bottom of a part of the picture. */
	const deepening = (v, y0, y1, list, low = v.y1 + 20) => {
		const name = id('deep');
		return `<linearGradient id="${name}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${n(y0)}" y2="${n(y1)}">${list
			.map((c, i) => `<stop offset="${n(i / (list.length - 1))}" stop-color="${c}"/>`)
			.join(
				''
			)}</linearGradient><rect x="${n(v.x0 - 8)}" y="${n(y0)}" width="${n(v.x1 - v.x0 + 16)}" height="${n(low - y0)}" fill="url(#${name})"/>`;
	};
	/** Short flat ripples between two heights; the nearer, the longer. */
	const ripples = (v, y0, y1, step, seed, color, w = 1) =>
		line(
			spread(v, step, seed, (x, r) => {
				const t = r();
				const l = 3 + t * 13 + r() * 5;
				return `M${n(x)} ${n(y0 + t * (y1 - y0))}q${n(l / 2)} ${n(-0.8 - t * 0.8)} ${n(l)} 0`;
			}).join(''),
			color,
			w
		);
	/** Drops, foam and a crown of water where something hits the surface; `s` is its size. */
	const splash = (x, y, s, seed, foam = '#fff', low = false) => {
		const roll = dice(seed);
		const spikes = range(7, (i) => {
			const a = -2.7 + i * 0.37 + roll() * 0.14;
			const l = s * (0.7 + roll() * 0.8);
			const foot = [x + (i - 3) * s * 0.2, y + 1];
			const tip = [foot[0] + Math.cos(a) * l, y + Math.sin(a) * l];
			return leaf(foot, [(foot[0] + tip[0]) / 2, (y + tip[1]) / 2 - s * 0.14], tip, s * 0.11);
		}).join('');
		const drops = range(12, () => {
			const a = -2.9 + roll() * 2.7;
			const l = s * (1 + roll() * 0.9);
			return circle(x + Math.cos(a) * l, y + Math.sin(a) * l, s * (0.03 + roll() * 0.05));
		}).join('');
		const dome = range(8, (i) =>
			circle(x + (i - 3.5) * s * 0.28, y + s * 0.02, s * (0.14 + roll() * 0.14))
		).join('');
		return (low ? '' : fill(spikes + drops, foam, 'opacity=".92"')) + fill(dome, foam);
	};
	/** Bubbles on their way up. */
	const bubbles = (x, y, w, h, count, seed) => {
		const roll = dice(seed);
		return fill(
			range(count, () => {
				const t = roll();
				return circle(x + (roll() - 0.5) * w * (0.4 + t * 0.6), y - t * h, 0.5 + roll() * 1.7);
			}).join(''),
			'#fff',
			'opacity=".6"'
		);
	};

	/* ---- things on and beside the water, each on [0, 0] ---- */
	/** A striped changing cabin. */
	const cabin = (color, dark) =>
		fill(box(-9, -28, 18, 28), '#fffaf0') +
		fill(range(3, (i) => box(-9 + i * 7.2, -28, 3.6, 28)).join(''), color) +
		fill('M-11.500 -27L0 -38.500L11.500 -27z', color) +
		line('M-11.500 -27L0 -38.500L11.500 -27', '#fffaf0', 1.2) +
		fill(box(-4, -20, 8, 20), dark) +
		dot([2.2, -10], 0.8, '#fffaf0');
	/** A parasol over a lounger. */
	const parasol = (a, b) =>
		line('M0 0V-31', '#fffaf0', 1.5) +
		fill('M-18 -24C-15 -35 15 -35 18 -24z', a) +
		fill('M-7 -24C-6 -31.500 -3 -32.500 0 -32.400C3 -32.500 6 -31.500 7 -24z', b) +
		dot([0, -33], 1.2, '#fffaf0') +
		line('M6 -3L24 -6.500L30 -13M9 -3v3M24 -6v6', '#fffaf0', 1.8);
	/** The high chair of the lifeguard, with a ring on it. */
	const guard = () =>
		line('M-7 0L-4 -30M8 0L5 -30M-6 -9H7M-5.500 -17H6', '#fffaf0', 1.8) +
		fill('M-7 -31H8V-28H-7zM-7 -31V-43H-4.500V-31z', '#f0533f') +
		ring([0.5, -13], 4, 2.2, '#f0533f') +
		line('M-3.500 -13h1M3.500 -13h1M.500 -17v1M.500 -10v1', '#fffaf0', 2);
	/** A lighthouse on its rock. */
	const lighthouse = (rock) =>
		fill('M-26 2L-20 -7L-9 -11L6 -12L17 -6L27 2z', rock) +
		fill('M-6 -11L-4 -47H5L7 -11z', '#fffaf0') +
		fill('M-5.300 -24L-4.700 -33H5.700L6.300 -24zM-5.900 -13L-5.600 -17H6.700L7 -13z', '#e5402f') +
		fill('M2 -11L1.400 -47H5L7 -11z', '#7a2140', 'opacity=".16"') +
		fill(box(-6.5, -49, 14, 2.4), '#3a2130') +
		fill(box(-3, -56, 7, 7), '#ffe6a3') +
		line('M-3 -56v7M.500 -56v7M4 -56v7', '#3a2130', 0.8) +
		fill('M-5 -56L.500 -62L6 -56z', '#e5402f');
	/** A willow whose branches hang over the water; `lean` is the way it leans. */
	const willow = (h, lean, dark, mid, light, trunk) => {
		const roll = dice(Math.round(h * 7));
		const top = [lean * h * 0.22, -h * 0.74];
		/** One hanging branch, from the crown down. */
		const strand = (u, drop, w) => {
			const a = [top[0] + u * h * 0.42, top[1] - Math.sqrt(Math.max(0, 1 - u * u)) * h * 0.24];
			const b = [a[0] + u * h * 0.13, a[1] + h * drop];
			return leaf(a, [a[0] + u * h * 0.13, a[1] + h * drop * 0.4], b, h * w);
		};
		return (
			fill(
				`M${n(-h * 0.05)} 0C${n(-h * 0.03)} ${n(-h * 0.3)} ${n(top[0] - h * 0.06)} ${n(-h * 0.45)} ${n(top[0] - h * 0.05)} ${n(top[1])}H${n(top[0] + h * 0.05)}C${n(top[0] + h * 0.02)} ${n(-h * 0.45)} ${n(h * 0.04)} ${n(-h * 0.3)} ${n(h * 0.07)} 0z`,
				trunk
			) +
			`<ellipse cx="${n(top[0])}" cy="${n(top[1] + h * 0.02)}" rx="${n(h * 0.44)}" ry="${n(h * 0.25)}" fill="${dark}"/>` +
			fill(range(15, (i) => strand(-1 + i / 7, 0.5 + roll() * 0.24, 0.05)).join(''), dark) +
			fill(range(13, (i) => strand(-0.94 + i * 0.15, 0.36 + roll() * 0.3, 0.034)).join(''), mid) +
			fill(range(9, (i) => strand(-0.86 + i * 0.17, 0.2 + roll() * 0.26, 0.022)).join(''), light)
		);
	};
	/** A boathouse: two open doors with boats on their racks, and a slip into the water. */
	const boathouse = (wall, dark, roof) =>
		fill(box(-34, -26, 68, 26), wall) +
		fill('M-39 -25L0 -47L39 -25z', roof) +
		line('M-39 -25L0 -47L39 -25', '#fffaf0', 1.5) +
		dot([0, -33.5], 3.8, '#fffaf0') +
		line('M0 -36v2.600h2', dark, 0.8) +
		fill(box(-28, -20, 24, 20) + box(4, -20, 24, 20), dark) +
		line('M-28 -14.500H-4M-28 -9H-4M-28 -3.500H-4', '#f0533f', 1.7) +
		line('M4 -14.500H28M4 -9H28', '#fbb13c', 1.7) +
		line('M4 -3.500H28', '#fffaf0', 1.7) +
		line('M-28 0V-20H-4V0M4 0V-20H28V0', '#fffaf0', 1.3) +
		fill('M-30 0H30L38 7H-38z', '#d9c6a3') +
		line('M0 -47V-62', '#fffaf0', 1.1) +
		fill('M0 -62C5 -64 8 -59 13 -61V-53C8 -51 5 -56 0 -54z', '#f0533f');
	/** A swan. */
	const swan = () =>
		fill('M-10 0C-15 -3 -14 -9 -8 -8.500C-3 -11 6 -10 11 -5.500L16 -8C15 -3 11 0 7 .600z', '#fff') +
		fill('M-6 -3C-3 -8 6 -9 11.500 -5C7 -2 0 -1 -6 -3z', '#dfe9ee') +
		line('M-9 -5C-13 -11 -5 -15 -9 -20C-10 -21.500 -12 -21.500 -13 -20.500', '#fff', 2.5) +
		dot([-12, -20.4], 2, '#fff') +
		fill('M-13.300 -21L-17.600 -18.900L-13 -19z', '#f2853c') +
		line('M-16 2.600h9M-3 3h12', '#fff', 0.7, 'opacity=".8"');
	/** A bridge of stone with three arches. */
	const bridge = (stone, dark) => {
		const d =
			'M-62 0V-9C-36 -19 36 -19 62 -9V0H48C47 -11 27 -11 26 0H13C12 -14 -12 -14 -13 0H-26C-27 -11 -47 -11 -48 0z';
		return (
			fill(d, stone) +
			inside(
				d,
				line('M-64 -7.500C-36 -17 36 -17 64 -7.500', dark, 1) +
					line('M-56 -4h6M-22 -6h5M17 -6h5M-38 -12h5M-4 -14.500h6M30 -12h6M52 -4h5', dark, 0.9)
			)
		);
	};
	/** A small sailing boat. */
	const sail = (hull, one, two) =>
		fill('M-12 -3H13L9 2H-9z', hull) +
		line('M0 -3V-31', '#fffaf0', 0.9) +
		fill('M1.500 -30C9 -22 11 -13 11.500 -5H1.500z', one) +
		fill('M-1.200 -27C-5 -18 -8 -11 -9.500 -5H-1.200z', two);
	/** A small fish. */
	const fish = (x, y, s, way = 1) =>
		`M${n(x)} ${n(y)}q${n(-4 * s * way)} ${n(-3 * s)} ${n(-9 * s * way)} 0l${n(-3 * s * way)} ${n(-2.4 * s)}v${n(4.8 * s)}l${n(3 * s * way)} ${n(-2.4 * s)}q${n(5 * s * way)} ${n(3 * s)} ${n(9 * s * way)} 0z`;
	/** Kelp that sways. */
	const kelp = (list, color) =>
		line(
			list
				.map(
					([x, y, h]) =>
						`M${n(x)} ${n(y)}C${n(x + 6)} ${n(y - h * 0.3)} ${n(x - 7)} ${n(y - h * 0.6)} ${n(x + 3)} ${n(y - h)}`
				)
				.join(''),
			color,
			2
		) +
		fill(
			list
				.map(([x, y, h]) =>
					range(5, (i) => {
						const t = 0.18 + i * 0.17;
						const s = i % 2 ? 1 : -1;
						const px = x + Math.sin(t * 5.6) * 3;
						return leaf(
							[px, y - h * t],
							[px + s * 5, y - h * t - 3],
							[px + s * 9, y - h * t - 8],
							2
						);
					}).join('')
				)
				.join(''),
			color
		);
	return {
		swell,
		deepening,
		across,
		below,
		splash,
		bubbles,
		ripples,
		cabin,
		parasol,
		guard,
		lighthouse,
		willow,
		boathouse,
		swan,
		bridge,
		sail,
		fish,
		kelp
	};
})();
