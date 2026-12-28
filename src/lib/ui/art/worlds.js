// SPDX-License-Identifier: Apache-2.0
// The nine places of the Time machine. Each gets the road of the app and draws the land around it:
// `back` lies behind everything, `land` carries the road, `mark` is what you know the place by and
// `fore` stands in front. Pixels of the page; `u` is 1 on a phone.
// Copied from docs/prototypes/home/app/worlds.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { L } from './lands.js';
export const WORLDS = (() => {
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, poplars, trees, group, grass, circle, box, poly } = P;
	const { dot } = F;

	/** Things that grow on the land, small when far away, and never on the road. */
	const grow = (f, count, seed, { x0 = 0, x1 = f.w, y0, y1, size, gap = 8, on = null }) => {
		const roll = dice(seed);
		return range(count, () => {
			const y = y0 + roll() ** 0.8 * (y1 - y0);
			return [
				x0 + roll() * (x1 - x0),
				y,
				size * (0.5 + (0.75 * (y - y0)) / (y1 - y0 || 1)) * (0.8 + roll() * 0.45) * f.u
			];
		})
			.filter(
				([x, y, h]) =>
					f.free(x, y - h * 0.25, gap * f.u + h * 0.22) &&
					f.free(x, y, gap * f.u) &&
					(!on || y > on(x) + 4 * f.u)
			)
			.sort((a, b) => a[1] - b[1]);
	};
	/** The height of a mountain's edge at x, for what stands on the slope itself. */
	const edgeOf = (m, base, bow) => (x) => {
		const share = Math.min(1, Math.abs(x - m.x) / m.half);
		let t = share;
		for (let i = 0; i < 12; i++)
			t -= (0.2 * t + 0.8 * t ** bow - share) / (0.2 + 0.8 * bow * Math.max(t, 0.001) ** (bow - 1));
		return m.top + (base - m.top) * Math.max(0, t);
	};
	/** The land under a line, over the whole width. */
	const land = (f, y, color) => fill(L.under(y, -10, f.w + 10, f.h + 10), color);
	/** A wavy height made of a few waves, each [height, length]. */
	const wave = (seed, ...parts) => L.waves(seed, parts);

	/* ---- Mont Ventoux: the bald giant with its tower ---- */
	const ventoux = (f) => {
		const { w, h, u, mount: m } = f;
		const [a, b] = [
			wave(5, [6 * u, 70 * u], [3 * u, 27 * u]),
			wave(9, [7 * u, 84 * u], [3 * u, 31 * u])
		];
		const base = m.base + 14 * u;
		const field = h * 0.915;
		const tower =
			fill(box(-15, -10, 40, 10), '#fffaf2') +
			fill(box(8, -10, 17, 10), '#e2c9c4') +
			fill(range(5, (i) => box(-11 + i * 7, -7.5, 3.5, 3.5)).join(''), '#7b4263') +
			fill('M-17 -10H27V-12H-17z', '#c9a7a6') +
			fill('M0 -12L1.500 -34H10.500L12 -12z', '#fffaf2') +
			fill('M7 -12V-34H10.500L12 -12z', '#dcbcb9') +
			fill('M-3 -34H15V-37H-3z', '#c9a7a6') +
			fill('M1 -37H11V-43H1z', '#fffaf2') +
			line('M6 -43V-86', '#fffaf2', 3) +
			line('M6 -46V-52M6 -58V-64M6 -70V-76M6 -82V-86', '#e4342b', 3) +
			line('M0 -56H12M2 -68H10', '#e4342b', 1.2);
		return {
			sky: ['#ffbe75', '#ffd199', '#ffe9c6'],
			back:
				L.sun(117 * u, m.top + 44 * u, 29 * u, '#fff5da', '#fff0c8') +
				cloud(w * 0.78, m.top - 6 * u, 0.75 * u, '#fff1d8', '#ffdca8') +
				cloud(w * 0.02, m.top + 16 * u, 0.6 * u, '#fff1d8', '#ffdca8') +
				birds(
					[
						[w * 0.42, m.top - 8 * u],
						[w * 0.455, m.top - 14 * u],
						[w * 0.46, m.top - 3 * u]
					],
					'#a45f73',
					0.8 * u
				) +
				land(f, (x) => m.top + 62 * u + a(x), '#f7b98f') +
				land(f, (x) => m.top + 84 * u + b(x), '#ec9b84') +
				group(
					26 * u,
					m.top + 84 * u + b(26 * u) + 2 * u,
					0.34 * u,
					L.church('#ffe6c8', '#dfae98', '#a4506a')
				) +
				group(
					42 * u,
					m.top + 85 * u + b(42 * u) + 2 * u,
					0.36 * u,
					L.house('#ffe6c8', '#dfae98', '#a4506a')
				) +
				land(f, (x) => m.top + 116 * u + a(x + 70), '#d97f80'),
			land:
				L.peak({
					x: m.x,
					y: m.top,
					base,
					left: m.half,
					right: m.half,
					seed: 14,
					tones: ['#c98197', '#b86d88', '#91507a', '#7c4070'],
					snow: ['#fdf2e6', '#dfc3c0'],
					cap: 0.4,
					lean: 0.06,
					rough: 0.55,
					bow: 1.12
				}) +
				// The white stones run down in streams.
				line(
					range(26, (i) => {
						const [x, y] = [
							m.x + (((i * 37) % 100) / 100 - 0.5) * 120 * u,
							m.top + (14 + ((i * 13) % 42)) * u
						];
						return f.free(x, y, 5 * u) && Math.abs(x - m.x) < (y - m.top) * 1.15
							? `M${n(x)} ${n(y)}l${n((x > m.x ? 3 : -3) * u)} ${n(5 * u)}`
							: '';
					}).join(''),
					'#d9b9b4',
					0.9 * u
				) +
				trees(
					grow(f, 74, 6, { y0: m.top + 84 * u, y1: h * 0.93, size: 9, gap: 7 }),
					'#6b3563',
					'#8a4c78',
					'#4f274e'
				) +
				pines(
					grow(f, 60, 16, { y0: m.top + 70 * u, y1: h * 0.94, size: 17, gap: 7 }),
					'#5a2b58',
					'#7b4270'
				),
			mark: group(m.x + 14 * u, m.top + 4 * u, 0.5 * u, tower),
			road: { top: '#fff8ea', low: '#c58f98', edge: '#7b4263', dash: '#dcb8ae' },
			flag: ['#e4342b', '#3b2057'],
			fore:
				land(f, (x) => field + wave(3, [2.4 * u, 60 * u])(x), '#4b2570') +
				range(3, (r) =>
					range(Math.ceil(w / ((13 + r * 5) * u)) + 1, (i) => {
						const [step, s] = [(13 + r * 5) * u, (0.62 + r * 0.24) * u];
						const [x, y] = [(i + (r % 2) * 0.5) * step, field + (6 + r * 8.5) * u];
						return (
							fill(
								`M${n(x - 9 * s)} ${n(y + 5 * s)}C${n(x - 10 * s)} ${n(y - 5 * s)} ${n(x + 10 * s)} ${n(y - 5 * s)} ${n(x + 9 * s)} ${n(y + 5 * s)}z`,
								['#6a3a96', '#7a48a8', '#8a55b8'][r]
							) +
							line(
								range(
									5,
									(k) =>
										`M${n(x + (k - 2) * 3.4 * s)} ${n(y + 1 * s)}l${n((k - 2) * 1.3 * s)} ${n(-9 * s)}`
								).join(''),
								['#9a6cc4', '#ab7fd2', '#c39ae4'][r],
								1.7 * s
							)
						);
					}).join('')
				).join('')
		};
	};

	/* ---- Alpe d'Huez: hairpins up to the village ---- */
	const alpe = (f) => {
		const { w, h, u, mount: m } = f;
		const far = ['#a6c6ee', '#90b4e2', '#6d94cf', '#5a81bf'];
		const near = ['#86abdc', '#759cd0', '#527ab8', '#456aa6'];
		const snow = ['#ffffff', '#d3e3f7'];
		const foot = m.top + 126 * u;
		const hills = wave(8, [8 * u, 44 * u], [4 * u, 19 * u]);
		/** Everybody in orange stands in one bend. */
		const bend = f.road.reduce(
			(best, p) => (p.y > m.top + 112 * u && p.y < m.top + 146 * u && p.x < best.x ? p : best),
			{ x: 1e9, y: 0 }
		);
		/** People beside the road, with their arms up or a flag. */
		const fans = (count, seed, cx, cy, rx, ry, tones) => {
			const roll = dice(seed);
			return range(count, () => [cx + (roll() - 0.5) * 2 * rx, cy + (roll() - 0.5) * 2 * ry])
				.filter(([x, y]) => f.free(x, y - 2 * u, 4.5 * u))
				.sort((a, b) => a[1] - b[1])
				.map(([x, y]) => {
					const s = 0.62 * u;
					return (
						fill(
							`M${n(x - 2.2 * s)} ${n(y)}V${n(y - 7 * s)}Q${n(x)} ${n(y - 10 * s)} ${n(x + 2.2 * s)} ${n(y - 7 * s)}V${n(y)}z`,
							tones[Math.floor(roll() * tones.length)]
						) + dot([x, y - 10.5 * s], 1.7 * s, roll() > 0.3 ? '#f7d3b4' : '#b57b56')
					);
				})
				.join('');
		};
		const edge = edgeOf(m, m.base + 6 * u, 1.14);
		const lift = [m.x + 30 * u, edge(m.x + 30 * u)];
		/** Something that stands on the slope of the mountain, `dx` from its top. */
		const stand = (dx, s, art) => group(m.x + dx * u, edge(m.x + dx * u) + 2.4 * u, s * u, art);
		return {
			sky: ['#2b62b8', '#4a86d2', '#a5cdf2'],
			back:
				L.sun(w * 0.88, m.top - 4 * u, 17 * u, '#fff6d2', '#d9ecff') +
				cloud(w * 0.08, m.top - 8 * u, 0.8 * u, '#ffffff', '#cfe2f7') +
				cloud(w * 0.76, m.top + 24 * u, 0.7 * u, '#ffffff', '#cfe2f7') +
				[
					[0.02, 26, 0.3, 4],
					[0.98, 30, 0.3, 9],
					[0.4, 14, 0.24, 13],
					[0.78, 44, 0.24, 6]
				]
					.map(([x, y, s, seed]) =>
						L.peak({
							x: w * x,
							y: m.top + y * u,
							base: foot,
							left: w * s,
							right: w * s,
							seed,
							tones: far,
							snow,
							cap: 0.4
						})
					)
					.join('') +
				[
					[0.2, 46, 0.22, 21],
					[0.62, 60, 0.2, 5],
					[0.9, 62, 0.2, 17]
				]
					.map(([x, y, s, seed]) =>
						L.peak({
							x: w * x,
							y: m.top + y * u,
							base: foot + 10 * u,
							left: w * s,
							right: w * s,
							seed,
							tones: near,
							snow,
							cap: 0.26
						})
					)
					.join('') +
				land(f, (x) => foot - 6 * u + hills(x), '#3d74a0') +
				pines(
					range(30, (i) => {
						const x = (i * w) / 29;
						return [x, foot - 2 * u + hills(x), (9 + ((i * 7) % 6)) * u];
					}),
					'#2f6288',
					'#3d74a0'
				) +
				land(f, (x) => foot + 14 * u + hills(x + 60), '#2f7a6c'),
			land:
				L.peak({
					x: m.x,
					y: m.top + 1 * u,
					base: m.base + 6 * u,
					left: m.half,
					right: m.half,
					seed: 31,
					tones: ['#6cc08d', '#58ab7c', '#3a8567', '#2c6f57'],
					cap: 0,
					lean: 0.05,
					rough: 0.75,
					bow: 1.14
				}) +
				// Rock that shows between the meadows.
				fill(
					range(24, (i) => {
						const [x, y] = [
							m.x + (((i * 41) % 100) / 100 - 0.42) * 210 * u,
							m.top + (22 + ((i * 29) % 120)) * u
						];
						return Math.abs(x - m.x) < (y - m.top) * 1.25 && f.free(x + 5 * u, y + 2 * u, 8 * u)
							? `M${n(x)} ${n(y)}l${n(5 * u)} ${n(-3.5 * u)}l${n(8 * u)} ${n(1.5 * u)}l${n(3 * u)} ${n(4 * u)}l${n(-7 * u)} ${n(2 * u)}z`
							: '';
					}).join(''),
					'#b5cbb4',
					'opacity=".55"'
				) +
				L.tufts(
					() => m.top + 60 * u,
					0,
					w,
					h - m.top - 80 * u,
					90,
					8,
					'#7fd09b',
					0.8 * u,
					(x, y) => f.free(x, y, 7 * u) && Math.abs(x - m.x) < (y - m.top) * 1.3
				) +
				pines(
					grow(f, 118, 27, {
						y0: m.top + 52 * u,
						y1: h * 0.93,
						size: 18,
						gap: 6.5,
						on: (x) => m.top + Math.abs(x - m.x) * 0.66
					}),
					'#1f5a48',
					'#35806234'.slice(0, 7)
				),
			mark:
				// The village on the shelf, with its lifts.
				line(
					`M${n(lift[0])} ${n(lift[1] - 8 * u)}L${n(w + 10)} ${n(lift[1] + 56 * u)}`,
					'#dfeaf5',
					0.8 * u
				) +
				[0.3, 0.62, 0.9]
					.map((t) => {
						const [x, y] = [lift[0] + (w + 10 - lift[0]) * t, lift[1] - 8 * u + 64 * u * t];
						return (
							line(`M${n(x)} ${n(y)}v${n(4 * u)}`, '#dfeaf5', 0.9 * u) +
							fill(
								`M${n(x - 3.5 * u)} ${n(y + 4 * u)}h${n(7 * u)}v${n(5 * u)}q0 ${n(1.5 * u)} ${n(-1.5 * u)} ${n(1.5 * u)}h${n(-4 * u)}q${n(-1.5 * u)} 0 ${n(-1.5 * u)} ${n(-1.5 * u)}z`,
								'#ff7a2f'
							)
						);
					})
					.join('') +
				stand(-46, 0.32, L.chalet('#c07a4a', '#6b3a2f', '#f3e3cd', '#ffe9a6')) +
				stand(-26, 0.36, L.chalet('#a8623d', '#5b2f2a', '#f3e3cd', '#ffe9a6')) +
				stand(20, 0.34, L.church('#fff7ea', '#d9cbbd', '#5b2f2a')) +
				stand(41, 0.36, L.chalet('#a8623d', '#5b2f2a', '#f3e3cd', '#ffe9a6')) +
				stand(63, 0.32, L.chalet('#c07a4a', '#6b3a2f', '#f3e3cd', '#ffe9a6')),
			road: { top: '#ffe493', low: '#c9a24e', edge: '#1d5646', dash: '#fffbe6' },
			after:
				group(bend.x - 17 * u, bend.y + 2 * u, 0.4 * u, L.flag('#ff7a2f', '#ffffff', 44)) +
				fans(34, 5, bend.x - 9 * u, bend.y + 3 * u, 14 * u, 11 * u, [
					'#ff7a2f',
					'#ff9a3d',
					'#ff7a2f',
					'#ffffff',
					'#2b62b8'
				]) +
				fans(18, 9, w - 26 * u, m.top + 128 * u, 14 * u, 9 * u, [
					'#ffd34d',
					'#ffffff',
					'#e4342b',
					'#6a56c8'
				]),
			flag: ['#ff7a2f', '#ffffff'],
			fore:
				land(f, (x) => h - 17 * u + wave(4, [4 * u, 52 * u], [2 * u, 21 * u])(x), '#184a43') +
				grass(
					range(Math.ceil(w / (8 * u)), (i) => [
						i * 8 * u,
						h - 12 * u + ((i * 5) % 7) * u,
						(6 + ((i * 7) % 6)) * u
					]),
					'#2f7a62'
				) +
				pines(
					[
						[0.03, 40],
						[0.1, 28],
						[0.3, 25],
						[0.37, 38],
						[0.45, 27],
						[0.62, 26],
						[0.8, 32],
						[0.885, 44],
						[0.965, 30]
					].map(([x, s]) => [w * x, h + 6 * u, s * u]),
					'#0f3331',
					'#1b4b45'
				)
		};
	};

	/** A marmot on its hind legs, keeping watch; stands on [0, 0], about 30 high. */
	const marmot = (fur = '#c79a63', dark = '#8d6238', light = '#f1d7a8') =>
		fill(
			'M-9 0C-13 -9 -10 -20 -4.500 -23C-1 -25 5 -24 7.500 -19C10.500 -13 10.500 -5 8.500 0z',
			fur
		) +
		fill('M1 -20C6 -19 8 -13 7.500 -6C7 -2.500 4 -1 1 -1.500C-1.500 -6 -2 -15 1 -20z', light) +
		fill(
			'M-6 -23C-7.500 -29 -3.500 -34 2.500 -33.500C7.500 -33 11.500 -30 11.500 -27C11.500 -24 7 -21.500 2 -21.500C-2 -21.500 -5 -21.500 -6 -23z',
			fur
		) +
		fill('M-6 -27C-6 -32 -2 -34.500 3 -33.500L1 -29z', dark) +
		dot([-4.2, -31.5], 2, dark) +
		dot([5.5, -29.5], 1.1, '#2a1a10') +
		fill('M10.200 -28.800L12.200 -27.800L10.800 -26.300z', '#2a1a10') +
		line(
			'M4 -17C7.500 -15.500 8.500 -12.500 6.500 -10.500M0 -17C3 -15.500 4.500 -12 3.500 -10.500',
			dark,
			2
		) +
		fill('M-2 -1.500H10C12 -1.500 12 .800 10 .800H-2z', dark) +
		line('M-9 -2C-14 -1 -17 -3 -18.500 -6', dark, 3.5);

	/* ---- Col du Galibier: high, cold and purple ---- */
	const galibier = (f) => {
		const { w, h, u, mount: m } = f;
		const far = ['#e89aa6', '#d687a0', '#a5659b', '#8f5590'];
		const near = ['#b8709f', '#a5659b', '#7d528f', '#6c4583'];
		const glow = ['#fff0e6', '#f3c3c8'];
		const base = m.top + 138 * u;
		const memorial =
			fill('M-17 0V-4H17V0z', '#8f86b8') +
			fill('M-12 -4V-32C-12 -35 12 -35 12 -32V-4z', '#e8dff2') +
			fill('M4 -4V-34.200C9 -34 12 -33.200 12 -32V-4z', '#b9acd6') +
			fill('M-14 -32C-14 -37 14 -37 14 -32C14 -30 -14 -30 -14 -32z', '#f7f1fb') +
			line(
				'M-12 -12H12M-12 -20H12M-12 -26.500H12M-5 -4V-12M4 -12V-20M-4 -20V-26.500M6 -4V-12',
				'#a99cc9',
				0.9
			) +
			dot([-3, -19], 4, '#c9973f') +
			dot([-3.8, -19.8], 2.2, '#e9bd62');
		return {
			sky: ['#57408f', '#7b4f9c', '#f3978f'],
			back:
				fill(
					range(18, (i) =>
						circle(
							((i * 61 + 13) % 100) * w * 0.01,
							m.top - (4 + ((i * 17) % 46)) * u,
							(0.6 + (i % 3) * 0.25) * u
						)
					).join(''),
					'#fff',
					'opacity=".75"'
				) +
				L.sun(94 * u, m.top + 47 * u, 27 * u, '#ffe3c4', '#ffc9b0') +
				fill(
					range(5, (i) => {
						const [x, y, l] = [
							w * (0.04 + i * 0.21),
							m.top + (20 + ((i * 23) % 40)) * u,
							(34 + ((i * 17) % 26)) * u
						];
						return F.leaf([x, y], [x + l / 2, y - 1.5 * u], [x + l, y], 1.6 * u);
					}).join(''),
					'#ffb7a8',
					'opacity=".7"'
				) +
				[
					[0.1, 30, 0.24, 6],
					[0.4, 46, 0.2, 14],
					[0.94, 38, 0.26, 3]
				]
					.map(([x, y, s, seed]) =>
						L.peak({
							x: w * x,
							y: m.top + y * u,
							base,
							left: w * s,
							right: w * s,
							seed,
							tones: far,
							snow: glow,
							cap: 0.42
						})
					)
					.join('') +
				[
					[0.27, 66, 0.2, 8],
					[0.78, 60, 0.2, 25],
					[0.0, 74, 0.16, 11]
				]
					.map(([x, y, s, seed]) =>
						L.peak({
							x: w * x,
							y: m.top + y * u,
							base: base + 10 * u,
							left: w * s,
							right: w * s,
							seed,
							tones: near,
							snow: glow,
							cap: 0.3
						})
					)
					.join('') +
				land(f, (x) => base - 6 * u + wave(5, [6 * u, 50 * u], [3 * u, 20 * u])(x), '#6a4a8c'),
			land:
				L.peak({
					x: m.x,
					y: m.top,
					base: m.base,
					left: m.half,
					right: m.half,
					seed: 19,
					tones: ['#7a72b8', '#6a62a8', '#4a4583', '#3b3772'],
					snow: ['#fff6f2', '#d5caea'],
					cap: 0.3,
					lean: 0.07,
					rough: 0.8,
					bow: 1.12
				}) +
				// Snow that is still there in July, with a blue shadow under it.
				range(17, (i) => {
					const [x, y, s] = [
						m.x + (((i * 43) % 100) / 100 - 0.45) * 230 * u,
						m.top + (44 + ((i * 31) % 104)) * u,
						(0.7 + (i % 4) * 0.22) * u
					];
					if (Math.abs(x - m.x) > (y - m.top) * 1.2 || !f.free(x + 9 * s, y, 9 * u)) return '';
					return (
						fill(
							`M${n(x)} ${n(y + 1.6 * s)}l${n(7 * s)} ${n(-4 * s)}l${n(11 * s)} ${n(1 * s)}l${n(5 * s)} ${n(4 * s)}l${n(-9 * s)} ${n(2.5 * s)}l${n(-6 * s)} ${n(-1.5 * s)}z`,
							'#3b3772'
						) +
						fill(
							`M${n(x)} ${n(y)}l${n(7 * s)} ${n(-4 * s)}l${n(11 * s)} ${n(1 * s)}l${n(5 * s)} ${n(4 * s)}l${n(-9 * s)} ${n(2 * s)}l${n(-6 * s)} ${n(-1.2 * s)}z`,
							i % 2 ? '#f5eefb' : '#ddd2ee'
						)
					);
				}).join('') +
				fill(
					range(46, (i) => {
						const [x, y] = [((i * 57) % 100) * w * 0.01, m.top + (64 + ((i * 37) % 112)) * u];
						return Math.abs(x - m.x) < (y - m.top) * 1.3 && f.free(x, y, 6 * u)
							? `M${n(x)} ${n(y)}l${n(2.5 * u)} ${n(-3 * u)}l${n(3 * u)} ${n(0.5 * u)}l${n(1.5 * u)} ${n(2.5 * u)}z`
							: '';
					}).join(''),
					'#918ac9'
				) +
				L.tufts(
					() => m.top + 76 * u,
					0,
					w,
					h - m.top - 92 * u,
					60,
					11,
					'#8a83c4',
					0.8 * u,
					(x, y) => f.free(x, y, 7 * u) && Math.abs(x - m.x) < (y - m.top) * 1.3
				),
			mark:
				group(m.x + 47 * u, edgeOf(m, m.base, 1.12)(m.x + 47 * u) + 2 * u, 0.42 * u, memorial) +
				group(
					m.x - 36 * u,
					edgeOf(m, m.base, 1.12)(m.x - 36 * u) + 3 * u,
					0.36 * u,
					P.hut('#8f7fb8', '#3b2f63', '#d9cfe8', '#ffd98a')
				),
			road: { top: '#ffecd0', low: '#a98fb5', edge: '#2c2a5e', dash: '#cbb0b8' },
			flag: ['#ffcf4a', '#ffffff'],
			fore:
				land(
					f,
					(x) =>
						h -
						15 * u +
						wave(9, [4 * u, 47 * u], [2 * u, 18 * u])(x) -
						(x > w * 0.72 ? ((x - w * 0.72) / (w * 0.28)) * 12 * u : 0),
					'#262352'
				) +
				fill(
					range(5, (i) => {
						const [x, y, s] = [
							w * [0.07, 0.24, 0.52, 0.68, 0.93][i],
							h - (4 + (i % 2) * 3) * u,
							(0.8 + (i % 3) * 0.35) * u
						];
						return `M${n(x - 11 * s)} ${n(y + 6 * s)}l${n(3 * s)} ${n(-10 * s)}l${n(8 * s)} ${n(-4 * s)}l${n(8 * s)} ${n(5 * s)}l${n(3 * s)} ${n(9 * s)}z`;
					}).join(''),
					'#3d3972'
				) +
				grass(
					range(Math.ceil(w / (9 * u)), (i) => [
						i * 9 * u,
						h - 6 * u + ((i * 5) % 6) * u,
						(6 + ((i * 7) % 5)) * u
					]),
					'#4a4583'
				) +
				fill(
					range(16, (i) =>
						circle(((i * 43 + 5) % 100) * w * 0.01, h - (5 + ((i * 7) % 9)) * u, 1.3 * u)
					).join(''),
					'#ff9fb0'
				) +
				group(w * 0.875, h - 20 * u, 0.62 * u, `<g transform="scale(-1 1)">${marmot()}</g>`)
		};
	};

	/* ---- Mur de Huy: chapels, houses and a church on top ---- */
	const huy = (f) => {
		const { w, h, u, mount: m } = f;
		const autumn = [
			['#c9541f', '#e8762f', '#5e2f20'],
			['#d98a24', '#f2b244', '#5e2f20'],
			['#8e3b26', '#b1502f', '#4a2118']
		];
		/** Houses next to each other; each [x, y, scale, which one]. */
		const row = (list) =>
			list
				.map(([x, y, s, k]) =>
					group(
						x,
						y,
						s,
						L.house(
							...[
								['#c9573a', '#a3402b', '#5e2320', '#ffe7a8'],
								['#f5e2c4', '#dcbf98', '#7a2f26', '#6e4a34'],
								['#e8b98a', '#c99566', '#5e2320', '#ffe7a8'],
								['#d9694b', '#b34c34', '#4a1d1a', '#ffe7a8']
							][k % 4]
						)
					)
				)
				.join('');
		/** Along the road, on the upper side: the seven chapels. */
		const chapel =
			fill(box(-6, -13, 12, 13), '#fff6e4') +
			fill(box(1.5, -13, 4.5, 13), '#dcc3a0') +
			fill('M-8.500 -12L0 -22L8.500 -12z', '#7a2f26') +
			fill('M-3 0V-6.500a3 3 0 0 1 6 0V0z', '#5e2320') +
			line('M0 -22V-28M-2 -26H2', '#7a2f26', 1.2);
		const shrines = [0.34, 0.42, 0.5, 0.585, 0.665, 0.745, 0.83].map((t) => {
			const i = Math.round(t * (f.road.length - 1));
			const [p, q] = [f.road[Math.max(0, i - 6)], f.road[Math.min(f.road.length - 1, i + 6)]];
			const long = Math.hypot(q.x - p.x, q.y - p.y) || 1;
			const c = f.road[i];
			// Always on the side that lies higher.
			const s = q.x > p.x ? 1 : -1;
			return [
				c.x + ((q.y - p.y) / long) * 9 * u * s,
				c.y - (Math.abs(q.x - p.x) / long) * 6 * u,
				(0.34 + ((c.y - m.top) * 0.0011) / u) * u
			];
		});
		const houses = range(60, (i) => {
			const [x, y] = [
				m.x + (((i * 47) % 100) / 100 - 0.36) * 270 * u,
				m.top + (40 + ((i * 29) % 124)) * u
			];
			return [x, y, (0.3 + ((y - m.top) / u) * 0.0021) * u, i];
		})
			.filter(
				([x, y, s]) =>
					Math.abs(x - m.x) < (y - m.top) * 1.15 &&
					f.free(x, y - 5 * u, 13 * s + 4 * u) &&
					f.free(x, y, 6 * u) &&
					shrines.every(([a, b]) => Math.hypot(a - x, b - y) > 15 * u) &&
					y < h - 22 * u
			)
			.filter(([x, y, s], i, all) =>
				all.slice(0, i).every(([a, b]) => Math.abs(a - x) > 34 * s || Math.abs(b - y) > 20 * s)
			)
			.sort((a, b) => a[1] - b[1]);
		return {
			sky: ['#ffd27a', '#ffe09c', '#fff1cf'],
			back:
				L.sun(101 * u, m.top + 40 * u, 26 * u, '#fff8e2', '#fff3cb') +
				cloud(w * 0.74, m.top - 2 * u, 0.8 * u, '#fffaf0', '#ffe9bf') +
				cloud(w * 0.03, m.top + 2 * u, 0.6 * u, '#fffaf0', '#ffe9bf') +
				birds(
					[
						[w * 0.36, m.top + 6 * u],
						[w * 0.4, m.top + 1 * u],
						[w * 0.41, m.top + 12 * u]
					],
					'#a5522f',
					0.8 * u
				) +
				land(f, (x) => m.top + 62 * u + wave(4, [7 * u, 66 * u], [3 * u, 25 * u])(x), '#f7c67d') +
				trees(
					range(26, (i) => {
						const x = (i * w) / 25;
						return [
							x,
							m.top + 66 * u + wave(4, [7 * u, 66 * u], [3 * u, 25 * u])(x),
							(7 + ((i * 5) % 4)) * u
						];
					}),
					'#e9ab5c',
					'#f0b96e',
					'#c98a45'
				) +
				land(f, (x) => m.top + 92 * u + wave(11, [8 * u, 58 * u], [3 * u, 21 * u])(x), '#e8a35a'),
			land:
				L.peak({
					x: m.x,
					y: m.top + 1 * u,
					base: m.base + 10 * u,
					left: m.half,
					right: m.half,
					seed: 9,
					tones: ['#e59a52', '#d6843f', '#b0602f', '#99502a'],
					cap: 0,
					lean: 0.05,
					rough: 0.35,
					bow: 1.12
				}) +
				L.tufts(
					() => m.top + 40 * u,
					0,
					w,
					h - m.top - 54 * u,
					90,
					8,
					'#c9732f',
					0.8 * u,
					(x, y) => f.free(x, y, 7 * u) && Math.abs(x - m.x) < (y - m.top) * 1.3
				) +
				autumn
					.map((c, i) =>
						trees(
							grow(f, 46, 30 + i * 9, {
								y0: m.top + 34 * u,
								y1: h * 0.94,
								size: 12,
								gap: 6,
								on: (x) => m.top + Math.abs(x - m.x) * 0.72
							}).filter(
								([x, y]) =>
									houses.every(
										([a, b, s]) => Math.abs(a - x) > 15 * s || Math.abs(b - y) > 9 * u
									) && shrines.every(([a, b]) => Math.hypot(a - x, b - y) > 10 * u)
							),
							...c
						)
					)
					.join('') +
				row(houses),
			mark:
				group(m.x + 23 * u, m.top + 9 * u, 0.5 * u, L.church('#fff3da', '#dcc095', '#5e2320')) +
				shrines.map(([x, y, s]) => group(x, y, s * 1.15, chapel)).join(''),
			road: { top: '#fff7e6', low: '#c98d58', edge: '#8e4a2a', dash: '#e3c39a' },
			flag: ['#e4342b', '#4a1d1a'],
			fore:
				land(f, (x) => h - 14 * u + wave(6, [3 * u, 50 * u], [2 * u, 19 * u])(x), '#6e2a22') +
				range(Math.ceil(w / (17 * u)) + 1, (i) =>
					fill(
						circle(i * 17 * u, h - (3 - ((i * 5) % 5)) * u, (9 + ((i * 7) % 4)) * u),
						['#8e3b26', '#a84a28', '#7a3322'][i % 3]
					)
				).join('') +
				fill(
					range(40, (i) =>
						circle(((i * 37) % 100) * w * 0.01, h - (3 + ((i * 11) % 10)) * u, 1.2 * u)
					).join(''),
					'#e8a13a',
					'opacity=".8"'
				)
		};
	};

	/* ---- forty kilometres flat: tulips, water and a mill ---- */
	const flat = (f) => {
		const { w, h, u } = f;
		const far = f.end[1] + (h - f.end[1]) * 0.17;
		const eye = [w * 0.56, far - 16 * u];
		/** From a share of the land, 0 far away and 1 close by, to a height. */
		const Y = (t) => far + (h - far) * t;
		/** A strip of land between two heights, with rows that run to one point far away. */
		const strip = (t0, t1, ground, rows = null, count = 26) => {
			const [a, b] = [Y(t0), Y(t1)];
			/** Where a row over the land crosses this height on its way to the far point. */
			const at0 = (x, y) => eye[0] + ((x - eye[0]) * (y - eye[1])) / (h - eye[1]);
			return (
				fill(box(-4, a, w + 8, b - a + 1), ground) +
				(rows
					? fill(
							range(count, (i) => {
								const [p, q] = [
									eye[0] + (i - count / 2) * 46 * u * (h > 400 ? 0.62 : 1),
									24 * u * (h > 400 ? 0.62 : 1)
								];
								return poly([
									[at0(p, a), a],
									[at0(p + q, a), a],
									[at0(p + q, b), b],
									[at0(p, b), b]
								]);
							}).join(''),
							rows
						)
					: '')
			);
		};
		/** Flowers or heads over a strip of the land. */
		const heads = (t0, t1, colors, count, seed) => {
			const roll = dice(seed);
			return colors
				.map((c, k) =>
					fill(
						range(count, () => {
							const t = t0 + roll() * (t1 - t0);
							const y = Y(t);
							return circle(roll() * w, y, (0.7 + 1.5 * t) * u * (0.8 + k * 0.1));
						}).join(''),
						c
					)
				)
				.join('');
		};
		/** A strip of water with its light. */
		const water = (t0, t1) =>
			fill(box(-4, Y(t0), w + 8, Y(t1) - Y(t0)), '#8fd3f0') +
			fill(box(-4, Y(t0), w + 8, 1.2 * u), '#4f9c50') +
			line(
				range(
					14,
					(i) =>
						`M${n(((i * 37) % 100) * w * 0.01)} ${n(Y(t0 + (0.3 + ((i * 3) % 5) * 0.12) * (t1 - t0)))}h${n((9 + ((i * 7) % 13)) * u)}`
				).join(''),
				'#e6f8fe',
				0.9 * u
			);
		const line0 = far + 1 * u;
		return {
			sky: ['#8fd0ee', '#b7e2f5', '#eaf8fc'],
			back:
				L.sun(w * 0.62, far - 78 * u, 17 * u, '#fffbe2', '#fff6cc') +
				cloud(w * 0.7, far - 44 * u, 1.05 * u, '#fff', '#d3ebf7') +
				cloud(w * 0.03, far - 30 * u, 0.95 * u, '#fff', '#d3ebf7') +
				cloud(w * 0.35, far - 60 * u, 0.6 * u, '#fff', '#d3ebf7') +
				birds(
					[
						[w * 0.44, far - 34 * u],
						[w * 0.48, far - 39 * u],
						[w * 0.49, far - 29 * u]
					],
					'#4a8ba3',
					0.8 * u
				) +
				trees(
					range(34, (i) => [(i * w) / 33, line0 + 1 * u, (6 + ((i * 7) % 6)) * u]),
					'#7fb98a',
					'#94c99a',
					'#5f9f6d'
				) +
				group(w * 0.47, line0, 0.36 * u, L.church('#fdf2df', '#cdb8a0', '#c9573a')) +
				group(w * 0.5, line0, 0.4 * u, L.house('#fdf2df', '#dcc3a5', '#d9694b')) +
				group(w * 0.54, line0, 0.36 * u, L.house('#f5e2c4', '#dcc3a5', '#b1452f')),
			land:
				strip(0, 0.1, '#8cc75e', '#a2d673') +
				strip(0.1, 0.2, '#f6cf48', '#e9b92f') +
				water(0.2, 0.255) +
				strip(0.255, 0.4, '#7fbf55', '#93cf68') +
				strip(0.4, 0.53, '#ee5f5c', '#d9474a') +
				strip(0.53, 0.56, '#4f9c50') +
				strip(0.56, 0.7, '#f7a1b5', '#ea86a0') +
				water(0.7, 0.775) +
				strip(0.775, 1.02, '#6fb350', '#80c25f') +
				heads(0.41, 0.52, ['#ff8d86', '#c93a40'], 70, 4) +
				heads(0.57, 0.69, ['#ffd0da', '#e0708d'], 80, 6) +
				L.tufts(
					() => Y(0.79),
					0,
					w,
					(h - Y(0.8)) * 0.9,
					46,
					8,
					'#4f9444',
					0.9 * u,
					(x, y) => f.free(x, y, 7 * u)
				),
			mark:
				group(w * 0.24, Y(0.06), 0.92 * u, P.mill('#9a5a42', '#5b352a', '#fff8ea', 20)) +
				poplars(
					[
						[0.045, 0.62, 58],
						[0.105, 0.46, 46],
						[0.155, 0.36, 36]
					].map(([x, t, s]) => [w * x, Y(t), s * u]),
					'#2f7d57',
					'#4c9f70',
					'#5b4a38',
					0.04
				) +
				poplars(
					[[0.955, 0.72, 66]].map(([x, t, s]) => [w * x, Y(t), s * u]),
					'#2f7d57',
					'#4c9f70',
					'#5b4a38',
					-0.04
				) +
				[
					[0.62, 0.335, 0.4],
					[0.7, 0.36, 0.44],
					[0.44, 0.345, 0.38]
				]
					.filter(([x, t]) => f.free(w * x, Y(t) - 4 * u, 11 * u))
					.map(([x, t, s], i) => group(w * x, Y(t), s * u, P.cow(i % 2 ? '#8a5a3c' : '#4a3a34')))
					.join(''),
			road: { top: '#59646f', low: '#39424c', edge: '#ffffff', dash: '#ffffff' },
			flag: ['#e8483f', '#0c2a3a'],
			fore:
				land(f, (x) => h - 8 * u + wave(6, [2 * u, 50 * u])(x), '#2f6b4a') +
				grass(
					range(Math.ceil(w / (7 * u)), (i) => [i * 7 * u, h + 1 * u, (9 + ((i * 7) % 8)) * u]),
					'#23543d'
				) +
				line(
					range(12, (i) => {
						const x = ((i * 47 + 11) % 100) * w * 0.01;
						return `M${n(x)} ${n(h)}l${n(1 * u)} ${n(-15 * u)}`;
					}).join(''),
					'#2f7d57',
					1.1 * u
				) +
				range(12, (i) => {
					const [x, y] = [((i * 47 + 11) % 100) * w * 0.01 + 1 * u, h - 15 * u];
					return fill(
						`M${n(x - 3 * u)} ${n(y - 5 * u)}Q${n(x - 1.5 * u)} ${n(y - 3 * u)} ${n(x)} ${n(y - 6 * u)}Q${n(x + 1.5 * u)} ${n(y - 3 * u)} ${n(x + 3 * u)} ${n(y - 5 * u)}Q${n(x + 3.6 * u)} ${n(y + 1 * u)} ${n(x)} ${n(y + 1 * u)}Q${n(x - 3.6 * u)} ${n(y + 1 * u)} ${n(x - 3 * u)} ${n(y - 5 * u)}z`,
						['#ef6f6c', '#ffd34d', '#f7a1b5'][i % 3]
					);
				}).join('')
		};
	};

	/** A lamp post for a park or a quay. */
	const lamp = (dark, lit) =>
		line('M0 0V-34', dark, 1.8) +
		fill('M-3 0H3L2 -4H-2z', dark) +
		fill('M-4 -34H4L3 -43H-3z', lit) +
		fill('M-5 -43H5L0 -47z', dark) +
		line('M0 -34V-43', dark, 0.7);
	/** A bench beside the road. */
	const bench = (wood, dark) =>
		line('M-11 0V-7M11 0V-7M-11 -7V-15M11 -7V-15', dark, 1.5) +
		line('M-14 -7.500H14', wood, 2.2) +
		line('M-13.500 -11.500H13.500M-13.500 -14.800H13.500', wood, 1.7);
	/** A sailing boat. */
	const sail = (hull, one, two) =>
		fill('M-15 0H16L11 7H-10z', hull) +
		line('M0 0V-36', '#5b4a44', 1.2) +
		fill('M1.500 -35C9 -22 12 -12 13 -3H1.500z', one) +
		fill('M-1.500 -31C-8 -20 -11 -11 -12 -3H-1.500z', two);

	/* ---- five kilometres: a round in the park ---- */
	const five = (f) => {
		const { w, h, u, end } = f;
		const far = end[1] - 2 * u;
		const [a, b, c] = [
			wave(3, [5 * u, 60 * u], [2 * u, 23 * u]),
			wave(12, [6 * u, 71 * u], [2 * u, 26 * u]),
			wave(7, [5 * u, 66 * u], [2 * u, 29 * u])
		];
		const pond = [w * 0.5, f.road.length ? h * 0.79 : 0];
		/** A strip of short grass. */
		const lawn = (y, light) =>
			fill(
				range(9, (i) => {
					const x = w * (i * 0.13 - 0.05);
					return `M${n(x)} ${n(y(x))}L${n(x + w * 0.065)} ${n(y(x + w * 0.065))}L${n(x + w * 0.03)} ${n(h)}H${n(x - w * 0.06)}z`;
				}).join(''),
				light,
				'opacity=".5"'
			);
		const [y1, y2, y3] = [
			(x) => far + 14 * u + a(x),
			(x) => far + 46 * u + b(x),
			(x) => far + 92 * u + c(x)
		];
		/** Leaves out what would stand on the road. */
		const clear = (list) =>
			list.filter(
				([x, y, s]) => Math.abs(x - pond[0]) > 64 * u || Math.abs(y - pond[1]) > 21 * u || s < 0
			);
		return {
			sky: ['#bfe9d2', '#d6f2dc', '#f4fbe8'],
			back:
				L.sun(w * 0.64, far - 47 * u, 17 * u, '#fffde8', '#fffad0') +
				cloud(w * 0.12, far - 42 * u, 0.9 * u, '#ffffff', '#d3efdf') +
				cloud(w * 0.76, far - 74 * u, 0.7 * u, '#ffffff', '#d3efdf') +
				birds(
					[
						[w * 0.44, far - 50 * u],
						[w * 0.48, far - 55 * u],
						[w * 0.49, far - 45 * u]
					],
					'#5da07c',
					0.8 * u
				) +
				// The town behind the trees.
				fill(
					range(9, (i) =>
						box(
							w * (0.02 + i * 0.115),
							far - (18 + ((i * 13) % 20)) * u,
							(18 + ((i * 7) % 12)) * u,
							60 * u
						)
					).join(''),
					'#b4dfc9'
				) +
				group(w * 0.3, far - 8 * u, 0.62 * u, L.church('#b4dfc9', '#a5d6bd', '#9ccfb5')) +
				trees(
					range(40, (i) => [(i * w) / 39, far + (6 + ((i * 7) % 5)) * u, (15 + ((i * 5) % 8)) * u]),
					'#8accA0'.toLowerCase(),
					'#9ed8ae',
					'#6fae86'
				),
			land:
				land(f, y1, '#97d688') +
				lawn(y1, '#a5de95') +
				trees(
					grow(f, 26, 5, { y0: far + 10 * u, y1: far + 44 * u, size: 22, gap: 9 }),
					'#4d9f63',
					'#69b978',
					'#6b4a35'
				) +
				land(f, y2, '#7cc877') +
				lawn(y2, '#8ad283') +
				land(f, y3, '#5cb06a') +
				lawn(y3, '#68ba74') +
				// The pond.
				`<ellipse cx="${n(pond[0])}" cy="${n(pond[1] + 1.5 * u)}" rx="${n(56 * u)}" ry="${n(14 * u)}" fill="#3f9360"/><ellipse cx="${n(pond[0])}" cy="${n(pond[1])}" rx="${n(54 * u)}" ry="${n(12.5 * u)}" fill="#8fd3ee"/><ellipse cx="${n(pond[0] - 6 * u)}" cy="${n(pond[1] - 3 * u)}" rx="${n(38 * u)}" ry="${n(6 * u)}" fill="#b4e4f6"/>` +
				line(
					range(
						9,
						(i) =>
							`M${n(pond[0] + (((i * 41) % 90) - 45) * u)} ${n(pond[1] + (((i * 5) % 12) - 4) * u)}h${n((6 + ((i * 7) % 9)) * u)}`
					).join(''),
					'#e9f9fe',
					1 * u
				) +
				L.tufts(
					() => far + 24 * u,
					0,
					w,
					h - far - 40 * u,
					80,
					8,
					'#4d9f5d',
					0.8 * u,
					(x, y) =>
						f.free(x, y, 6 * u) &&
						(Math.abs(x - pond[0]) > 58 * u || Math.abs(y - pond[1]) > 17 * u)
				),
			mark:
				trees(
					clear(grow(f, 34, 41, { y0: far + 52 * u, y1: h * 0.93, size: 31, gap: 7 })),
					'#2f8a55',
					'#4aa76b',
					'#6b4a35'
				) +
				trees(
					clear(grow(f, 15, 77, { y0: far + 60 * u, y1: h * 0.92, size: 29, gap: 7 })),
					'#e8942f',
					'#f8bb55',
					'#6b4a35'
				) +
				group(pond[0] - 22 * u, pond[1] + 3 * u, 0.42 * u, P.duck('#ffffff', '#ffffff')) +
				group(pond[0] + 16 * u, pond[1] + 6 * u, 0.44 * u, P.duck()) +
				group(pond[0] + 27 * u, pond[1] + 3 * u, 0.34 * u, P.duck('#8a6a4c', '#c6a27c')) +
				group(pond[0] - 4 * u, pond[1] - 15 * u, 0.5 * u, bench('#b5713f', '#3a4a42')) +
				(f.free(w * 0.42, far + 48 * u, 6 * u)
					? group(w * 0.42, far + 48 * u, 0.52 * u, lamp('#236246', '#fff3c4'))
					: '') +
				(f.free(w * 0.7, far + 66 * u, 6 * u)
					? group(w * 0.7, far + 66 * u, 0.6 * u, lamp('#236246', '#fff3c4'))
					: ''),
			road: { top: '#fff6df', low: '#cbb98d', edge: '#3f9360', dash: '#e2d2ab' },
			flag: ['#e8483f', '#174a35'],
			fore:
				land(f, (x) => h - 10 * u + wave(5, [3 * u, 48 * u], [2 * u, 19 * u])(x), '#236246') +
				grass(
					range(Math.ceil(w / (7 * u)), (i) => [i * 7 * u, h - 2 * u, (9 + ((i * 7) % 8)) * u]),
					'#1b5038'
				) +
				P.poppies(
					range(9, (i) => [((i * 41 + 8) % 100) * w * 0.01, h - 1 * u, (12 + ((i * 5) % 6)) * u])
				)
		};
	};

	/* ---- ten kilometres: along the bay, under the red bridge ---- */
	const ten = (f) => {
		const { w, h, u, end } = f;
		const deck = end[1] - 14 * u;
		const shore = end[1] - 2 * u;
		const towers = [w * 0.075, w * 0.485, w * 0.895];
		const top = deck - 38 * u;
		/** The height of the bridge's cable at x. */
		const sag = (x) => {
			const i = x < towers[0] ? -1 : x < towers[1] ? 0 : x < towers[2] ? 1 : 2;
			const [p, q] =
				i < 0
					? [towers[0] - (towers[1] - towers[0]), towers[0]]
					: i > 1
						? [towers[2], towers[2] + (towers[1] - towers[0])]
						: [towers[i], towers[i + 1]];
			const t = (x - p) / (q - p);
			return top + 4 * t * (1 - t) * (deck - top - 4 * u);
		};
		/** The cable along the whole bridge, `dy` lower. */
		const cable = (dy) =>
			`M${range(Math.ceil(w / (4 * u)) + 2, (i) => `${n(i * 4 * u)} ${n(sag(i * 4 * u) + dy)}`).join('L')}`;
		/** A row of towers. */
		const skyline = (seed, y, low, high, wide, wall, glass) => {
			const roll = dice(seed);
			let art = '';
			for (let x = -10 * u; x < w + 10 * u;) {
				const [bw, bh] = [wide * (0.7 + roll() * 0.7) * u, (low + roll() * (high - low)) * u];
				const cap = roll();
				art += fill(
					box(x, y - bh, bw, bh + 6 * u) +
						(cap > 0.78
							? `M${n(x + bw * 0.2)} ${n(y - bh)}L${n(x + bw / 2)} ${n(y - bh - 16 * u)}L${n(x + bw * 0.8)} ${n(y - bh)}z`
							: cap > 0.5
								? box(x + bw * 0.2, y - bh - 5 * u, bw * 0.6, 6 * u)
								: ''),
					wall
				);
				if (glass)
					art += fill(
						range(Math.floor(bh / (7 * u)), (r) =>
							range(Math.floor(bw / (6 * u)), (k) =>
								roll() > 0.35
									? box(x + (2.5 + k * 6) * u, y - bh + (4 + r * 7) * u, 2.4 * u, 3 * u)
									: ''
							).join('')
						).join(''),
						glass
					);
				x += bw + (roll() > 0.6 ? 5 : 1) * u;
			}
			return art;
		};
		const [a, b] = [
			wave(8, [5 * u, 62 * u], [2 * u, 25 * u]),
			wave(15, [5 * u, 70 * u], [2 * u, 22 * u])
		];
		return {
			sky: ['#a9dcd6', '#cbebe2', '#f3faee'],
			back:
				L.sun(w * 0.6, deck - 66 * u, 18 * u, '#ffffff', '#fbfff0') +
				cloud(w * 0.08, deck - 74 * u, 0.85 * u, '#ffffff', '#cdeae4') +
				cloud(w * 0.76, deck - 82 * u, 0.7 * u, '#ffffff', '#cdeae4') +
				birds(
					[
						[w * 0.34, deck - 62 * u],
						[w * 0.38, deck - 67 * u],
						[w * 0.39, deck - 56 * u]
					],
					'#3f8f86',
					0.8 * u
				) +
				skyline(4, shore - 6 * u, 24, 62, 17, '#a4d8ca', '') +
				skyline(9, shore - 4 * u, 14, 40, 20, '#7fc4b2', '#c9ece0') +
				// The bay.
				fill(box(-4, shore - 6 * u, w + 8, h), '#3fa59a') +
				fill(box(-4, shore - 6 * u, w + 8, 9 * u), '#58b8ac') +
				line(
					range(
						34,
						(i) =>
							`M${n(((i * 37) % 100) * w * 0.01)} ${n(shore + (((i * 11) % 34) - 3) * u)}h${n((6 + ((i * 7) % 16)) * u)}`
					).join(''),
					'#a9e2d8',
					1 * u
				) +
				group(w * 0.27, shore + 9 * u, 0.5 * u, sail('#7a3b2c', '#ffffff', '#ffcf4a')) +
				group(w * 0.665, shore + 4 * u, 0.4 * u, sail('#2c4a5a', '#ffffff', '#f3a48f')) +
				group(w * 0.16, shore + 3 * u, 0.32 * u, sail('#2c4a5a', '#ffffff', '#ffffff')),
			land:
				// The bridge.
				line(cable(0), '#e8674a', 1.6 * u) +
				line(
					range(Math.ceil(w / (7 * u)), (i) => {
						const x = i * 7 * u;
						return `M${n(x)} ${n(sag(x))}V${n(deck)}`;
					}).join(''),
					'#e8674a',
					0.6 * u
				) +
				towers
					.map(
						(x) =>
							fill(
								box(x - 4.2 * u, top - 5 * u, 3 * u, shore - top + 14 * u) +
									box(x + 1.2 * u, top - 5 * u, 3 * u, shore - top + 14 * u),
								'#d9553d'
							) +
							fill(
								box(x + 2.4 * u, top - 5 * u, 1.8 * u, shore - top + 14 * u) +
									box(x - 2.2 * u, top - 5 * u, 1 * u, shore - top + 14 * u),
								'#b8402c'
							) +
							fill(
								[0, 13, 26].map((d) => box(x - 4.2 * u, top + d * u, 8.4 * u, 3 * u)).join('') +
									box(x - 5 * u, top - 6 * u, 10 * u, 2.4 * u),
								'#d9553d'
							) +
							fill(box(x - 8 * u, shore + 5 * u, 16 * u, 5 * u), '#8fb9b1') +
							fill(box(x - 8 * u, shore + 10 * u, 16 * u, 1.5 * u), '#2b8478')
					)
					.join('') +
				fill(box(-4, deck, w + 8, 4.4 * u), '#c94f38') +
				fill(box(-4, deck, w + 8, 1.4 * u), '#f08a6c') +
				line(
					range(
						Math.ceil(w / (6 * u)),
						(i) =>
							`M${n(i * 6 * u)} ${n(deck + 4.4 * u)}l${n(3 * u)} ${n(3 * u)}l${n(3 * u)} ${n(-3 * u)}`
					).join(''),
					'#b8402c',
					0.8 * u
				) +
				// The near shore.
				land(
					f,
					(x) =>
						shore +
						28 * u +
						a(x) -
						(x > w * 0.6 ? Math.min(1, (x - w * 0.6) / (w * 0.18)) * 23 * u : 0),
					'#2f9183'
				) +
				land(f, (x) => shore + 50 * u + b(x), '#237b6e') +
				land(f, (x) => shore + 88 * u + a(x + 80), '#19695f') +
				L.tufts(
					() => shore + 36 * u,
					0,
					w,
					h - shore - 48 * u,
					80,
					8,
					'#3fa58f',
					0.8 * u,
					(x, y) => f.free(x, y, 6 * u)
				) +
				trees(
					grow(f, 40, 21, { y0: shore + 46 * u, y1: h * 0.94, size: 27, gap: 7 }),
					'#3f9c80',
					'#62bd9b',
					'#0f4f49'
				) +
				pines(
					grow(f, 20, 55, { y0: shore + 44 * u, y1: h * 0.94, size: 26, gap: 7 }),
					'#0f4f49',
					'#1d6a60'
				),
			mark: '',
			road: { top: '#fff6df', low: '#b7a984', edge: '#0f5a52', dash: '#e0d1ab' },
			flag: ['#ffcf4a', '#0b3f3a'],
			fore:
				land(f, (x) => h - 9 * u + wave(5, [3 * u, 48 * u], [2 * u, 19 * u])(x), '#0f4f49') +
				grass(
					range(Math.ceil(w / (7 * u)), (i) => [i * 7 * u, h - 1 * u, (9 + ((i * 7) % 8)) * u]),
					'#0b3f3a'
				) +
				fill(
					range(18, (i) =>
						circle(((i * 41 + 8) % 100) * w * 0.01, h - (6 + ((i * 5) % 8)) * u, 1.3 * u)
					).join(''),
					'#ffcf4a'
				)
		};
	};

	/* ---- half marathon: along the sea at sundown ---- */
	const halfway = (f) => {
		const { w, h, u, end } = f;
		const sea = end[1] - 3 * u;
		const sx = w * 0.4;
		const [a, b] = [
			wave(8, [5 * u, 58 * u], [2 * u, 25 * u]),
			wave(15, [5 * u, 66 * u], [2 * u, 22 * u])
		];
		/** Where sand and water meet: from the right edge down to the left. */
		const shore = (x) =>
			sea + 5 * u + (1 - Math.min(1, Math.max(0, (x - w * 0.12) / (w * 0.6)))) ** 1.3 * 45 * u;
		const light =
			fill('M-7 0L-4.800 -48H4.800L7 0z', '#ffffff') +
			fill('M1 0V-48H4.800L7 0z', '#ecd2cc') +
			fill('M-6.600 -8L-6 -20H6L6.600 -8zM-5.500 -30L-5 -41H5L5.500 -30z', '#e8483f') +
			fill('M1 -8V-20H6L6.600 -8zM1 -30V-41H5L5.500 -30z', '#bf2f2c') +
			fill(box(-7, -51, 14, 3), '#5b2338') +
			fill(box(-4, -60, 8, 9), '#fff0b0') +
			line('M-4 -60V-51M0 -60V-51M4 -60V-51', '#5b2338', 0.8) +
			fill('M-6 -60H6L0 -67z', '#5b2338') +
			line('M0 -67V-71', '#5b2338', 1) +
			fill('M-2 0V-6a2 2 0 0 1 4 0V0z', '#5b2338');
		/** A beach hut. */
		const hut = (color, dark) =>
			fill(box(-7, -12, 14, 12), color) +
			fill(box(1.5, -12, 5.5, 12), dark) +
			fill('M-9 -11.500L0 -19L9 -11.500z', '#fff6ea') +
			fill('M-9 -11.500L0 -19L.800 -18.300L-7 -11.500z', '#ffffff') +
			line('M-3.500 -12V0M0 -12V0', '#fff6ea', 0.9);
		const huts = [
			['#ef6f6c', '#cf4f52'],
			['#ffffff', '#e3d2cb'],
			['#2c98a0', '#1f7a83'],
			['#ffd34d', '#dca92c'],
			['#7d6bd6', '#604fb4']
		];
		return {
			sky: ['#ffad9d', '#ffc3ab', '#ffe7c4'],
			back:
				L.sun(sx, sea - 7 * u, 31 * u, '#ffe27a', '#fff0a8') +
				cloud(w * 0.05, sea - 62 * u, 0.9 * u, '#ffe0d2', '#ffc0ae') +
				cloud(w * 0.6, sea - 74 * u, 0.75 * u, '#ffe0d2', '#ffc0ae') +
				birds(
					[
						[w * 0.56, sea - 48 * u],
						[w * 0.61, sea - 54 * u],
						[w * 0.625, sea - 42 * u],
						[w * 0.24, sea - 52 * u]
					],
					'#a4475a',
					0.9 * u
				) +
				// Land across the water.
				fill(
					`M-4 ${n(sea + 1)}C${n(w * 0.04)} ${n(sea - 13 * u)} ${n(w * 0.1)} ${n(sea - 17 * u)} ${n(w * 0.15)} ${n(sea - 9 * u)}C${n(w * 0.19)} ${n(sea - 5 * u)} ${n(w * 0.22)} ${n(sea - 2 * u)} ${n(w * 0.26)} ${n(sea + 1)}z`,
					'#d9808f'
				) +
				fill(box(-4, sea, w + 8, h - sea), '#2c98a8') +
				fill(box(-4, sea, w + 8, 7 * u), '#43aebb') +
				line(
					range(
						7,
						(i) =>
							`M${n(sx - (28 - i * 2.4 - (i % 2) * 5) * u)} ${n(sea + (4 + i * 5) * u)}h${n((56 - i * 4.8 - (i % 2) * 6) * u)}`
					).join(''),
					'#ffe27a',
					2.2 * u
				) +
				line(
					range(
						16,
						(i) =>
							`M${n(((i * 23) % 60) * w * 0.01)} ${n(sea + (5 + ((i * 11) % 36)) * u)}h${n((7 + ((i * 7) % 13)) * u)}`
					).join(''),
					'#8fd6dc',
					1 * u
				) +
				group(w * 0.115, sea + 8 * u, 0.62 * u, sail('#7a2c3e', '#ffffff', '#ffd2c0')) +
				group(w * 0.275, sea + 2 * u, 0.36 * u, sail('#2c4a5a', '#ffffff', '#ffffff')),
			land:
				// Foam, wet sand and the beach.
				land(f, (x) => shore(x) - 2 * u, '#ffffff') +
				land(f, (x) => shore(x) + 0.6 * u, '#d99a78') +
				land(f, (x) => shore(x) + 5 * u + Math.sin(x / (17 * u)) * u, '#f6cf9f') +
				fill(
					range(40, (i) => {
						const [x, y] = [((i * 37) % 100) * w * 0.01, sea + (16 + ((i * 13) % 50)) * u];
						return y > shore(x) + 8 * u ? circle(x, y, 0.9 * u) : '';
					}).join(''),
					'#e2ac79'
				) +
				range(5, (i) =>
					group(w * (0.64 + i * 0.053), sea + (15 + i * 0.4) * u, 0.62 * u, hut(...huts[i]))
				).join('') +
				// The headland of the lighthouse.
				fill(
					`M${n(w * 0.7)} ${n(sea + 78 * u)}C${n(w * 0.8)} ${n(sea + 52 * u)} ${n(w * 0.83)} ${n(sea - 8 * u)} ${n(w * 0.92)} ${n(sea - 8 * u)}L${n(w + 6)} ${n(sea - 8 * u)}V${n(sea + 90 * u)}H${n(w * 0.7)}z`,
					'#eeb184'
				) +
				fill(
					`M${n(w * 0.8)} ${n(sea + 78 * u)}C${n(w * 0.87)} ${n(sea + 50 * u)} ${n(w * 0.9)} ${n(sea + 12 * u)} ${n(w + 6)} ${n(sea + 6 * u)}V${n(sea + 90 * u)}H${n(w * 0.8)}z`,
					'#e29f72'
				) +
				land(
					f,
					(x) =>
						sea + 58 * u + a(x) * 0.8 - (x > w * 0.75 ? ((x - w * 0.75) / (w * 0.25)) * 26 * u : 0),
					'#e59a72'
				) +
				land(f, (x) => sea + 92 * u + b(x), '#cf7a62') +
				land(f, (x) => sea + 122 * u + a(x + 90), '#b55c55') +
				// Marram grass on the dunes.
				grass(grow(f, 150, 33, { y0: sea + 48 * u, y1: h * 0.95, size: 11, gap: 5 }), '#7d9a5a') +
				grass(grow(f, 90, 71, { y0: sea + 52 * u, y1: h * 0.95, size: 13, gap: 5 }), '#2c7a72') +
				trees(
					grow(f, 13, 21, { y0: sea + 66 * u, y1: h * 0.92, size: 24, gap: 9 }),
					'#2c7a72',
					'#45998c',
					'#5b2338'
				),
			mark:
				grass(
					range(9, (i) => [
						w * (0.875 + i * 0.015),
						sea - (2 + Math.min(5, i)) * u,
						(6 + ((i * 5) % 4)) * u
					]),
					'#7d9a5a'
				) +
				group(w * 0.925, sea - 6 * u, 0.78 * u, light) +
				group(w * 0.975, sea - 6 * u, 0.6 * u, L.house('#fff6ea', '#e6c9b8', '#a4323a', '#5b2338')),
			road: { top: '#fff6df', low: '#cf9f80', edge: '#9c4a4c', dash: '#ecd0a9' },
			flag: ['#e8483f', '#4a1024'],
			fore:
				land(f, (x) => h - 9 * u + wave(5, [3 * u, 48 * u], [2 * u, 19 * u])(x), '#6e2440') +
				grass(
					range(Math.ceil(w / (6 * u)), (i) => [i * 6 * u, h - 1 * u, (12 + ((i * 7) % 11)) * u]),
					'#561a34'
				) +
				fill(
					range(10, (i) =>
						circle(((i * 41 + 8) % 100) * w * 0.01, h - (13 + ((i * 5) % 7)) * u, 1.8 * u)
					).join(''),
					'#ff8fa0'
				)
		};
	};

	/* ---- marathon: into the city as the lights go on ---- */
	const city = (f) => {
		const { w, h, u, end } = f;
		const y0 = end[1] + 2 * u;
		const roll = dice(27);
		/** A row of city blocks. */
		const block = (seed, low, high, wide, y, wall, side, glass, share) => {
			const r = dice(seed);
			let art = '';
			for (let x = -12 * u; x < w + 10 * u;) {
				const [bw, bh] = [wide * (0.7 + r() * 0.7) * u, (low + r() * (high - low)) * u];
				const roof = r();
				art +=
					fill(box(x, y - bh, bw, bh + 20 * u), wall) +
					fill(box(x + bw * 0.68, y - bh, bw * 0.32, bh + 20 * u), side);
				if (roof > 0.7)
					art += fill(
						`M${n(x)} ${n(y - bh)}L${n(x + bw * 0.5)} ${n(y - bh - 11 * u)}L${n(x + bw)} ${n(y - bh)}z`,
						side
					);
				else if (roof > 0.45)
					art +=
						fill(box(x + bw * 0.22, y - bh - 5 * u, bw * 0.4, 5 * u), side) +
						line(`M${n(x + bw * 0.4)} ${n(y - bh - 5 * u)}v${n(-9 * u)}`, side, 1 * u);
				if (glass)
					art += fill(
						range(Math.floor(bh / (8 * u)), (k) =>
							range(Math.floor(bw / (6.5 * u)), (j) =>
								r() < share
									? box(x + (2.4 + j * 6.5) * u, y - bh + (4 + k * 8) * u, 2.8 * u, 4 * u)
									: ''
							).join('')
						).join(''),
						glass
					);
				x += bw + (r() > 0.7 ? 4 : 0.6) * u;
			}
			return art;
		};
		const [a, b] = [
			wave(8, [4 * u, 62 * u], [2 * u, 25 * u]),
			wave(15, [4 * u, 70 * u], [2 * u, 22 * u])
		];
		const tones = ['#ffd34d', '#ffffff', '#e4342b', '#6a56c8', '#2c98a0', '#ff8a5c', '#3a1230'];
		/** People along the road, from one share of it to another. */
		const crowd = (from, to, side, size) =>
			f.road
				.slice(Math.floor(f.road.length * from), Math.floor(f.road.length * to))
				.filter((_, i) => i % 5 === 0)
				.map((p) => {
					const [x, y, s] = [
						p.x + (roll() - 0.5) * 3 * u,
						p.y + side * (p.w + (side < 0 ? 2 : 7.5) * u) + (roll() - 0.5) * 2 * u,
						size * u
					];
					return (
						fill(
							`M${n(x - 2 * s)} ${n(y)}V${n(y - 6 * s)}Q${n(x)} ${n(y - 9 * s)} ${n(x + 2 * s)} ${n(y - 6 * s)}V${n(y)}z`,
							tones[Math.floor(roll() * tones.length)]
						) + dot([x, y - 9.4 * s], 1.6 * s, roll() > 0.35 ? '#f7d3b4' : '#a8704f')
					);
				})
				.join('');
		return {
			sky: ['#ff9f7a', '#ffb68a', '#ffe0ac'],
			back:
				L.sun(w * 0.42, y0 - 40 * u, 29 * u, '#fff2c8', '#ffe9a6') +
				cloud(w * 0.04, y0 - 92 * u, 0.85 * u, '#ffd9b8', '#ffb890') +
				cloud(w * 0.7, y0 - 100 * u, 0.8 * u, '#ffd9b8', '#ffb890') +
				block(5, 30, 74, 21, y0 + 2 * u, '#f59a80', '#ee8678', '', 0) +
				// The tower with its ball.
				line(`M${n(w * 0.22)} ${n(y0)}L${n(w * 0.22)} ${n(y0 - 112 * u)}`, '#d9697c', 2.2 * u) +
				fill(
					`M${n(w * 0.22 - 4 * u)} ${n(y0)}L${n(w * 0.22 - 1.5 * u)} ${n(y0 - 78 * u)}H${n(w * 0.22 + 1.5 * u)}L${n(w * 0.22 + 4 * u)} ${n(y0)}z`,
					'#d9697c'
				) +
				dot([w * 0.22, y0 - 80 * u], 7 * u, '#d9697c') +
				dot([w * 0.22 - 2 * u, y0 - 82 * u], 2.4 * u, '#ffc6a4') +
				line(
					`M${n(w * 0.22 - 6.8 * u)} ${n(y0 - 79 * u)}H${n(w * 0.22 + 6.8 * u)}`,
					'#a84b7c',
					1.2 * u
				) +
				block(13, 20, 50, 25, y0 + 2 * u, '#d9697c', '#c4587a', '#ffd9a0', 0.4) +
				block(21, 10, 30, 28, y0 + 4 * u, '#a84b7c', '#8f3d70', '#ffe08a', 0.62) +
				trees(
					range(30, (i) => [(i * w) / 29, y0 + 7 * u, (9 + ((i * 7) % 6)) * u]),
					'#6b2d62',
					'#85396f',
					'#4a1f4c'
				),
			land:
				land(f, (x) => y0 + 5 * u + a(x) * 0.5, '#7d3a70') +
				land(f, (x) => y0 + 44 * u + b(x), '#6b2f66') +
				land(f, (x) => y0 + 84 * u + a(x + 70), '#572758') +
				L.tufts(
					() => y0 + 20 * u,
					0,
					w,
					h - y0 - 32 * u,
					60,
					8,
					'#8f4a7f',
					0.8 * u,
					(x, y) => f.free(x, y, 6 * u)
				) +
				trees(
					grow(f, 34, 21, { y0: y0 + 26 * u, y1: h * 0.93, size: 27, gap: 8 }),
					'#c4587a',
					'#e07a92',
					'#3a1a42'
				),
			mark:
				[
					[0.28, 38],
					[0.62, 40],
					[0.44, 80],
					[0.12, 74],
					[0.84, 82],
					[0.68, 104],
					[0.3, 108]
				]
					.filter(([x, d]) => f.free(w * x, y0 + d * u, 5 * u))
					.map(
						([x, d]) =>
							`<circle cx="${n(w * x)}" cy="${n(y0 + d * u - 39 * (0.52 + d * 0.0025) * u)}" r="${n(9 * u)}" fill="#ffe9a6" opacity=".14"/><circle cx="${n(w * x)}" cy="${n(y0 + d * u - 39 * (0.52 + d * 0.0025) * u)}" r="${n(5.5 * u)}" fill="#ffe9a6" opacity=".22"/>` +
							group(w * x, y0 + d * u, (0.52 + d * 0.0025) * u, lamp('#3a1a42', '#ffe9a6'))
					)
					.join('') + crowd(0.84, 0.975, -1, 0.78),
			road: { top: '#fff1d2', low: '#c98d86', edge: '#8a3f74', dash: '#e7c3a4' },
			after: crowd(0.86, 0.975, 1, 0.84),
			gate: group(end[0], end[1] + 2 * u, 0.46 * u, L.arch('#e4342b', '#b0221a')),
			flag: ['#e4342b', '#2e1440'],
			fore:
				land(f, (x) => h - 9 * u + wave(5, [3 * u, 48 * u], [2 * u, 19 * u])(x), '#401f4f') +
				range(Math.ceil(w / (17 * u)) + 1, (i) =>
					fill(
						circle(i * 17 * u, h - (1 - ((i * 5) % 4)) * u, (8 + ((i * 7) % 4)) * u),
						i % 2 ? '#4d2659' : '#371a47'
					)
				).join('') +
				fill(
					range(26, (i) =>
						circle(((i * 37) % 100) * w * 0.01, h - (3 + ((i * 11) % 9)) * u, 1.2 * u)
					).join(''),
					'#e07a92'
				)
		};
	};

	return { ventoux, alpe, galibier, huy, flat, five, ten, halfway, city, grow, land, wave };
})();
