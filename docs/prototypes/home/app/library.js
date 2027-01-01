// SPDX-License-Identifier: Apache-2.0
// The Library: how hard is a landscape, how long is how far you are along its road. The same four
// places as on Home, in full above and small on the buttons. The road keeps the shape that the app
// gives it, so the slider still runs along it.
globalThis.LIBRARY = (() => {
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, poplars, group, grass, circle, poly, clamp } = P;

	/** The road itself: a light top, a shaded lower edge and a bright line along the far side. */
	const track = ({ y, w, s }, c) => {
		/** A stripe along the road, from `a` to `b` below its far edge. */
		const strip = (a, b) =>
			`${L.along((x) => y(x) + a * s, -10, w + 10, 3)}${range(Math.ceil((w + 20) / 3) + 1, (i) => {
				const x = w + 10 - i * 3;
				return `L${n(x)} ${n(y(x) + b * s)}`;
			}).join('')}z`;
		return (
			fill(strip(3, 9), c.low) +
			fill(strip(-5.5, 5), c.top) +
			line(
				L.along((x) => y(x) - 5.5 * s, -10, w + 10, 3),
				c.line,
				1.5 * s
			) +
			(c.dash
				? line(
						L.along((x) => y(x) - 0.4 * s, -10, w + 10, 3),
						c.dash,
						1.1 * s,
						`stroke-dasharray="${n(8 * s)} ${n(9 * s)}"`
					)
				: '')
		);
	};
	/** The dark ground that the bars and the buttons stand on, with grass along its edge. */
	const floor = ({ w, h, foot, s, small }, color, seed = 3) => {
		const roll = dice(seed);
		return (
			fill(`M-10 ${n(foot)}H${w + 10}V${h + 10}H-10z`, color) +
			grass(
				range(Math.ceil(w / ((small ? 5 : 8) * s)), (i) => [
					i * (small ? 5 : 8) * s,
					foot + 1.5 * s,
					(small ? 5 : 7 + roll() * 8) * s
				]),
				color
			)
		);
	};
	/** The land under a line, over the whole width. */
	const sheet = (y, { w, h }, color) => fill(L.under(y, -10, w + 10, h + 10), color);

	/* ---- easy: the towpath beside the canal ---- */
	const easy = (f) => {
		const { w, s, y, small } = f;
		const g = y(w / 2);
		const [far, near] = [
			L.waves(4, [
				[4 * s, 60 * s],
				[2 * s, 23 * s]
			]),
			L.waves(9, [
				[3 * s, 74 * s],
				[1.5 * s, 31 * s]
			])
		];
		const rows = (
			small ? [0.56, 0.68, 0.8, 0.93] : [0.56, 0.62, 0.68, 0.745, 0.815, 0.895, 0.985]
		).map((u, i, all) => {
			const t = i / (all.length - 1);
			return [w * u, g - (27 - 13 * t) * s, (small ? 46 + t * 40 : 40 + t * 62) * s];
		});
		const water = [g - (small ? 21 : 26) * s, g - 5 * s];
		return (
			L.sky(w, g, '#68c3ee', '#bde7f8', '#ecf9fb') +
			L.sun(w * 0.83, small ? 13 : g - 124 * s, (small ? 24 : 25) * s, '#fffbe2', '#fff3bd') +
			cloud(
				w * (small ? 0.3 : 0.5),
				small ? 17 : g - 116 * s,
				(small ? 1.1 : 0.95) * s,
				'#fff',
				'#d3edf8'
			) +
			(small
				? ''
				: (f.h > 600
						? group(w * 0.6, g - 225 * s, 1.15 * s, P.hotAir()) +
							cloud(w * 0.12, g - 178 * s, 1.1 * s, '#fff', '#d3edf8')
						: '') +
					cloud(w * 0.01, g - 74 * s, 0.75 * s, '#fff', '#d3edf8') +
					birds(
						[
							[w * 0.43, g - 92 * s],
							[w * 0.465, g - 98 * s],
							[w * 0.475, g - 87 * s]
						],
						'#3d7f96',
						s
					)) +
			sheet((x) => g - 58 * s + far(x), f, '#bfe6c6') +
			sheet((x) => g - 46 * s + near(x), f, '#97d389') +
			// Fields: one of them in flower.
			fill(
				range(small ? 3 : 7, (i) => {
					const x = w * (small ? i * 0.4 - 0.1 : i * 0.17 - 0.06);
					return poly([
						[x, g - 40 * s],
						[x + 30 * s, g - 41 * s],
						[x + 44 * s, g - 30 * s],
						[x + 2 * s, g - 30 * s]
					]);
				}).join(''),
				'#7fc672'
			) +
			fill(
				poly([
					[w * 0.3, g - 39 * s],
					[w * 0.41, g - 40 * s],
					[w * 0.47, g - 30 * s],
					[w * 0.31, g - 30 * s]
				]),
				'#f6d663'
			) +
			group(
				w * (small ? 0.17 : 0.085),
				g - 31 * s,
				(small ? 1.05 : 0.62) * s,
				P.mill('#c98a55', '#7a4a32', '#fffaf0', 24)
			) +
			(small
				? ''
				: group(w * 0.485, g - 29 * s, 0.6 * s, P.village('#fdf2df', '#8a6d5c', '#d9694b'))) +
			fill(`M-10 ${n(g - 32 * s)}H${w + 10}V${n(g)}H-10z`, '#5fb063') +
			poplars(rows, '#2f8a5b', '#54ad74', '#6b5a48', 0.05) +
			// The canal, with the trees in it.
			fill(`M-10 ${n(water[0])}H${w + 10}V${n(g)}H-10z`, '#86d2f0') +
			fill(
				rows
					.map(([x, , high]) => {
						const r = high * 0.13;
						return `M${n(x - r)} ${n(water[0])}C${n(x - r)} ${n(water[0] + 10 * s)} ${n(x)} ${n(water[1] - 4 * s)} ${n(x)} ${n(water[1])}C${n(x)} ${n(water[1] - 4 * s)} ${n(x + r)} ${n(water[0] + 10 * s)} ${n(x + r)} ${n(water[0])}z`;
					})
					.join(''),
				'#5fb9c8',
				'opacity=".6"'
			) +
			line(
				range(
					small ? 5 : 22,
					(i) =>
						`M${n(((i * 67) % 100) * w * 0.01)} ${n(water[0] + (4 + ((i * 5) % 15)) * s)}h${n((6 + ((i * 7) % 9)) * s)}`
				).join(''),
				'#e2f7fd',
				1.1 * s
			) +
			(small
				? ''
				: group(w * 0.73, g - 9 * s, 0.62 * s, P.barge()) +
					group(w * 0.485, g - 10 * s, 0.5 * s, P.duck()) +
					group(w * 0.445, g - 13 * s, 0.4 * s, P.duck('#8a6a4c', '#c6a27c'))) +
			track(f, { top: '#ecdcbc', low: '#c9b48d', line: '#fffaf0' }) +
			fill(`M-10 ${n(g + 8 * s)}H${w + 10}V${n(f.foot + 4)}H-10z`, '#3f9a5c') +
			(small
				? ''
				: grass(
						range(Math.ceil(w / (9 * s)), (i) => [i * 9 * s, g + 13 * s, (5 + ((i * 7) % 5)) * s]),
						'#58b468'
					) +
					line(
						range(
							26,
							(i) =>
								`M${n(((i * 41) % 100) * w * 0.01)} ${n(g + (13 + ((i * 7) % 15)) * s)}q${n(3 * s)} ${n(-1.5 * s)} ${n(6 * s)} 0`
						).join(''),
						'#2f8350',
						s
					) +
					fill(
						range(20, (i) =>
							circle(((i * 53 + 7) % 100) * w * 0.01, g + (14 + ((i * 11) % 14)) * s, 1.2 * s)
						).join(''),
						'#fff6cf'
					) +
					group(w * 0.905, g + 27 * s, 0.72 * s, P.cow()) +
					group(w * 0.71, g + 24 * s, 0.56 * s, P.cow('#8a5a3c'))) +
			floor(f, f.floor, 5)
		);
	};

	/** A roe deer that has heard you; its feet stand on [0, 0]. */
	const deer = (fur = '#a8693f', dark = '#7c4527', light = '#f3dcc0') =>
		line('M-9.500 -15L-10.500 -7.500L-9.500 0M8.500 -15L9.500 -7L8.500 0', dark, 1.9) +
		line('M-7 -15L-6 -8L-6.800 0M6 -15L5.200 -7.500L6 0', fur, 2.1) +
		fill(
			'M-13.500 -20C-13 -24.500 -7 -26 0 -25C4 -24.500 7 -26 9 -30L12.500 -38L16.500 -36.500C16 -31 15 -25 12 -20C10 -15.500 6 -14.500 0 -15C-6 -14 -13 -14 -13.500 -20z',
			fur
		) +
		fill(
			'M-13.500 -19C-10 -15.500 -2 -17 4 -16.500C8 -16.500 11 -18 12 -20C10 -15.500 6 -14.500 0 -15C-6 -14 -13 -14 -13.500 -19z',
			light
		) +
		fill(
			'M-14.500 -23.500C-12 -24.500 -11 -21 -12.500 -17.500C-15 -18.500 -15.500 -21.500 -14.500 -23.500z',
			light
		) +
		fill(
			'M11 -38C12 -42 16 -43 18.500 -41.500L24.500 -37.500C25 -36 23.500 -35 22 -35.200C18 -35 13.500 -34 11 -38z',
			fur
		) +
		fill('M22.500 -38.800L24.700 -37.300C24.900 -36.300 24 -35.700 22.800 -35.800z', '#3a2016') +
		fill(
			'M12.500 -41C9 -43 7 -46.500 7.500 -48.500C11 -47.500 13.500 -45 14.500 -42zM15.500 -42C15 -45.500 16.500 -48.500 18.500 -49.500C19.500 -46.500 19 -43.500 17.500 -41.500z',
			dark
		) +
		line(
			'M14 -42.500L13.500 -51M13.600 -47.500L10.800 -50.500M16.300 -42.500L17.500 -51M17 -47.500L20 -50',
			'#5a3520',
			1.1
		) +
		F.dot([18.5, -39], 0.8, '#2a1710');

	/* ---- medium: up and down through the wood ---- */
	const medium = (f) => {
		const { w, s, y, foot, small } = f;
		const roll = dice(23);
		const [a, b] = [
			L.waves(6, [
				[7 * s, 58 * s],
				[3 * s, 24 * s]
			]),
			L.waves(13, [
				[6 * s, 47 * s],
				[3 * s, 19 * s]
			])
		];
		const [top1, top2] = [
			(x) => foot - 98 * s - (x / w) * 26 * s + a(x),
			(x) => foot - 78 * s - (x / w) * 18 * s + b(x)
		];
		/** A row of pines on a line: `gap` between them, `low` to `high` tall, up to `deep` below it. */
		const wood = (line0, gap, low, high, deep, dark, light, free = () => true) => {
			const list = [];
			for (let x = -8 * s; x < w + 10 * s; x += gap * s * (0.75 + roll() * 0.5)) {
				const grow = 0.72 + 0.5 * (x / w);
				if (free(x))
					list.push([x, line0(x) + roll() * deep * s, (low + roll() * (high - low)) * grow * s]);
			}
			return pines(
				list.sort((p, q) => p[1] - q[1]),
				dark,
				light
			);
		};
		/** Mist over the land under a line. */
		const mist = (yy, share) =>
			fill(
				L.under((x) => yy(x), -10, w + 10, foot, 8),
				'#fbfde9',
				`opacity="${share}"`
			);
		const hut = w * (small ? 0.3 : 0.585);
		return (
			L.sky(w, foot - 50 * s, '#c5e384', '#e6f3b8', '#f8fbe2') +
			L.sun(w * (small ? 0.3 : 0.5), small ? 14 : foot - 170 * s, 19 * s, '#fdfee9', '#fafcd8') +
			(small
				? ''
				: birds(
						[
							[w * 0.56, foot - 190 * s],
							[w * 0.6, foot - 196 * s],
							[w * 0.61, foot - 184 * s]
						],
						'#6d9a55',
						0.9 * s
					)) +
			sheet((x) => top1(x) - 22 * s + b(x + 90) * 0.8, f, '#cbe59c') +
			sheet(top1, f, '#b2d88a') +
			wood(top1, small ? 13 : 11, 30, 48, 8, '#a5d084', '#b7dc93') +
			mist((x) => top1(x) + 14 * s, 0.35) +
			sheet(top2, f, '#86bf70') +
			wood(top2, small ? 15 : 13, 40, 62, 10, '#6fae62', '#86c070') +
			mist((x) => top2(x) + 22 * s, 0.22) +
			sheet((x) => y(x) - 17 * s + b(x) * 0.5, f, '#5f9f54') +
			wood(
				(x) => y(x) - 15 * s,
				small ? 17 : 17,
				46,
				72,
				8,
				'#3a7a48',
				'#549a56',
				(x) => Math.abs(x - hut) > 24 * s && (small || Math.abs(x - w * 0.86) > 13 * s)
			) +
			// A hut with smoke, and someone who listens.
			line(
				`M${n(hut + 7 * s)} ${n(y(hut) - 45 * s)}c${n(-6 * s)} ${n(-9 * s)} ${n(7 * s)} ${n(-14 * s)} ${n(1 * s)} ${n(-24 * s)}`,
				'#fbfde9',
				3.5 * s,
				'opacity=".75"'
			) +
			group(
				hut,
				y(hut) - 11 * s,
				(small ? 1 : 0.82) * s,
				P.hut('#a8623d', '#5b3226', '#d9b98a', '#ffe9a6')
			) +
			sheet((x) => y(x) - 11 * s, f, '#6db055') +
			(small
				? ''
				: group(
						w * 0.86,
						y(w * 0.86) - 9 * s,
						0.8 * s,
						`<g transform="scale(-1 1)">${deer()}</g>`
					)) +
			track(f, { top: '#f3e6bd', low: '#c4ab73', line: '#fffbe6' }) +
			sheet((x) => y(x) + 8.5 * s, f, '#2f6f3f') +
			fill(
				L.under((x) => y(x) + 24 * s + b(x + 40) * 0.7, -10, w + 10, foot + 4),
				'#265c36'
			) +
			(small
				? ''
				: grass(
						range(Math.ceil(w / (10 * s)), (i) => [
							i * 10 * s,
							y(i * 10 * s) + 13 * s,
							(5 + ((i * 7) % 6)) * s
						]),
						'#4a8f4a'
					) +
					P.poppies(
						range(11, (i) => [
							((i * 37 + 9) % 100) * w * 0.01,
							y(((i * 37 + 9) % 100) * w * 0.01) + 20 * s,
							(9 + (i % 3) * 3) * s
						])
					) +
					pines(
						[0.03, 0.2, 0.485, 0.53, 0.68, 0.955].map((u, i) => [
							w * u,
							Math.max(y(w * u) + (31 + (i % 3) * 5) * s, foot + 2),
							(28 + ((i * 11) % 13)) * s
						]),
						'#17402a',
						'#24583a'
					)) +
			floor(f, f.floor, 8)
		);
	};

	/* ---- hard: one long climb in evening light ---- */
	const hard = (f) => {
		const { w, s, y, foot, small } = f;
		const roll = dice(31);
		const tones = ['#ffab5c', '#f9964b', '#e0663f', '#c44f38'];
		const back = ['#ffc987', '#fdb972', '#f59f63', '#ec8c57'];
		const snow = ['#fff6e2', '#ffd9ae'];
		const base = foot - 14 * s;
		const mid = L.waves(7, [
			[6 * s, 52 * s],
			[3 * s, 21 * s]
		]);
		/** The rock below the road. */
		const lower = (x) => y(x) + (26 + (1 - x / w) * -10) * s + mid(x) * 0.6;
		const top = w * 0.888;
		// On a tall screen the mountains are higher too.
		const up = f.h > 600 ? 1.5 : 1;
		const wood = range(small ? 10 : 46, () => {
			const x = roll() * w;
			return [x, y(x) + (20 + roll() * 34) * s, (13 + roll() * 11) * s];
		})
			.filter(([, py]) => py < foot + 4)
			.sort((p, q) => p[1] - q[1]);
		return (
			L.sky(w, foot - 40 * s, '#ffc152', '#ffd88c', '#ffefc9') +
			L.sun(w * 0.74, small ? 25 : foot - 140 * s, 48 * s, '#fff4d2', '#fff0c0') +
			(small
				? ''
				: cloud(
						w * (up > 1 ? 0.62 : 0.5),
						foot - 178 * up * s,
						0.75 * up * s,
						'#fff3d4',
						'#ffe2ab'
					) +
					cloud(w * 0.82, foot - 112 * s, 0.8 * s, '#fff3d4', '#ffe2ab') +
					birds(
						[
							[w * 0.36, foot - 122 * s],
							[w * 0.4, foot - 128 * s]
						],
						'#b5674a',
						s
					)) +
			L.peak({
				x: w * 0.03,
				y: foot - 100 * up * s,
				base,
				left: w * 0.24,
				right: w * 0.27,
				seed: 5,
				tones: back,
				snow,
				cap: 0.3
			}) +
			L.peak({
				x: w * 0.27,
				y: foot - 112 * up * s,
				base,
				left: w * 0.25,
				right: w * 0.26,
				seed: 12,
				tones: back,
				snow,
				cap: 0.3
			}) +
			L.peak({
				x: w * (small ? 0.36 : 0.475),
				y: foot - (small ? 124 : 134 * up) * s,
				base,
				left: w * 0.34,
				right: w * 0.34,
				seed: 21,
				tones,
				snow,
				cap: 0.34
			}) +
			sheet((x) => Math.max(y(x) - 14 * s, foot - 46 * s + mid(x)), f, '#e9833f') +
			(small
				? ''
				: tuftsOn(
						(x) => Math.max(y(x) - 14 * s, foot - 46 * s + mid(x)),
						w,
						14 * s,
						40,
						'#d06d35',
						s
					)) +
			pines(
				range(small ? 5 : 17, (i) => {
					const x = w * (0.02 + i * (small ? 0.12 : 0.036));
					return [x, y(x) - (4 + ((i * 5) % 6)) * s, (18 + ((i * 7) % 13)) * s];
				}).filter(([x]) => x < w * 0.62),
				'#a8453d',
				'#c65c44'
			) +
			(small
				? ''
				: group(
						w * 0.665,
						y(w * 0.665) - 5 * s,
						0.66 * s,
						P.hut('#a8553d', '#5b2136', '#d98a5c', '#ffe9a6')
					)) +
			// Who waits at the top.
			L.people(
				top - (small ? 14 : 30) * s,
				top - 4 * s,
				7,
				['#7d2f3c', '#1d8388', '#e2694a', '#5b2140', '#6a56c8'],
				(small ? 1 : 1.25) * s,
				(x) => y(x) - 4 * s
			) +
			(small
				? ''
				: L.people(
						top + 8 * s,
						w + 6,
						4,
						['#7d2f3c', '#1d8388', '#fbd08a', '#5b2140'],
						1.25 * s,
						(x) => y(x) - 4 * s
					)) +
			group(top, y(top) - 4 * s, (small ? 1.05 : 1.15) * s, L.flag('#e5301f', '#4a1a2a', 48)) +
			track(f, { top: '#b98084', low: '#7f4556', line: '#fff0d0', dash: small ? '' : '#ffe6b8' }) +
			sheet((x) => y(x) + 8.5 * s, f, '#a8443c') +
			(small ? '' : tuftsOn((x) => y(x) + 10 * s, w, 20 * s, 34, '#c25a48', s)) +
			sheet(lower, f, '#7f3341') +
			pines(wood, '#5b2138', '#7a3044') +
			(small
				? ''
				: fill(
						range(Math.ceil(w / (15 * s)), (i) => {
							const x = i * 15 * s;
							return `M${n(x)} ${n(y(x) + 9 * s)}v${n(-7 * s)}h${n(2.5 * s)}v${n(7 * s)}z`;
						}).join(''),
						'#fff0d0'
					) +
					line(
						L.along((x) => y(x) + 4.5 * s, -10, w + 10, 3),
						'#fff0d0',
						1.3 * s
					)) +
			floor(f, f.floor, 4)
		);
	};
	/** Short marks over a slope. */
	const tuftsOn = (y, w, deep, count, color, s) => L.tufts(y, 0, w, deep, count, 17, color, s);

	/** Coloured smoke from a torch in the crowd. */
	const smoke = (x, y, s, color, light) => {
		const puff = [
			[0, 0, 4],
			[-5, -7, 6],
			[2, -13, 7],
			[-8, -19, 8.5],
			[1, -26, 8],
			[-12, -31, 9],
			[-3, -38, 8.5],
			[-16, -43, 8]
		];
		return (
			fill(
				puff.map(([a, b, r]) => circle(x + a * s, y + b * s, r * s)).join(''),
				color,
				'opacity=".8"'
			) +
			fill(
				puff
					.map(([a, b, r]) => circle(x + (a - r * 0.3) * s, y + (b - r * 0.3) * s, r * 0.55 * s))
					.join(''),
				light,
				'opacity=".55"'
			)
		);
	};

	/* ---- all out: the last wall, between the fans ---- */
	const allOut = (f) => {
		const { w, h, s, y, foot, small } = f;
		const roll = dice(41);
		const tones = ['#f2573c', '#e24a33', '#b8321f', '#94241a'];
		const back = ['#ff8a68', '#fb7a58', '#ee6245', '#dd5239'];
		const snow = ['#ffffff', '#ffd6cb'];
		const base = foot - 8 * s;
		const mid = L.waves(17, [
			[5 * s, 44 * s],
			[2.5 * s, 17 * s]
		]);
		const top = w * 0.895;
		const shirts = ['#ffd34d', '#ffffff', '#1d8388', '#6a56c8', '#ff8a5c', '#3f8fd6', '#5a0f12'];
		const wide = h > 600;
		const rows = wide ? 1.15 : 1;
		return (
			L.sky(w, foot - 30 * s, '#ff6f56', '#ff9a78', '#ffd0ac') +
			(small
				? ''
				: cloud(w * 0.33, foot - 182 * s, 0.7 * s, '#ffd9c4', '#ffb79c') +
					cloud(w * 0.03, foot - 116 * s, 0.7 * s, '#ffd9c4', '#ffb79c') +
					(wide ? cloud(w * 0.46, foot - 262 * s, 0.95 * s, '#ffd9c4', '#ffb79c') : '')) +
			L.peak({
				x: w * 0.1,
				y: foot - (small ? 96 : 100) * s,
				base,
				left: w * 0.28,
				right: w * 0.3,
				seed: 6,
				tones: back,
				snow,
				cap: 0.32
			}) +
			L.peak({
				x: w * 0.69,
				y: small ? 3 : foot - (wide ? 250 : 202) * s,
				base,
				left: w * 0.42,
				right: w * 0.44,
				seed: 8,
				tones,
				snow,
				cap: 0.3
			}) +
			L.peak({
				x: w * 0.4,
				y: foot - (small ? 104 : 126) * s,
				base,
				left: w * 0.27,
				right: w * 0.3,
				seed: 15,
				tones: ['#ff7550', '#f56444', '#cf4129', '#a92e1f'],
				snow,
				cap: 0.32
			}) +
			(small
				? ''
				: smoke(w * 0.62, y(w * 0.62) - 22 * s, 0.95 * s, '#ffd34d', '#fff1b8') +
					smoke(w * 0.79, y(w * 0.79) - 20 * s, 0.8 * s, '#ffffff', '#ffffff')) +
			sheet((x) => y(x) - 9 * s, f, '#c93a26') +
			// Fans on the far side of the road, with their flags.
			(small
				? L.people(w * 0.5, w * 0.78, 9, shirts, 1.5 * s, (x) => y(x) - 5 * s)
				: [0.565, 0.655, 0.735]
						.map((u, i) =>
							group(
								w * u,
								y(w * u) - 6 * s,
								0.78 * s,
								L.flag(['#1d8388', '#ffd34d', '#ffffff'][i], '#4d0d0c', 50 + i * 4)
							)
						)
						.join('') +
					L.people(w * 0.44, w * 0.82, 9, shirts, 1.75 * s * rows, (x) => y(x) - 10 * s) +
					L.people(w * 0.42, w * 0.83, 12, shirts, 1.75 * s * rows, (x) => y(x) - 4 * s)) +
			group(top, y(top) - 3 * s, (small ? 0.62 : 0.6) * s, L.arch('#ffd34d', '#dba420')) +
			track(f, { top: '#8c4a48', low: '#4f1615', line: '#ffe27a', dash: small ? '' : '#ffe9d0' }) +
			sheet((x) => y(x) + 8.5 * s, f, '#8f2317') +
			(small
				? ''
				: fill(
						range(9, () => {
							const x = w * (0.5 + roll() * 0.5);
							const p = y(x) + (18 + roll() * 60) * s;
							return F.leaf([x, p], [x + 8 * s, p + 7 * s], [x + 10 * s, p + 20 * s], 1.6 * s);
						}).join(''),
						'#6d160f'
					) + tuftsOn((x) => y(x) + 11 * s, w, 34 * s, 40, '#b33a27', s)) +
			sheet((x) => y(x) + (34 + (x / w) * 46) * s + mid(x), f, '#6a170f') +
			pines(
				range(small ? 5 : 24, () => {
					const x = roll() * w;
					return [x, y(x) + (26 + roll() * 66) * s, (15 + roll() * 13) * s];
				})
					.filter(([, p]) => p < foot + 5)
					.sort((p, q) => p[1] - q[1]),
				'#420d0b',
				'#5e1510'
			) +
			// The rail that keeps them off the road.
			(small
				? ''
				: fill(
						range(Math.ceil((w * 0.44) / (13 * s)), (i) => {
							const x = w * 0.42 + i * 13 * s;
							return `M${n(x)} ${n(y(x) + 10 * s)}v${n(-9 * s)}h${n(2 * s)}v${n(9 * s)}z`;
						}).join(''),
						'#ffe9d0'
					) +
					line(
						L.along((x) => y(x) + 2.5 * s, w * 0.42, w * 0.86, 3),
						'#ffe9d0',
						1.4 * s
					)) +
			floor(f, f.floor, 6)
		);
	};

	const ART = { easy, medium, hard, 'all-out': allOut };
	const POSE = { easy: 'easy', medium: 'steady', hard: 'climb', 'all-out': 'sprint' };
	/** The color of the rider's shadow on each road. */
	const DARK = { easy: '#174a3a', medium: '#173a22', hard: '#3a1228', 'all-out': '#2c0606' };
	/** How far the rider's middle lies from the handle on the road, so that the wheels stand well. */
	const ASIDE = { easy: 0, medium: -7, hard: 7, 'all-out': 5 };
	/**
	 * The land of one effort. `f` holds: w and h in pixels, y(x) the height of the road at x, `foot`
	 * where the dark ground starts, `floor` the color of that ground, `s` the size of things (1 on a
	 * phone, 1.46 on a computer, 0.42 on a button) and `small` for a button.
	 */
	const scene = (kind, f) => ART[kind](f);
	/** The rider for one effort, in centimetres; place it with `stand`. */
	const rider = (kind, who = 'man') =>
		`<g color="${DARK[kind]}">${F.shadow(POSE[kind])}${F.rider(POSE[kind], who, { water: 0.6 })}</g>`;
	/** Where the rider stands when the handle is at x: its middle, and the transform of its drawing.
	 * The rider is drawn small, so it stays one part of the landscape instead of standing over it. */
	const stand = (kind, { w, y, s }, x) => {
		const at = clamp(x + ASIDE[kind] * s, 0, w);
		return { x: at, move: L.ride((p) => y(p) + 1.5 * s, at, w > 420 ? 0.55 : 0.35) };
	};
	return { scene, rider, stand };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now || !/^library/.test(A.page)) return;
	/** The road and the ground of an old drawing. */
	const read = (svg) => {
		const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
		const paths = A.all('path', svg);
		const road = paths.filter((p) => /-road/.test(p.getAttribute('stroke') ?? '')).pop();
		const ground = paths.find((p) => /^M-9 [\d.]+h/.test(p.getAttribute('d')));
		return {
			w,
			h,
			y: L.heightOf(A.points(road.getAttribute('d'))),
			foot: Number(ground.getAttribute('d').match(/^M-9 ([\d.]+)h/)[1]),
			floor: ground.getAttribute('fill')
		};
	};
	const kind = A.page.slice(8);
	const old = A.one('svg.scene');
	const big = { ...read(old), s: 1 };
	if (big.w > 420) big.s = 1.46;
	const handle = A.one('.ask > .rider');
	const x = Number(handle.style.transform.match(/translate\(([\d.]+)px/)[1]);
	/** On the water the same questions go to WATERLIB. */
	const art = A.water
		? Object.fromEntries(
				['scene', 'stand', 'rider', 'over'].map((name) => [
					name,
					(...rest) => WATERLIB[name](A.water, ...rest)
				])
			)
		: { ...LIBRARY, over: () => '' };
	const who = new URLSearchParams(location.search).get('who') ?? 'man';
	const { x: at, y: line = big.y(at), move } = art.stand(kind, big, x);
	A.replace(
		old,
		big.w,
		big.h,
		`${art.scene(kind, big)}<g transform="${move}">${art.rider(kind, who)}</g>${art.over(kind, big)}`
	);
	// The handle: small, under the wheels.
	A.css(
		`.ask > .rider{top:-13px!important;left:-27px!important;width:54px!important;height:26px!important;gap:12px!important;box-shadow:0 0 0 3px var(--scene-foot)!important}.ask > .rider > svg:nth-child(2){display:none}`
	);
	handle.style.transform = `translate(${at}px, ${line + (A.water ? 30 : 24) * big.s}px)`;
	const tiles = A.all('.feel button svg');
	for (const [i, id] of ['easy', 'medium', 'hard', 'all-out'].entries()) {
		const small = read(tiles[i]);
		A.replace(tiles[i], small.w, small.h, art.scene(id, { ...small, s: 0.42, small: true }), {
			slice: 'xMidYMax slice'
		});
	}
})();
