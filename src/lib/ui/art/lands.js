// SPDX-License-Identifier: Apache-2.0
// Land for the other pages of the app: mountains with a sunny and a shaded side, roads that run
// away from you, and what stands beside them. A landscape is drawn in the pixels of its page; what
// stands in it (a house, a tree, an arch) is drawn in centimetres on [0, 0] and scaled. Load after
// people.js.
// Copied from docs/prototypes/home/lands.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
export const L = (() => {
	const { fill, line, n, dice, mix, id } = D;
	const { leaf, inside, dot, ring, flow } = F;
	const { circle, box, poly, range, clamp } = P;
	/** A color that changes from top to bottom; stops are [share, color, opacity]. */
	const shadeDown = (stops, { flat = false } = {}) => {
		const name = id('sh');
		return [
			name,
			`<linearGradient id="${name}" x1="0" y1="0" x2="${flat ? 1 : 0}" y2="${flat ? 0 : 1}">${stops
				.map(
					([o, color, a = 1]) =>
						`<stop offset="${o}" stop-color="${color}"${a < 1 ? ` stop-opacity="${a}"` : ''}/>`
				)
				.join('')}</linearGradient>`
		];
	};
	/** The sky behind everything, from top to horizon. */
	const sky = (w, h, ...colors) => {
		const [name, defs] = shadeDown(colors.map((c, i) => [i / (colors.length - 1), c]));
		return `${defs}<rect x="-40" y="-40" width="${n(w + 80)}" height="${n(h + 80)}" fill="url(#${name})"/>`;
	};
	/** A sun with a soft glow around it. */
	const sun = (x, y, r, color, glow = color) => {
		const name = id('sun');
		return `<radialGradient id="${name}"><stop offset=".35" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient><circle cx="${n(x)}" cy="${n(y)}" r="${n(r * 2.3)}" fill="url(#${name})"/>${dot([x, y], r, color)}`;
	};
	/** A wavy height, always the same for one seed. */
	const waves = (seed, parts) => {
		const roll = dice(seed);
		const list = parts.map(([amp, long]) => [amp, long, roll() * 6.283]);
		return (x) => list.reduce((sum, [amp, long, off]) => sum + amp * Math.sin(x / long + off), 0);
	};
	/** The land under a line y(x), from x0 to x1, down to `floor`. */
	const under = (y, x0, x1, floor, step = 6) => {
		let d = `M${n(x0)} ${n(floor)}`;
		for (let x = x0; x < x1 + step; x += step) d += `L${n(x)} ${n(y(x))}`;
		return `${d}V${n(floor)}z`;
	};
	/** The line itself. */
	const along = (y, x0, x1, step = 6) => {
		let d = '';
		for (let x = x0; x < x1 + step; x += step) d += `${d ? 'L' : 'M'}${n(x)} ${n(y(x))}`;
		return d;
	};
	/** A share of the way down a broken line. */
	const down = (points, t) => {
		const u = clamp(t, 0, 1) * (points.length - 1);
		const i = Math.min(points.length - 2, Math.floor(u));
		return mix(points[i], points[i + 1], u - i);
	};
	/**
	 * One mountain. The light comes from the left: `tones` are sunlit rock, its folds, shaded rock
	 * and the deepest folds; `snow` the white and the shaded white, down to a share `cap` of the
	 * height. `lean` pushes the middle ridge aside; `streaks: false` keeps words below the snow clear.
	 */
	const peak = ({
		x,
		y,
		base,
		left,
		right,
		seed = 1,
		tones,
		snow = null,
		cap = 0.32,
		lean = 0.1,
		rough = 1,
		bow = 1.3,
		streaks = true
	}) => {
		const roll = dice(seed);
		const high = base - y;
		const STEPS = 9;
		/** One edge of the mountain, from the top down; `dir` is -1 for the left one. */
		const side = (wide, dir) =>
			range(STEPS + 1, (i) => {
				const t = i / STEPS;
				const inner = i && i < STEPS;
				return [
					x +
						dir *
							(wide * (0.2 * t + 0.8 * t ** bow) +
								(inner ? (roll() - 0.5) * wide * 0.09 * rough : 0)),
					y + high * t + (inner ? (roll() - 0.5) * high * 0.045 * rough : 0)
				];
			});
		const [l, r] = [side(left, -1), side(right, 1)];
		const spine = range(STEPS + 1, (i) => {
			const t = i / STEPS;
			const zig = i ? (i % 2 ? 1 : -1) * (0.035 + 0.05 * roll()) * (left + right) * (0.35 + t) : 0;
			return [x + lean * (left + right) * t + zig * 0.5 * rough, y + high * t];
		});
		/** From the middle ridge (0) to the left (-1) or the right edge (1), a share t down. */
		const spot = (t, u) => mix(down(spine, t), down(u < 0 ? l : r, t), Math.abs(u));
		/** A flat piece of rock between a few places on the mountain. */
		const facet = (list) => poly(list.map(([t, u]) => spot(t, u)));
		const [sunlit, warm, shade, deep] = tones;
		const whole = poly([...l, ...[...r].reverse()]);
		let art = fill(whole, sunlit);
		// Side ridges on the sunny face, each with its own small shadow.
		const warmFolds = range(5, (i) => {
			const t = 0.12 + i * 0.17 + roll() * 0.05;
			const u = -(0.2 + roll() * 0.5);
			return facet([
				[t, u],
				[t + 0.12, u + 0.2],
				[t + 0.34, u + 0.12 + roll() * 0.1],
				[t + 0.24, u - 0.06],
				[t + 0.14, u + 0.02]
			]);
		}).join('');
		art += fill(warmFolds, warm);
		art += fill(poly([...spine, ...[...r].reverse()]), shade);
		const deepFolds = range(5, (i) => {
			const t = 0.1 + i * 0.17 + roll() * 0.05;
			const u = 0.16 + roll() * 0.5;
			return facet([
				[t, u],
				[t + 0.1, u + 0.22],
				[t + 0.32, u + 0.2 + roll() * 0.1],
				[t + 0.2, u + 0.04]
			]);
		}).join('');
		art += fill(deepFolds, deep);
		// Rock bands and gullies.
		art += fill(
			range(8, () => {
				const [t, u, s] = [0.24 + roll() * 0.55, roll() * 1.5 - 0.85, 0.03 + roll() * 0.05];
				return leaf(spot(t, u), spot(t + s, u + 0.012), spot(t + s * 2, u + 0.02), high * 0.005);
			}).join(''),
			deep,
			'opacity=".5"'
		);
		if (snow) {
			const [white, cool] = snow;
			/** The lower edge of the snow, in teeth. */
			const teeth = (dir, count) =>
				range(count + 1, (i) => [
					cap * (i % 2 ? 1.28 + roll() * 0.34 : 0.7 + roll() * 0.18) * (i === 0 ? 1.08 : 1),
					dir * (i / count)
				]);
			const [a, b] = [teeth(-1, 6), teeth(1, 5)];
			/** The snow on one side of the mountain. */
			const cut = (list, points) =>
				poly([
					...points.filter((_, i) => i / STEPS < cap * 0.8),
					...[...list].reverse().map(([t, u]) => spot(t, u)),
					...spine.filter((_, i) => i / STEPS < cap * 0.8).reverse()
				]);
			art += fill(cut(a, l), white) + fill(cut(b, r), cool);
			// Snow that stayed behind in the gullies.
			if (!streaks) return art;
			art += fill(
				range(5, () => {
					const [t, u] = [cap * (1.35 + roll() * 0.8), roll() * 1.5 - 0.9];
					return leaf(
						spot(t, u),
						spot(t + 0.04, u + 0.008),
						spot(t + 0.08, u + 0.012),
						high * 0.008
					);
				}).join(''),
				white,
				'opacity=".6"'
			);
		}
		return art;
	};
	/**
	 * A road that runs away from us through points { x, y, w }: w is half its width there. The
	 * ground lies flat, so a road that goes sideways looks thinner.
	 */
	const ribbon = (points, wide = 1, flatness = 0.34) => {
		const [a, b] = [[], []];
		points.forEach((p, i) => {
			const [q, r] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]];
			const [dx, dy] = [r.x - q.x, (r.y - q.y) / flatness];
			const long = Math.hypot(dx, dy) || 1;
			const [ox, oy] = [(-dy / long) * p.w * wide, (dx / long) * p.w * wide * flatness];
			a.push([p.x + ox, p.y + oy]);
			b.push([p.x - ox, p.y - oy]);
		});
		return poly([...a, ...b.reverse()]);
	};
	/** A road that winds smoothly through a few places [x, y, half its width]. */
	const way = (places, count = 60) =>
		range(count, (i) => {
			const s = (i / (count - 1)) * (places.length - 1);
			const q = Math.min(places.length - 2, Math.floor(s));
			const f = s - q;
			/** One of the places around this stretch; at the ends the last one counts again. */
			const p = (o) => places[clamp(q + o, 0, places.length - 1)];
			/** One coordinate on a smooth line through the places. */
			const smooth = (c) =>
				0.5 *
				(2 * p(0)[c] +
					(p(1)[c] - p(-1)[c]) * f +
					(2 * p(-1)[c] - 5 * p(0)[c] + 4 * p(1)[c] - p(2)[c]) * f * f +
					(3 * p(0)[c] - p(-1)[c] - 3 * p(1)[c] + p(2)[c]) * f * f * f);
			return { x: smooth(0), y: smooth(1), w: places[0].length > 2 ? smooth(2) : 1 };
		});
	/** Dashes in the middle of such a road. */
	const dashes = (points, every = 2) => {
		let d = '';
		for (let i = 0; i + 1 < points.length; i += every) d += ribbon(points.slice(i, i + 2), 0.085);
		return d;
	};
	/** Small marks of grass or stubble over an area; `free` keeps places empty. */
	const tufts = (y, x0, x1, deep, count, seed, color, size = 1, free = () => true) => {
		const roll = dice(seed);
		return line(
			range(count, () => {
				const x = x0 + roll() * (x1 - x0);
				const at0 = y(x) + 4 + roll() * deep;
				const w = (3 + roll() * 6) * size;
				return free(x, at0) ? `M${n(x)} ${n(at0)}q${n(w / 2)} ${n(-w * 0.26)} ${n(w)} 0` : '';
			}).join(''),
			color,
			0.9 * size
		);
	};

	/* ---- what stands in the land, in centimetres on [0, 0] ---- */
	/** A wooden house of the mountains: stone below, balcony with flowers, a wide roof. */
	const chalet = (wood = '#a8553d', dark = '#6b2f33', stone = '#f3d9b8', lit = '#ffe9a6') =>
		fill(box(-20, -11, 40, 11), stone) +
		fill('M-20 -11H20V-23L0 -35L-20 -23z', wood) +
		fill('M0 -35L20 -23V-11H6V-31.500z', dark, 'opacity=".28"') +
		line('M-19 -15H19M-19 -19H19M-15 -25.500H15M-8 -30H8', dark, 0.6, 'opacity=".45"') +
		fill('M-26 -20.500L0 -37.500L26 -20.500L24 -17.500L0 -33L-24 -17.500z', dark) +
		fill('M-26 -20.500L0 -37.500L2 -36.200L-22.500 -19z', '#fff', 'opacity=".22"') +
		fill(box(8, -39, 5, 9), stone) +
		fill(box(7, -40.5, 7, 2), dark) +
		fill(box(-13, -21, 6, 6.5) + box(-3, -21, 6, 6.5) + box(7, -21, 6, 6.5), lit) +
		line('M-10 -21v6.500M0 -21v6.500M10 -21v6.500', wood, 0.8) +
		fill(box(-18, -13.5, 36, 2), dark) +
		fill(range(9, (i) => circle(-16 + i * 4, -14, 1.7)).join(''), '#f0533f') +
		fill(range(8, (i) => circle(-14 + i * 4, -13.2, 1.2)).join(''), '#3f8f5a') +
		fill(box(-4, -9, 6, 9), dark) +
		fill(box(-15, -8, 6, 5) + box(8, -8, 6, 5), lit);
	/** A church of the mountains with a pointed tower. */
	const church = (wall = '#fff3df', shade = '#e6c4a4', roof = '#8a3b41') =>
		fill(box(-6, -17, 30, 17), wall) +
		fill(box(10, -17, 14, 17), shade) +
		fill('M-8 -16L4 -27H18L26 -16z', roof) +
		fill(box(-18, -36, 13, 36), wall) +
		fill(box(-10, -36, 5, 36), shade) +
		fill('M-20 -35L-11.500 -62L-3 -35z', roof) +
		line('M-11.500 -62v-6M-13.500 -66h4', roof, 0.9) +
		dot([-12, -30], 2.4, roof) +
		fill(
			'M-14 -20a2 2 0 0 1 4 0v5h-4zM2 -11a1.800 1.800 0 0 1 3.600 0v5H2zM10 -11a1.800 1.800 0 0 1 3.600 0v5H10zM18 -11a1.800 1.800 0 0 1 3.600 0v5H18z',
			roof,
			'opacity=".7"'
		);
	/** A small house for a village. */
	const house = (wall, shade, roof, glass = '#7a3a45') =>
		fill(box(-11, -12, 22, 12), wall) +
		fill(box(2, -12, 9, 12), shade) +
		fill('M-14 -11L-8 -20H8L14 -11z', roof) +
		fill(box(4, -23, 3, 5), roof) +
		fill(box(-8, -9, 3, 4) + box(-2.5, -9, 3, 4) + box(4.5, -9, 3, 4), glass, 'opacity=".75"');
	/** A sheep, or a flock of them. */
	const sheep = (wool = '#fff8ec', face = '#4a2a35') =>
		line('M-4 -4V0M-1.500 -4V0M3 -4V0M5 -4V0', face, 1.3) +
		fill(
			circle(-3, -7, 4) + circle(1, -8.5, 4.2) + circle(5, -7, 3.8) + circle(1, -5.5, 4.2),
			wool
		) +
		fill('M-6.500 -9.500C-10 -10 -11.500 -6.500 -10 -4.500C-8 -4 -6 -6 -6 -8z', face);
	/** A kilometre stone as beside French mountain roads. */
	const milestone = (cap = '#f0533f', body = '#fffaf0', shade = '#e9d8c4', dark = '#c93a2c') => {
		const stone = 'M-13 0V-20C-13 -30 -7 -34 0 -34C7 -34 13 -30 13 -20V0z';
		return (
			`<ellipse cx="3" cy=".500" rx="17" ry="3" fill="#2a0f24" opacity=".22"/>` +
			fill(stone, body) +
			inside(
				stone,
				fill(box(6.5, -36, 10, 38), shade) +
					fill(box(-16, -36, 32, 12.5), cap) +
					fill(box(6.5, -36, 10, 12.5), dark)
			)
		);
	};
	/** A blown-up arch over the road, with flags and people beside it. */
	const arch = (color = '#e23a2a', dark = '#b3271c', text = '') =>
		fill(
			'M-52 0V-46C-52 -68 -40 -78 -22 -78H22C40 -78 52 -68 52 -46V0H36V-44C36 -54 32 -60 22 -60H-22C-32 -60 -36 -54 -36 -44V0z',
			color
		) +
		fill(
			'M36 0V-44C36 -54 32 -60 22 -60H-22C-28 -60 -32 -57.800 -34 -54C-32 -62 -28 -65 -20 -65H24C36 -65 43 -58 43 -44V0z',
			dark
		) +
		line('M-46 -4V-46C-46 -62 -38 -72 -22 -72', '#fff', 2.2, 'opacity=".5"') +
		(text
			? `<text x="0" y="-64.500" text-anchor="middle" font-size="10.500" font-weight="850" letter-spacing="2.500" fill="#fff">${text}</text>`
			: fill(range(12, (i) => box(-24 + i * 4, -75 + (i % 2) * 4, 4, 4)).join(''), '#fff')) +
		fill(box(-55, -3, 22, 3) + box(33, -3, 22, 3), dark);
	/** A flag on a pole, blowing to the left. */
	const flag = (color, pole = '#fff', high = 46) =>
		line(`M0 0V${-high}`, pole, 2.4) +
		fill(
			`M0 ${-high}C-8 ${-high - 4} -14 ${-high + 5} -24 ${-high + 1}V${-high + 17}C-14 ${-high + 21} -8 ${-high + 12} 0 ${-high + 16}z`,
			color
		);
	/** A crowd as small heads, along x from a to b. */
	const people = (a, b, seed, tones, size = 1, y = () => 0) => {
		const roll = dice(seed);
		let art = '';
		for (let x = a; x < b; x += (3.4 + roll() * 2.2) * size) {
			const [h, tone] = [(9 + roll() * 3) * size, tones[Math.floor(roll() * tones.length)]];
			const g = y(x);
			art +=
				fill(
					`M${n(x - 2 * size)} ${n(g)}V${n(g - h + 3 * size)}Q${n(x)} ${n(g - h)} ${n(x + 2 * size)} ${n(g - h + 3 * size)}V${n(g)}z`,
					tone
				) + dot([x, g - h - 0.4 * size], 1.5 * size, roll() > 0.4 ? '#f3c9a8' : '#a8704f');
		}
		return art;
	};

	/** The height of a line of points at x; before the first and after the last point it stays level. */
	const heightOf = (list) => (x) => {
		const i = list.findIndex(([px]) => px >= x);
		if (i <= 0) return list[i < 0 ? list.length - 1 : 0][1];
		const [[x0, y0], [x1, y1]] = [list[i - 1], list[i]];
		return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0 || 1);
	};
	/**
	 * The view that figures.js and places.js draw in: a rider of `k` pixels per centimetre whose
	 * back wheel starts at `left` and stands on `low`; `top` is where the words above it end.
	 */
	const view = (w, h, { k, left, low, top, peak = top + 8, slope = 0, foot = -30, ...rest }) => ({
		move: `translate(${n(left + 33.5 * k)} ${n(low - 34 * k)}) scale(${Math.round(k * 1000) / 1000})`,
		tilt: slope ? `rotate(${-slope} 49.500 34)` : '',
		v: {
			x0: -33.5 - left / k,
			x1: -33.5 + (w - left) / k,
			y0: 34 - low / k,
			y1: 34 + (h - low) / k,
			clear: 34 - (low - top) / k,
			foot,
			peak: 34 - (low - peak) / k,
			rise: (x) => -(x - 49.5) * Math.tan((slope * Math.PI) / 180),
			who: 'man',
			water: 0.6,
			dark: false,
			...rest
		}
	});
	/** Puts a bike of `k` pixels per centimetre with both wheels on the line y(x), around x. */
	const ride = (y, x, k) => {
		const from = x - 49.5 * k;
		let to = x + 49.5 * k;
		for (let i = 0; i < 8; i++)
			to = from + Math.sqrt(Math.max(1, (99 * k) ** 2 - (y(to) - y(from)) ** 2));
		const angle = (Math.atan2(y(to) - y(from), to - from) * 180) / Math.PI;
		return `translate(${n(from)} ${n(y(from))}) rotate(${n(angle)}) scale(${Math.round(k * 1000) / 1000}) translate(0 -34)`;
	};
	return {
		heightOf,
		view,
		ride,
		shadeDown,
		sky,
		sun,
		waves,
		under,
		along,
		down,
		peak,
		ribbon,
		way,
		dashes,
		tufts,
		chalet,
		church,
		house,
		sheep,
		milestone,
		arch,
		flag,
		people,
		flow,
		ring
	};
})();
