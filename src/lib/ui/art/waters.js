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
	const { range, circle, box, poly, group, spread, stage, sky, ridge, crags, cloud, birds } = P;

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
	/** A reef or a bank under water, down to the bottom of the picture. */
	const reef = (v, y, amp, len, off, color) =>
		fill(below(v, swell(y, amp, len, off), v.y1 + 20), color);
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
	/** The hills upside down in the water, flatter than they are. */
	const mirrored = (v, s, y, flatness, color, more) => {
		const points = [];
		for (let x = v.x0 - 8; x <= v.x1 + 8; x += 4)
			points.push([x + Math.sin(x) * 0.8, y + (v.foot - s.y(x)) * flatness]);
		return fill(`M${points.map(at).join('L')}V${n(y)}H${n(v.x0 - 8)}z`, color, more);
	};
	/** Beams of light that fall into the water. */
	const rays = (v, list, low, color = '#fff') =>
		fill(
			list
				.map(([x, w, lean]) => `M${n(x)} 0h${w}L${n(x + w * 2.4 + lean)} ${n(low)}h${n(-w * 2.6)}z`)
				.join(''),
			color,
			'opacity=".09"'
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
	/** Rings where a blade or a drop touched the water. */
	const rings = (x, y, s, color = '#fff') =>
		[1, 0.62, 0.3]
			.map(
				(k, i) =>
					`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(s * k)}" ry="${n(s * k * 0.26)}" fill="none" stroke="${color}" stroke-width="${n(0.9 + i * 0.3)}" opacity="${n(0.45 + i * 0.2)}"/>`
			)
			.join('');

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
	/** The floats of a lane rope along the whole view. */
	const rope = (v, y, r, colors) => {
		const list = [];
		for (let x = v.x0 - 8, i = 0; x < v.x1 + 8; x += r * 2.5, i++)
			list.push([x, colors[Math.floor(i / 6) % colors.length]]);
		return (
			line(`M${n(v.x0 - 8)} ${n(y)}H${n(v.x1 + 8)}`, '#fffaf0', r * 0.5) +
			[...new Set(colors)]
				.map((c) =>
					fill(
						list
							.filter(([, color]) => color === c)
							.map(([x]) => box(x - r, y - r, r * 2, r * 1.8))
							.join(''),
						c
					)
				)
				.join('')
		);
	};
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

	/* ---- the workout as rock ---- */
	/** Broken faces, cracks and a cap on every hard part. */
	const faces = (v, s, c, seed) => {
		const roll = dice(seed);
		return s.tops
			.map((t) => {
				const w = t.b - t.a;
				const deep = v.foot - t.y;
				/** A place on the rock: 0 is its left side, 1 its right side. */
				const X = (u) => t.a + w * u;
				/** A height on the rock: 0 is its top, 1 its foot. */
				const Y = (u) => t.y + deep * u;
				const edge = range(7, (i) => [X(0.5 + i * 0.014 + (roll() - 0.5) * 0.16), Y(i * 0.17)]);
				const second = range(6, (i) => [X(0.79 + (roll() - 0.5) * 0.12), Y(i * 0.2)]);
				return (
					fill(poly([...edge, [X(2), Y(1.02)], [X(1.4), Y(0.8)], [X(1.4), Y(-0.1)]]), c.shade) +
					fill(poly([...second, [X(1.5), Y(1)], [X(1.4), Y(0.8)], [X(1.4), Y(-0.1)]]), c.deep) +
					fill(
						poly([
							[X(0.08), Y(-0.02)],
							[X(0.34), Y(-0.02)],
							[X(0.26), Y(0.2)],
							[X(0.34), Y(0.36)],
							[X(0.2), Y(0.62)],
							[X(0.25), Y(1)],
							[X(-1), Y(1.02)],
							[X(-0.45), Y(0.8)],
							[X(-0.3), Y(0.3)]
						]),
						c.lit
					) +
					(c.layers
						? line(
								range(9, (i) => {
									const y = Y(0.1 + i * 0.105 + roll() * 0.03);
									const a = X(-0.05 + roll() * 0.5);
									return `M${n(a)} ${n(y)}l${n(w * (0.16 + roll() * 0.3))} ${n(1 + roll())}`;
								}).join(''),
								c.layers,
								1
							)
						: '') +
					fill(
						poly(
							range(11, (i) => [
								X(-0.06 + i * 0.112),
								i === 0 || i === 10
									? Y(-0.06)
									: Y(i % 2 ? c.cap * (0.7 + roll() * 0.5) : c.cap * 0.35)
							]).concat([
								[X(1.1), Y(-0.12)],
								[X(-0.1), Y(-0.12)]
							])
						),
						c.top
					)
				);
			})
			.join('');
	};

	/* ---- the places ---- */
	/**
	 * A lake in the wood, for a medium day: every hard part is a wooded hill. A swimmer gets a hut with
	 * a jetty and the water below, a rower a boathouse and the whole lake.
	 */
	const lake = (v, swims) => {
		const s = stage(v, v.steps, { seed: 7, rough: 0.55 });
		const shore = v.foot;
		const wide = v.x1 - v.x0;
		const house = swims ? v.x0 + wide * 0.8 : v.x0 + wide * 0.2;
		const w = swell(0, 1.7, 18, 0.9);
		/** Scatter firs along a shore, keeping only positions accepted by the opening predicate. */
		const firs = (gap, seed, low, high, y, dark, light, open = () => true) =>
			P.pines(
				spread(v, gap, seed, (x, r) => [x, y(x) + r() * 3, low + r() * (high - low)]).filter(
					([x]) => open(x)
				),
				dark,
				light
			);
		return {
			ink: '#1c3a1f',
			crest: '#ffffff',
			stage: s,
			back:
				sky(v, '#c5e384', '#f8fbe2') +
				(v.dark
					? ''
					: dot([v.x0 + wide * 0.62, v.peak + 26], 22, '#fdfee9') +
						cloud(v.x0 + 4, v.peak + 40, 1, '#fdfff0', '#dcefb9') +
						cloud(v.x1 - 50, v.peak + 62, 0.8, '#fdfff0', '#dcefb9') +
						birds(
							[
								[v.x0 + 58, v.peak + 26],
								[v.x0 + 67, v.peak + 20],
								[v.x0 + 75, v.peak + 27]
							],
							'#6d9a55'
						)) +
				ridge(v, shore - 34, 7, 44, 0.9, '#cbe59c') +
				fill(s.shape, '#9ccf7c') +
				P.marks(v, s, 70, 6, '#86bf6b') +
				P.pines(
					spread(v, 11, 13, (x, r) => [x, s.y(x) + 9 + r() * 7, 10 + r() * 6]).filter(
						([, y]) => y < shore - 12
					),
					'#5fa25b',
					'#7bba6d'
				) +
				ridge(v, shore - 13, 3, 30, 2.2, '#6fb062') +
				firs(7, 5, 15, 24, () => shore - 7, '#4c8f50', '#67a95f') +
				fill(box(v.x0 - 8, shore - 8, wide + 16, 9), '#3f7f45') +
				firs(
					9,
					23,
					20,
					33,
					() => shore - 1,
					'#2f7045',
					'#4a9053',
					(x) => Math.abs(x - house) > (swims ? 20 : 36)
				) +
				(swims
					? group(house, shore, 0.8, P.hut('#a8623d', '#5b3226', '#d9b98a', '#ffe9a6'))
					: group(house, shore, 0.9, boathouse('#a8623d', '#3b2320', '#5b3226'))) +
				// The lake, with the wood in it.
				deepening(
					v,
					shore,
					swims ? 2 : shore + 84,
					['#a9dba0', '#57ae8c', '#2a7a6b'],
					4 + (swims ? 0 : 300)
				) +
				mirrored(v, s, shore, swims ? 0.16 : 0.26, '#7fbf78', 'opacity=".4"') +
				fill(
					spread(
						v,
						8,
						23,
						(x, r) =>
							`M${n(x - 4)} ${shore}L${n(x)} ${n(shore + (swims ? 6 : 12) + r() * 7)}L${n(x + 4)} ${shore}z`
					).join(''),
					'#2f7045',
					'opacity=".4"'
				) +
				ripples(v, shore + 3, swims ? -2 : shore + 24, 7, 27, '#effbe0', 1) +
				(swims
					? // The jetty in front of the hut, and the water below.
						fill(
							poly([
								[house - 7, shore],
								[house + 7, shore],
								[house + 15, shore + 17],
								[house - 5, shore + 17]
							]),
							'#d9b98a'
						) +
						line(
							`M${n(house - 3.6)} ${shore + 5}h12M${n(house - 3.8)} ${shore + 9}h14M${n(house - 4.4)} ${shore + 13}h17`,
							'#b08a5c',
							0.8
						) +
						line(
							`M${n(house - 4)} ${shore + 17}v9M${n(house + 14)} ${shore + 17}v9`,
							'#7a5236',
							2
						) +
						fill(below(v, w, v.y1 + 20), '#3aa389') +
						deepening(v, 3, v.y1, ['#3aa389', '#1f7f72', '#124f49']) +
						reef(v, 66, 9, 34, 1.2, '#17665c') +
						fill(
							range(13, (i) =>
								fish(
									v.x0 + 30 + (i % 5) * 10 + Math.floor(i / 5) * 6,
									44 + Math.floor(i / 5) * 7 + ((i * 5) % 4),
									0.75
								)
							).join(''),
							'#a9dfae',
							'opacity=".8"'
						) +
						reef(v, 84, 8, 25, 0.2, '#0f4f45') +
						kelp(
							spread(v, 11, 83, (x, r) => [x, v.y1 + 6, v.y1 - 30 - r() * 30]),
							'#0d463d'
						) +
						rays(
							v,
							[
								[v.x0 + 16, 10, 30],
								[v.x0 + 74, 15, 30],
								[v.x0 + 140, 8, 30],
								[v.x0 + 196, 13, 30]
							],
							v.y1,
							'#f4ffd8'
						)
					: ''),
			...(swims
				? { surface: w, veil: ['#4fd0a8', 0.12], foam: 1 }
				: {
						water: ['#2f8a78', '#effbe0'],
						near: () =>
							ripples(v, 44, v.y1, 6, 33, '#bfe6cf', 1.2) +
							group(v.x1 > 230 ? 196 : 14, v.y1 > 110 ? 76 : 60, 1.2, P.duck()) +
							group(v.x1 > 230 ? 216 : 34, v.y1 > 110 ? 84 : 67, 1, P.duck('#8a6a4c', '#c6a27c')) +
							P.reeds(
								[v.x0 + 4, v.x0 + 10, v.x0 + 17, v.x1 - 5, v.x1 - 12, v.x1 - 21, v.x1 - 29],
								v.y1 + 6 - Math.max(0, v.y1 - 96)
							)
					}),
			lit: ''
		};
	};
	const SCENES = {
		swimmedium: (v) => lake(v, true),
		rowmedium: (v) => lake(v, false),
		/** An open-air pool between the hills: an easy swim, or any swim in a pool. */
		swim(v) {
			const s = stage(v, v.steps, { seed: 2, rough: 0.7 });
			const w = swell(0, 1.1, 15, 0.6);
			const floor = 54;
			/** The far end of the floor lines runs to one point. */
			const tile = (x, y) => [14 + (x - 14) * (1 + (y - floor) / 46), y];
			const colors = [
				['#f0533f', '#8c2a24'],
				['#fbb13c', '#9a5a12'],
				['#1d8388', '#0b474d']
			];
			const room = Math.ceil((v.x1 - v.x0) / 20) + 1;
			return {
				ink: '#0b3b41',
				crest: '#ffffff',
				stage: s,
				back:
					sky(v, '#8fdfe0', '#f2fcee') +
					(v.dark
						? ''
						: dot([v.x0 + (v.x1 - v.x0) * 0.8, v.peak + 8], 25, '#fffbe6') +
							cloud(v.x0 + 6, v.peak + 34, 1.1, '#fff', '#cfeeee') +
							cloud(v.x1 - 62, v.peak + 58, 0.9, '#fff', '#cfeeee') +
							birds(
								[
									[84, v.peak + 22],
									[93, v.peak + 28],
									[76, v.peak + 30]
								],
								'#2f8d94'
							)) +
					ridge(v, v.foot - 24, 6, 42, 1.6, '#bfe9cd') +
					fill(s.shape, '#86cfa4') +
					P.marks(v, s, 70, 6, '#6fbf93') +
					P.trees(
						range(9, (i) => [v.x0 + 12 + i * (v.x1 - v.x0) * 0.122, 0, 13 + (i % 3) * 3]).map(
							([x, , h]) => [x, s.y(x) + 10 + (x % 6), h]
						),
						'#4fab84',
						'#71c79a',
						'#3d7f68'
					) +
					// The hedge, the cabins and the deck.
					fill(
						spread(v, 9, 5, (x, r) => circle(x, -33 - r() * 3, 8 + r() * 2)).join(''),
						'#2f8f74'
					) +
					fill(box(v.x0 - 8, -34, v.x1 - v.x0 + 16, 14), '#2f8f74') +
					fill(spread(v, 11, 6, (x, r) => circle(x, -36 - r() * 2, 4.5)).join(''), '#48aa88') +
					range(room, (i) => {
						const x = v.x0 + 8 + i * 19.5;
						return x < 26 ? group(x, -24, 0.92, cabin(...colors[i % 3])) : '';
					}).join('') +
					group(53, -24, 1, guard()) +
					(v.x1 > 150 ? group(156, -24, 1, parasol('#f0533f', '#fffaf0')) : '') +
					(v.x1 > 190 ? group(208, -24, 1, parasol('#fbb13c', '#fffaf0')) : '') +
					fill(box(v.x0 - 8, -25, v.x1 - v.x0 + 16, 4), '#fff3dc') +
					fill(box(v.x0 - 8, -21.4, v.x1 - v.x0 + 16, 3), '#1d7f92') +
					line(
						range(Math.ceil((v.x1 - v.x0) / 6), (i) => `M${n(v.x0 + i * 6)} -21v2`).join(''),
						'#8fe3e6',
						0.7
					) +
					// The water up to the glass.
					deepening(v, -19, 2, ['#8be6e4', '#3fc3cf'], 4) +
					ripples(v, -17, -2, 7, 27, '#e4fbf8', 1) +
					rope(v, -14.5, 1, ['#f0533f', '#fffaf0']) +
					rope(v, -7, 1.7, ['#f0533f', '#fffaf0']) +
					// Under water: the far wall, the floor and the black line.
					fill(below(v, w, v.y1 + 20), '#2fb4c4') +
					deepening(v, 3, floor, ['#35bccb', '#1f9db2'], floor) +
					line(
						range(5, (i) => `M${n(v.x0 - 8)} ${10 + i * 10}H${n(v.x1 + 8)}`).join('') +
							range(
								Math.ceil((v.x1 - v.x0) / 14) + 1,
								(i) => `M${n(v.x0 + i * 14)} 4V${floor}`
							).join(''),
						'#8fe6e6',
						0.7,
						'opacity=".35"'
					) +
					fill(box(v.x0 - 8, floor, v.x1 - v.x0 + 16, v.y1 - floor + 20), '#7fdcdc') +
					line(
						range(Math.ceil((v.x1 - v.x0) / 16) + 8, (i) => {
							const x = v.x0 - 50 + i * 16;
							return `M${at(tile(x, floor))}L${at(tile(x, v.y1 + 20))}`;
						}).join('') +
							[3, 8, 15, 24, 36, 52, 72]
								.map((y) => `M${n(v.x0 - 8)} ${floor + y}H${n(v.x1 + 8)}`)
								.join(''),
						'#4fc4cb',
						0.9
					) +
					fill(box(v.x0 - 8, floor + 8, v.x1 - v.x0 + 16, 7), '#14505f') +
					line(
						spread(v, 8, 61, (x, r) => {
							const y = floor + 2 + r() * (v.y1 - floor);
							return `M${n(x)} ${n(y)}q4 -2.400 8 0t8 0`;
						}).join(''),
						'#fff',
						1.1,
						'opacity=".5"'
					) +
					rays(
						v,
						[
							[v.x0 + 10, 12, 26],
							[v.x0 + 60, 7, 26],
							[v.x0 + 110, 15, 26],
							[v.x0 + 170, 9, 26],
							[v.x0 + 240, 14, 26]
						],
						v.y1
					),
				surface: w,
				veil: ['#5fe3ec', 0.1],
				foam: 0.8,
				lit: ''
			};
		},
		/** Chalk towers in the sea at the end of the day: every hard part is a tower. */
		swimhard(v) {
			const s = stage(v, v.steps, { sharp: true, seed: 5, rough: 0.1 });
			const w = swell(0, 3.4, 21, 2.3);
			const sun = [v.x0 + (v.x1 - v.x0) * 0.72, v.foot - 20];
			const light = v.x0 + 20;
			return {
				ink: '#4a1030',
				crest: '#fff6e0',
				stage: s,
				back:
					sky(v, '#ff8f7d', '#ffe1ae') +
					(v.dark
						? ''
						: dot(sun, 46, '#ffeec2', 'opacity=".45"') +
							dot(sun, 33, '#fff6d8') +
							cloud(v.x0 + 4, v.peak + 40, 1.2, '#ffc3a8') +
							cloud(v.x1 - 58, v.peak + 66, 1, '#ffd0ae') +
							birds(
								[
									[26, v.peak + 30],
									[36, v.peak + 24],
									[18, v.peak + 22],
									[150, v.peak + 34]
								],
								'#8d2c4a',
								1.1
							)) +
					crags(v, v.foot - 20, 20, 24, 12, '#f7a38a') +
					crags(v, v.foot - 9, 13, 17, 6, '#ec8a7c') +
					fill(s.shape, '#ffd9b8') +
					inside(
						s.shape,
						faces(
							v,
							s,
							{
								shade: '#e8917f',
								deep: '#c96a70',
								lit: '#ffeed6',
								layers: '#d98a7c',
								top: '#7fa866',
								cap: 0.07
							},
							31
						)
					) +
					// The sea, with the towers and the sun in it.
					deepening(v, v.foot, 3, ['#4a9fac', '#1b7189'], 6) +
					mirrored(v, s, v.foot, 0.17, '#ffc9a6', 'opacity=".38"') +
					(v.dark
						? ''
						: line(
								range(9, (i) => {
									const l = 30 - i * 1.4 + (i % 3) * 7;
									return `M${n(sun[0] - l / 2 + (i % 2) * 5)} ${n(v.foot + 2 + i * 2.8)}h${n(l)}`;
								}).join(''),
								'#ffe9b8',
								1.5
							)) +
					group(light, v.foot + 5, 0.9, lighthouse('#7d3a55')) +
					fill(below(v, swell(-16, 1.4, 17, 0.4), 6), '#1f7c93', 'opacity=".75"') +
					line(across(v, swell(-16, 1.4, 17, 0.4)), '#bfe6e2', 1, 'opacity=".8"') +
					fill(below(v, swell(-8, 2.2, 19, 3), 6), '#176a84') +
					line(across(v, swell(-8, 2.2, 19, 3)), '#d8f3ec', 1.2) +
					fill(
						spread(v, 26, 71, (x, r) => {
							const y = swell(-8, 2.2, 19, 3)(x);
							const l = 5 + r() * 7;
							return leaf([x - l, y + 1.4], [x, y - 2], [x + l, y + 1.4], 1.8);
						}).join(''),
						'#fff'
					) +
					// Under water: deep, with rock, kelp and a school of fish.
					fill(below(v, w, v.y1 + 20), '#12617c') +
					deepening(v, 5, 105, ['#135f7a', '#0b3f5c']) +
					reef(v, 60, 10, 30, 2, '#0e4d6b') +
					fill(
						range(19, (i) => {
							const [a, b] = [i % 7, Math.floor(i / 7)];
							return fish(
								v.x0 + 48 + a * 11 + b * 6,
								50 + b * 7 + ((a * 5) % 4),
								0.7 + (a % 3) * 0.12
							);
						}).join(''),
						'#8fd0cf',
						'opacity=".75"'
					) +
					reef(v, 80, 9, 22, 0.4, '#0a3a55') +
					kelp(
						spread(v, 15, 83, (x, r) => [x, v.y1 + 6, v.y1 - 44 - r() * 26]).filter(
							([x]) => x < v.x0 + 52 || x > v.x1 - 56
						),
						'#0f6a63'
					) +
					rays(
						v,
						[
							[v.x0 + 20, 10, -24],
							[v.x0 + 84, 16, -24],
							[v.x0 + 150, 8, -24],
							[v.x0 + 196, 14, -24]
						],
						v.y1,
						'#ffe9c0'
					),
				surface: w,
				veil: ['#39b3c9', 0.15],
				foam: 1.35,
				lit: `<g transform="translate(${n(light)} ${n(v.foot + 5)}) scale(.9)"><path d="M0 -52.500L190 -74V-30z" fill="#ffe6a3" opacity=".16"/>${dot([0.5, -52.5], 9, '#ffe6a3', 'opacity=".4"')}${fill(box(-3, -56, 7, 7), '#fff3cf')}</g>`
			};
		},
		/** A quiet river in the morning, with willows, a boathouse and mist. */
		row(v) {
			const s = stage(v, v.steps, { seed: 11, rough: 0.9 });
			const shore = v.foot;
			const far = 24;
			const left = v.x0 + 14;
			return {
				ink: '#1d3b2c',
				crest: '#ffffff',
				stage: s,
				back:
					sky(v, '#bfe6c4', '#fff7d6') +
					(v.dark
						? ''
						: dot([v.x0 + (v.x1 - v.x0) * 0.3, v.peak + 48], 30, '#fffdea') +
							cloud(v.x1 - 64, v.peak + 30, 1, '#fffef2', '#dcefcf') +
							birds(
								[
									[112, v.peak + 54],
									[121, v.peak + 48],
									[130, v.peak + 53]
								],
								'#5b8a6a'
							)) +
					ridge(v, shore - 36, 7, 46, 0.3, '#d3e9b6') +
					fill(s.shape, '#a5d396') +
					P.marks(v, s, 80, 6, '#8fc582') +
					P.trees(
						range(8, (i) => [v.x0 + 22 + i * (v.x1 - v.x0) * 0.128, 0, 12 + (i % 3) * 3]).map(
							([x, , h]) => [x, s.y(x) + 9 + (x % 7), h]
						),
						'#69ad72',
						'#88c484',
						'#5d7f58'
					) +
					// Mist over the meadows.
					`<rect x="${n(v.x0 - 8)}" y="${n(shore - 34)}" width="${n(v.x1 - v.x0 + 16)}" height="12" rx="6" fill="#fffef0" opacity=".38"/>` +
					ridge(v, shore - 15, 2.5, 33, 1, '#7dbb78') +
					(v.x1 < 200
						? ''
						: group(196, shore - 11, 0.66, P.village('#fdf2df', '#8a6d5c', '#d9694b'))) +
					fill(box(v.x0 - 8, shore - 13, v.x1 - v.x0 + 16, 14), '#63a86a') +
					fill(
						spread(v, 8, 9, (x, r) => circle(x, shore - 9 - r() * 3, 5 + r() * 3)).join(''),
						'#4f9860'
					) +
					// The river.
					deepening(v, shore, shore + 84, ['#d5efd4', '#8ed0c0', '#4fa9a6']) +
					mirrored(v, s, shore, 0.24, '#8cc79a', 'opacity=".4"') +
					fill(
						spread(v, 8, 9, (x, r) => {
							const h = 9 + r() * 8;
							return `M${n(x - 5)} ${shore}Q${n(x)} ${n(shore + h * 1.6)} ${n(x + 5)} ${shore}z`;
						}).join(''),
						'#4f9860',
						'opacity=".45"'
					) +
					group(far, shore, 1, boathouse('#b9533f', '#3b2320', '#7a2f2b')) +
					`<g transform="translate(${n(far)} ${n(shore + 7)}) scale(1 -.5)" opacity=".28">${fill(box(-34, -26, 68, 26), '#b9533f')}${fill('M-39 -25L0 -47L39 -25z', '#7a2f2b')}</g>` +
					group(left, shore + 2, 1, willow(118, 0.7, '#3f8d5c', '#5dab68', '#8fcb7c', '#6b5040')) +
					(v.x1 > 240
						? group(
								v.x1 - 14,
								shore + 3,
								1,
								willow(132, -0.6, '#3f8d5c', '#5dab68', '#8fcb7c', '#6b5040')
							)
						: '') +
					fill(
						range(5, (i) => `M${n(left + 4 + i * 15)} ${shore + 2}q4 24 9 0z`).join(''),
						'#2f7a56',
						'opacity=".28"'
					) +
					ripples(v, shore + 3, shore + 20, 8, 27, '#fbfff0', 1) +
					// Mist over the water.
					`<rect x="${n(v.x0 + (v.x1 - v.x0) * 0.3)}" y="${n(shore - 4)}" width="${n((v.x1 - v.x0) * 0.56)}" height="7" rx="3.500" fill="#fffef0" opacity=".55"/>` +
					`<rect x="${n(v.x0 - 20)}" y="${n(shore + 5)}" width="${n((v.x1 - v.x0) * 0.5)}" height="5" rx="2.500" fill="#fffef0" opacity=".42"/>`,
				water: ['#4fa9a6', '#eafff2'],
				near: () =>
					ripples(v, 44, v.y1, 6, 33, '#d8f6e8', 1.2) +
					group(v.x1 > 230 ? 190 : 8, v.y1 > 110 ? 74 : 58, 1.1, swan()) +
					P.reeds(
						[v.x0 + 3, v.x0 + 8, v.x0 + 14, v.x0 + 21, v.x0 + 29, v.x1 - 4, v.x1 - 10, v.x1 - 18],
						v.y1 + 6 - Math.max(0, v.y1 - 96)
					),
				lit: ''
			};
		},
		/** A lake between the peaks, with the buoys of a race course. */
		rowhard(v) {
			const s = stage(v, v.steps, { sharp: true, seed: 9, rough: 0.12 });
			const shore = v.foot;
			/** A line of buoys across the view. */
			const buoys = (y, r, step, off) =>
				range(Math.ceil((v.x1 - v.x0) / step) + 1, (i) => {
					const x = v.x0 + off + i * step;
					const c = i % 4 ? '#ffe9a8' : '#ff5d47';
					return (
						`<ellipse cx="${n(x)}" cy="${n(y + r * 1.1)}" rx="${n(r * 1.7)}" ry="${n(r * 0.45)}" fill="#12336d" opacity=".4"/>` +
						dot([x, y], r, c) +
						dot([x - r * 0.3, y - r * 0.35], r * 0.3, '#fff', 'opacity=".8"')
					);
				}).join('');
			return {
				ink: '#1a2458',
				crest: '#fff3ea',
				stage: s,
				back:
					sky(v, '#86aef6', '#ffdccb') +
					(v.dark
						? ''
						: cloud(v.x0 + 2, v.peak + 52, 1, '#f1d5ea') +
							cloud(v.x1 - 60, v.peak + 40, 1.1, '#ffe1de')) +
					crags(v, shore - 52, 36, 20, 4, '#d6b3dc') +
					crags(v, shore - 32, 24, 15, 9, '#a893d4') +
					fill(s.shape, '#6c62b4') +
					inside(
						s.shape,
						faces(
							v,
							s,
							{ shade: '#50499c', deep: '#3d3a86', lit: '#8f7ecb', top: '#ffe3dc', cap: 0.2 },
							14
						)
					) +
					ridge(v, shore - 15, 4, 25, 1.4, '#3f4a94') +
					P.pines(
						spread(v, 7.5, 21, (x, r) => [x, shore + 1, 17 + r() * 13]),
						'#1f2f6b',
						'#2c4283'
					) +
					deepening(v, shore, shore + 92, ['#8f93d6', '#3f6fc4', '#1c418f']) +
					mirrored(v, s, shore, 0.3, '#4a4a9c', 'opacity=".42"') +
					fill(
						spread(v, 7.5, 21, (x, r) => {
							const h = 9 + r() * 7;
							return `M${n(x - 3.6)} ${shore}L${n(x)} ${n(shore + h)}L${n(x + 3.6)} ${shore}z`;
						}).join(''),
						'#1f2f6b',
						'opacity=".55"'
					) +
					ripples(v, shore + 3, shore + 22, 6, 27, '#d3dcff', 1) +
					buoys(shore + 11, 1.5, 19, 5),
				water: ['#2a57ad', '#cfdcff'],
				rough: true,
				near: () =>
					ripples(v, 42, v.y1, 4.5, 33, '#9db8f2', 1.3) +
					buoys(Math.min(76, v.y1 - 22), 4.4, 52, 20),
				lit: ''
			};
		}
	};
	return {
		SCENES,
		swell,
		deepening,
		across,
		below,
		splash,
		bubbles,
		rings,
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
		kelp,
		rope,
		faces
	};
})();
