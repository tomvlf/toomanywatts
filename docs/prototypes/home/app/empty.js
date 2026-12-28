// SPDX-License-Identifier: Apache-2.0
// Pages that have nothing to show yet, and the page that does not exist. Each gets a picture that
// says what will come: you meet yourself, the first frame waits, a road lights up, the road ends.
// The words stand at the top left, as on every other page.
globalThis.EMPTY = (() => {
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, trees, group, grass, circle, box, poly, poppies } = P;
	/** How large things are drawn: 1 on a phone, 1.75 on a computer. */
	let [u, phone] = [1, true];
	/** The land under a line, over the whole width. */
	const land = (y, w, h, color) => fill(L.under(y, -10, w + 10, h + 10, 4 * u), color);
	/** The mirror image of a drawing around x. */
	const mirrored = (x, art) => `<g transform="translate(${n(2 * x)} 0) scale(-1 1)">${art}</g>`;
	/** A rider or runner of k pixels per centimetre with the feet on x, y. */
	const rider = (x, y, k, art, more = '') =>
		`<g transform="translate(${n(x)} ${n(y)}) scale(${n(k * 1000) / 1000}) ${more} translate(-49.5 -34)" color="#2a1020">${art}</g>`;
	/** Olive trees; each [x, y, height]. */
	const olive = (list) =>
		list
			.map(([x, y, s]) => group(x, y, s / 26, trees([[0, 0, 26]], '#8a7434', '#ad9445', '#7a3f2c')))
			.join('');

	/* ---- the Time machine: you, and you in a month ---- */
	const meet = (w, h) => {
		const aura = D.id('aura');
		const horizon = h - 214 * u;
		const way = h - 66 * u;
		const [hill, near] = [
			L.waves(5, [
				[7 * u, 64 * u],
				[3 * u, 25 * u]
			]),
			L.waves(16, [
				[4 * u, 70 * u],
				[2 * u, 28 * u]
			])
		];
		const [ground, groundDefs] = L.shadeDown(
			[
				[0, '#4c2238'],
				[0.3, '#7a3548'],
				[0.62, '#d9774f'],
				[1, '#f2a165']
			],
			{ flat: true }
		);
		const [middle, middleDefs] = L.shadeDown(
			[
				[0, '#5f2e46'],
				[0.34, '#a0524f'],
				[0.66, '#ea9058'],
				[1, '#f7b679']
			],
			{ flat: true }
		);
		/** A color between two colors: share 0 is a, 1 is b. */
		const mix = (a, b, share) =>
			`#${[1, 3, 5]
				.map((i) =>
					Math.round(
						parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share
					)
						.toString(16)
						.padStart(2, '0')
				)
				.join('')}`;
		F.WHO.later = Object.fromEntries(
			Object.entries(F.WHO.man).map(([key, v]) => [
				key,
				/^#[0-9a-f]{6}$/i.test(v) ? mix(v, '#fff8ea', 0.62) : v
			])
		);
		const k = 0.82 * u;
		const [me, then] = [phone ? 88 : w * 0.2, phone ? w - 86 : w * 0.8];
		const roll = dice(8);
		/** The first row of hills. */
		const m1 = (x) => horizon + 34 * u + hill(x);
		/** The second row of hills, close to the road. */
		const m2 = (x) => way - 34 * u + near(x);
		return (
			L.sky(w, horizon + 30 * u, '#ffc673', '#ffd694', '#ffeccb') +
			L.sun(w * 0.8, horizon - 62 * u, 30 * u, '#fff6dc', '#fff3cf') +
			cloud(
				w * (phone ? 0.12 : 0.46),
				horizon - (phone ? 128 : 140) * u,
				0.9 * u,
				'#fff0d2',
				'#ffdba6'
			) +
			cloud(w * 0.58, horizon - 172 * u, 0.7 * u, '#fff0d2', '#ffdba6') +
			birds(
				[
					[w * 0.72, horizon - 118 * u],
					[w * 0.755, horizon - 124 * u],
					[w * 0.76, horizon - 114 * u]
				],
				'#b0603f',
				0.9 * u
			) +
			group(w * 0.34, horizon - 150 * u, 0.8 * u, P.hotAir()) +
			[
				[0.2, 96, 0.3, 3],
				[0.98, 74, 0.26, 12],
				[0.55, 128, 0.36, 8]
			]
				.map(([x, up, s, seed]) =>
					mirrored(
						w * x,
						L.peak({
							x: w * x,
							y: horizon - up * u,
							base: horizon + 40 * u,
							left: Math.min(w * s, 190 * u),
							right: Math.min(w * s, 180 * u),
							seed,
							tones: ['#f8b981', '#efa572', '#dc8f74', '#cb7c6a'],
							snow: ['#fff8ea', '#f2cdb6'],
							cap: 0.34
						})
					)
				)
				.join('') +
			middleDefs +
			groundDefs +
			land((x) => horizon + 14 * u + hill(x + 70), w, h, '#f3ab75') +
			land(m1, w, h, `url(#${middle})`) +
			pines(
				range(26, () => {
					const x = roll() * w * 0.4;
					return [x, m1(x) + (4 + roll() * 46) * u, (17 + roll() * 15) * u];
				}).sort((a, b) => a[1] - b[1]),
				'#3a1a2d',
				'#5b2b43'
			) +
			olive(
				range(9, () => {
					const x = w * (0.58 + roll() * 0.42);
					return [x, m1(x) + (6 + roll() * 42) * u, (17 + roll() * 11) * u];
				}).sort((a, b) => a[1] - b[1])
			) +
			group(
				w * 0.7,
				m1(w * 0.7) + 14 * u,
				0.82 * u,
				P.mas('#fff0d6', '#f2c79a', '#c9503c', '#7a5a2c')
			) +
			group(w * 0.47, m1(w * 0.47) + 24 * u, 0.8 * u, P.bale('#ffd98c', '#f0ae55', '#c47a35')) +
			group(w * 0.53, m1(w * 0.53) + 30 * u, 0.88 * u, P.bale('#ffd98c', '#f0ae55', '#c47a35')) +
			land(m2, w, h, `url(#${ground})`) +
			// The road, with a small post for every day of the month.
			`<rect x="-4" y="${n(way - 15 * u)}" width="${w + 8}" height="${n(33 * u)}" fill="#8a3a3c"/>` +
			`<rect x="-4" y="${n(way - 13.4 * u)}" width="${w + 8}" height="${n(27 * u)}" fill="#ffeccf"/>` +
			`<rect x="-4" y="${n(way + 11 * u)}" width="${w + 8}" height="${n(2.6 * u)}" fill="#e2a97e"/>` +
			line(
				`M-4 ${n(way - 1 * u)}H${w + 4}`,
				'#e2a97e',
				1.4 * u,
				`stroke-linecap="butt" stroke-dasharray="${n(13 * u)} ${n(11 * u)}"`
			) +
			range(30, (i) => {
				const x = 10 * u + (i * (w - 20 * u)) / 29;
				return (
					fill(box(x - 1.5 * u, way - 25 * u, 3 * u, 11 * u), '#fff8ea') +
					fill(box(x - 1.5 * u, way - 25 * u, 3 * u, 3.4 * u), '#e23a2a') +
					fill(box(x + 0.5 * u, way - 21.6 * u, 1 * u, 7.6 * u), '#dcbf9c')
				);
			}).join('') +
			// You today, and you in a month, who waits.
			`<radialGradient id="${aura}"><stop offset="0" stop-color="#fffdf4" stop-opacity=".95"/><stop offset=".55" stop-color="#fff6dc" stop-opacity=".5"/><stop offset="1" stop-color="#fff6dc" stop-opacity="0"/></radialGradient>` +
			`<ellipse cx="${n(then)}" cy="${n(way - 62 * u)}" rx="${n(104 * u)}" ry="${n(96 * u)}" fill="url(#${aura})"/>` +
			`<g opacity=".9">${rider(then, way + 3 * u, k, F.shadow('wait') + F.rider('wait', 'later', { water: 1 }), 'scale(-1 1)')}</g>` +
			rider(me, way + 3 * u, k, F.shadow('steady') + F.rider('steady', 'man', { water: 0.6 })) +
			land((x) => way + 24 * u + near(x + 30), w, h, `url(#${ground})`) +
			grass(
				range(Math.ceil((w * 0.5) / (9 * u)), (i) => [
					i * 9 * u,
					h + 1 * u,
					(11 + ((i * 7) % 9)) * u
				]),
				'#33162a'
			) +
			grass(
				range(Math.ceil((w * 0.5) / (9 * u)), (i) => [
					w * 0.5 + i * 9 * u,
					h + 1 * u,
					(11 + ((i * 7) % 9)) * u
				]),
				'#c9693f'
			) +
			poppies(
				range(8, (i) => [
					w * 0.6 + (i * w * 0.38) / 7,
					h - ((i * 5) % 8) * u,
					(12 + ((i * 3) % 6)) * u
				])
			)
		);
	};

	/* ---- Activities: the first frame on the wall is still empty ---- */
	const plant = (s) =>
		`<ellipse cx="4" cy="0" rx="17" ry="3" fill="#6b4a2c" opacity=".3"/>` +
		[
			[-24, -52, -10, -34, 8],
			[22, -58, 14, -34, 8.5],
			[-6, -76, -8, -44, 8],
			[12, -80, 10, -46, 7.5],
			[-30, -34, -16, -26, 6.5],
			[30, -38, 18, -26, 6.5],
			[2, -62, 2, -38, 7]
		]
			.map(
				([x, y, a, b, wide], i) =>
					line(`M0 -16Q${a} ${b} ${n(x * 0.8)} ${n(y * 0.86)}`, '#2f6b4a', 1.6) +
					fill(
						F.leaf([x * 0.42, y * 0.58], [x * 0.6 + (i % 2 ? 3 : -3), y * 0.86], [x, y], wide),
						i % 2 ? '#3f9160' : '#2f7a50'
					) +
					line(
						`M${n(x * 0.45)} ${n(y * 0.6)}Q${n(x * 0.66)} ${n(y * 0.86)} ${n(x * 0.95)} ${n(y * 0.96)}`,
						i % 2 ? '#6cb77a' : '#57a56b',
						0.9
					)
			)
			.join('') +
		fill('M-13 -20H13L10 -1C10 0 9 .500 8 .500H-8C-9 .500 -10 0 -10 -1z', '#e07a4a') +
		fill('M3 -20H13L10 -1C10 0 9 .500 8 .500H1C3 -6 4 -13 3 -20z', '#bf5c33') +
		fill(box(-14.5, -23, 29, 5), '#ee9361') +
		fill(box(4, -23, 10.5, 5), '#cf6b3e') +
		(s ? '' : '');
	/** A picture with only its lines: the ride that will fill it is not there yet. */
	const frame = (x, y, w, h, s, nail, faint = 1) => {
		const inner = D.id('blank');
		const [a, b, c, d] = [x - w / 2, y - h / 2, w, h];
		const t = 7 * s;
		const dash = `stroke-dasharray="${n(5 * s)} ${n(5 * s)}"`;
		/** A height on the frame: 0 is its top, 1 its foot. */
		const py = (v) => b + d * v;
		/** A width on the frame: 0 is its left side, 1 its right side. */
		const px = (v) => a + c * v;
		return (
			`<g opacity="${faint}">` +
			line(`M${n(px(0.2))} ${n(b)}L${n(x)} ${n(nail)}L${n(px(0.8))} ${n(b)}`, '#9c8a6c', 1.3 * s) +
			F.dot([x, nail], 2.6 * s, '#6b5a44') +
			`<rect x="${n(a + 5 * s)}" y="${n(b + 7 * s)}" width="${n(c)}" height="${n(d)}" rx="${n(2 * s)}" fill="#5d7a62" opacity=".22"/>` +
			`<rect x="${n(a)}" y="${n(b)}" width="${n(c)}" height="${n(d)}" rx="${n(2 * s)}" fill="#a8703f"/>` +
			fill(
				poly([
					[a, b],
					[a + c, b],
					[a + c - t, b + t],
					[a + t, b + t]
				]),
				'#c98d55'
			) +
			fill(
				poly([
					[a, b],
					[a + t, b + t],
					[a + t, b + d - t],
					[a, b + d]
				]),
				'#b97d47'
			) +
			fill(
				poly([
					[a + c, b],
					[a + c, b + d],
					[a + c - t, b + d - t],
					[a + c - t, b + t]
				]),
				'#8a5830'
			) +
			`<rect x="${n(a + t)}" y="${n(b + t)}" width="${n(c - 2 * t)}" height="${n(d - 2 * t)}" fill="#fffdf7"/>` +
			`<clipPath id="${inner}"><rect x="${n(a + t * 1.9)}" y="${n(b + t * 1.9)}" width="${n(c - 3.8 * t)}" height="${n(d - 3.8 * t)}"/></clipPath>` +
			`<rect x="${n(a + t * 1.9)}" y="${n(b + t * 1.9)}" width="${n(c - 3.8 * t)}" height="${n(d - 3.8 * t)}" fill="#f1f6ec"/>` +
			`<g clip-path="url(#${inner})" fill="none" stroke="#8fae93" stroke-width="${n(1.7 * s)}" stroke-linecap="round" stroke-linejoin="round" ${dash}>` +
			`<circle cx="${n(px(0.74))}" cy="${n(py(0.32))}" r="${n(d * 0.1)}"/>` +
			`<path d="M${n(px(0))} ${n(py(0.66))}L${n(px(0.2))} ${n(py(0.36))}L${n(px(0.3))} ${n(py(0.5))}L${n(px(0.42))} ${n(py(0.26))}L${n(px(0.66))} ${n(py(0.62))}"/>` +
			`<path d="M${n(px(0))} ${n(py(0.7))}Q${n(px(0.28))} ${n(py(0.56))} ${n(px(0.55))} ${n(py(0.68))}T${n(px(1))} ${n(py(0.6))}"/>` +
			`<path d="M${n(px(0.26))} ${n(py(1))}C${n(px(0.46))} ${n(py(0.86))} ${n(px(0.78))} ${n(py(0.86))} ${n(px(0.63))} ${n(py(0.7))}M${n(px(0.5))} ${n(py(1))}C${n(px(0.66))} ${n(py(0.9))} ${n(px(0.92))} ${n(py(0.84))} ${n(px(0.7))} ${n(py(0.69))}"/>` +
			`</g>` +
			fill(
				poly([
					[a + t, b + t],
					[a + c * 0.44, b + t],
					[a + c * 0.2, b + d - t],
					[a + t, b + d - t]
				]),
				'#ffffff',
				'opacity=".35"'
			) +
			`</g>`
		);
	};
	/** Activities without a ride: a room with your bike and three empty frames on the wall. */
	const wall = (w, h) => {
		const floor = h - (phone ? 118 : 100) * u;
		const rail = floor - 74 * u;
		const [cx, cy] = [w * 0.5, phone ? 338 : h * 0.37];
		const gap = 30 * u;
		const boards = range(Math.ceil(w / gap) + 8, (i) => {
			const x = cx + (i - Math.ceil(w / gap / 2) - 3.5) * gap;
			/** Where the same board ends, close to you. */
			const near = (v) => cx + (v - cx) * 1.55;
			return [x, near(x), x + gap, near(x + gap), i];
		});
		const k = (phone ? 1.24 : 1.18) * u;
		const shelf = w * (phone ? 0.13 : 0.24);
		const [bike, base] = [w * (phone ? 0.6 : 0.5), floor + 34 * u];
		return (
			`<rect width="${w}" height="${h}" fill="#e7f0e2"/>` +
			line(
				range(Math.ceil(w / (44 * u)) + 1, (i) => `M${n((i + 0.5) * 44 * u)} 0V${n(rail)}`).join(
					''
				),
				'#dfeada',
				1.4 * u
			) +
			`<rect y="${n(rail)}" width="${w}" height="${n(floor - rail)}" fill="#d3e2ce"/>` +
			line(
				range(
					Math.ceil(w / (22 * u)) + 1,
					(i) => `M${n((i + 0.5) * 22 * u)} ${n(rail)}V${n(floor)}`
				).join(''),
				'#c4d6bf',
				1.2 * u
			) +
			`<rect y="${n(rail - 5 * u)}" width="${w}" height="${n(8 * u)}" fill="#f5faf1"/><rect y="${n(rail + 2 * u)}" width="${w}" height="${n(2 * u)}" fill="#b3c9b0"/>` +
			`<rect y="${n(floor)}" width="${w}" height="${n(h - floor)}" fill="#e6caa2"/>` +
			fill(
				boards
					.filter((b) => b[4] % 2)
					.map(([a, b, c, d]) =>
						poly([
							[a, floor],
							[c, floor],
							[d, h],
							[b, h]
						])
					)
					.join(''),
				'#debe92'
			) +
			line(
				boards.map(([a, b]) => `M${n(a)} ${n(floor)}L${n(b)} ${n(h)}`).join(''),
				'#cda877',
				1 * u
			) +
			`<rect y="${n(floor - 9 * u)}" width="${w}" height="${n(9 * u)}" fill="#f5faf1"/><rect y="${n(floor - 2.4 * u)}" width="${w}" height="${n(2.4 * u)}" fill="#b3c9b0"/>` +
			// Light from a window that you do not see.
			fill(
				poly([
					[w * 0.08, floor + 14 * u],
					[w * 0.42, floor + 14 * u],
					[w * 0.3, h],
					[-w * 0.1, h]
				]),
				'#fff6dc',
				'opacity=".4"'
			) +
			frame(w * (phone ? -0.02 : 0.24), cy + 16 * u, 96 * u, 76 * u, 0.8 * u, cy - 46 * u, 0.6) +
			frame(w * (phone ? 1.02 : 0.76), cy + 16 * u, 96 * u, 76 * u, 0.8 * u, cy - 46 * u, 0.6) +
			frame(cx, cy, 206 * u, 142 * u, 1.1 * u, cy - 92 * u) +
			group(w * (phone ? 0.93 : 0.8), floor + 12 * u, 1.24 * u, plant()) +
			// The bike is ready, and the cat already looks.
			`<ellipse cx="${n(bike + 8 * k)}" cy="${n(base)}" rx="${n(88 * k)}" ry="${n(5 * k)}" fill="#6b4a2c" opacity=".22"/>` +
			`<g transform="translate(${n(bike - 49.5 * k)} ${n(base - 34 * k)}) scale(${n(k * 1000) / 1000})">${F.alone('man', { water: 1 })}</g>` +
			// A shelf with the helmet on it.
			`<rect x="${n(shelf - 30 * u)}" y="${n(rail - 40 * u)}" width="${n(60 * u)}" height="${n(5 * u)}" rx="${n(1.4 * u)}" fill="#c98d55"/><rect x="${n(shelf - 30 * u)}" y="${n(rail - 36.4 * u)}" width="${n(60 * u)}" height="${n(1.8 * u)}" fill="#8a5830"/>` +
			fill(
				[-20, 18]
					.map(
						(x) =>
							`M${n(shelf + x * u)} ${n(rail - 35 * u)}h${n(3 * u)}v${n(11 * u)}q${n(-3 * u)} ${n(-3 * u)} ${n(-3 * u)} ${n(-11 * u)}z`
					)
					.join(''),
				'#a8703f'
			) +
			group(shelf + 2 * u, rail - 44 * u, 1.24 * u, F.helmet([0, 0], 0, F.WHO.man)) +
			`<ellipse cx="${n(w * (phone ? 0.16 : 0.265))}" cy="${n(base + 14 * u)}" rx="${n(28 * u)}" ry="${n(4 * u)}" fill="#6b4a2c" opacity=".22"/>` +
			group(w * (phone ? 0.17 : 0.27), base + 12 * u, 1.7 * u, B.catSits())
		);
	};

	/* ---- the heatmap: the road behind you glows, the road ahead is still dark ---- */
	const glow = (w, h) => {
		const lamps = D.id('lamps');
		const horizon = h - 300 * u * (phone ? 1 : 0.86);
		const s = u;
		const road = L.way(
			[
				[-0.12, 26, 34],
				[0.24, 50, 28],
				[0.56, 88, 22],
				[0.84, 128, 15],
				[0.94, 166, 10],
				[0.74, 198, 7],
				[0.42, 214, 5],
				[0.27, 238, 3.4],
				[0.42, 260, 2.2],
				[0.62, 274, 1.4]
			].map(([x, up, wide]) => [w * x, h - up * s * (phone ? 1 : 0.88), wide * s * 0.8]),
			110
		);
		const here = 28;
		const [lit, dark] = [road.slice(0, here + 5), road.slice(here + 3)];
		const at = road[here];
		const next = road[here + 3];
		const slope = (Math.atan2(next.y - at.y, next.x - at.x) * 180) / Math.PI;
		const [hill, mid, near] = [
			L.waves(4, [
				[9 * s, 60 * s],
				[4 * s, 23 * s]
			]),
			L.waves(13, [
				[8 * s, 80 * s],
				[3 * s, 31 * s]
			]),
			L.waves(22, [
				[6 * s, 90 * s],
				[3 * s, 37 * s]
			])
		];
		const roll = dice(17);
		/** Whether a thing of size r keeps clear of the road. */
		const free = (x, y, r) =>
			road.every((p) => Math.abs(p.x - x) > r + p.w * 1.1 || Math.abs(p.y - y) > r * 0.5 + 7 * s);
		/** A road as the line through its middle. */
		const paths = (list) => `M${list.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`;
		const others = [
			L.way(
				[
					[w * -0.02, horizon + 58 * s],
					[w * 0.2, horizon + 44 * s],
					[w * 0.34, horizon + 62 * s],
					[w * 0.42, horizon + 86 * s]
				],
				30
			),
			L.way(
				[
					[w * 1.02, horizon + 66 * s],
					[w * 0.86, horizon + 54 * s],
					[w * 0.74, horizon + 72 * s],
					[w * 0.74, horizon + 102 * s]
				],
				30
			),
			L.way(
				[
					[w * 0.3, h + 10],
					[w * 0.52, h - 34 * s],
					[w * 0.8, h - 48 * s],
					[w * 1.04, h - 78 * s]
				],
				30
			)
		];
		const town = range(46, () => [
			w * (0.52 + roll() * 0.42),
			horizon + 6 * s - roll() ** 2 * 24 * s
		]);
		const [mx, my] = [w * 0.8, phone ? 258 : h * 0.17];
		return (
			L.sky(w, horizon + 40 * s, '#160b28', '#24123f', '#4a2360') +
			fill(
				range(phone ? 90 : 190, () => {
					const [x, y] = [roll() * w, roll() * (horizon - 30 * s)];
					return Math.hypot(x - mx, y - my) > 44 * s && (y > 210 || x > w * 0.7 || !phone)
						? circle(x, y, (0.5 + roll() ** 4 * 1.1) * Math.sqrt(s))
						: '';
				}).join(''),
				'#fff3d6',
				'opacity=".9"'
			) +
			F.dot([mx, my], 36 * s, '#fff3cf', 'opacity=".07"') +
			F.dot([mx, my], 26 * s, '#fff3cf', 'opacity=".09"') +
			F.dot([mx, my], 17 * s, '#fff3cf') +
			F.dot([mx - 5 * s, my - 4 * s], 3.4 * s, '#ecd9a8') +
			F.dot([mx + 6 * s, my + 3 * s], 2.4 * s, '#ecd9a8') +
			F.dot([mx - 1 * s, my + 8 * s], 1.7 * s, '#ecd9a8') +
			`<radialGradient id="${lamps}"><stop offset="0" stop-color="#ff9a5a" stop-opacity=".5"/><stop offset="1" stop-color="#ff9a5a" stop-opacity="0"/></radialGradient><ellipse cx="${n(w * 0.73)}" cy="${n(horizon)}" rx="${n(w * 0.36)}" ry="${n(58 * s)}" fill="url(#${lamps})"/>` +
			[
				[0.12, 96, 0.3, 5],
				[0.4, 64, 0.24, 11],
				[1, 84, 0.28, 3]
			]
				.map(([x, up, wide, seed]) =>
					L.peak({
						x: w * x,
						y: horizon - up * s,
						base: horizon + 30 * s,
						left: Math.min(w * wide, 170 * s),
						right: Math.min(w * wide, 160 * s),
						seed,
						tones: ['#3f2262', '#381d58', '#2d164a', '#25123e'],
						snow: ['#8f76b8', '#6a5093'],
						cap: 0.26
					})
				)
				.join('') +
			range(24, (i) => {
				const x = w * (0.52 + (i * 0.42) / 24);
				const high = (8 + ((i * 7) % 5) * 4.5) * s;
				return fill(
					box(x, horizon + 8 * s - high, (w * 0.42) / 24 + 1, high + 6 * s),
					['#2a1546', '#321a50', '#25123e'][i % 3]
				);
			}).join('') +
			fill(town.map(([x, y]) => box(x, y, 1.7 * s, 1.9 * s)).join(''), '#ffcf7a') +
			land((x) => horizon + 10 * s + hill(x), w, h, '#2f1a4e') +
			land((x) => horizon + 52 * s + mid(x), w, h, '#281543') +
			land((x) => horizon + 126 * s + near(x), w, h, '#211137') +
			land((x) => h - 74 * s + near(x + 60), w, h, '#1a0c2c') +
			// Roads you have not ridden yet.
			others
				.map(
					(list) =>
						line(paths(list), '#4a2f70', 2.6 * s) +
						line(paths(list), '#2a1748', 0.8 * s, `stroke-dasharray="${n(4 * s)} ${n(4 * s)}"`)
				)
				.join('') +
			pines(
				range(60, () => [roll() * w, horizon + (30 + roll() * 210) * s, (13 + roll() * 9) * s])
					.filter(([x, y, t]) => y < h - 20 * s && free(x, y, t * 0.35 + 4 * s))
					.map(([x, y, t]) => [x, y, t * (0.7 + (0.8 * (y - horizon)) / (h - horizon))])
					.sort((a, b) => a[1] - b[1]),
				'#150a24',
				'#3a2158'
			) +
			group(
				w * 0.14,
				horizon + 78 * s,
				0.8 * s,
				L.house('#4a2f6c', '#3a2158', '#1c0f30', '#ffd76a')
			) +
			group(
				w * 0.2,
				horizon + 82 * s,
				0.7 * s,
				L.house('#4a2f6c', '#3a2158', '#1c0f30', '#ffd76a')
			) +
			fill(L.ribbon(dark, 1.14, 0.55), '#160b28') +
			fill(L.ribbon(dark, 1, 0.55), '#4a2f70') +
			fill(L.dashes(dark, 4), '#7a5ca6') +
			// The glow that every ride leaves on the map.
			[
				[3.4, 0.1, '#ff7a3d'],
				[2.5, 0.16, '#ff8a3d'],
				[1.75, 0.3, '#ff9a4a']
			]
				.map(([wide, o, color]) =>
					fill(
						L.ribbon(
							lit.map((q, i) => ({ ...q, w: q.w * Math.min(1, (lit.length - 1 - i) / 9) })),
							wide,
							0.55
						),
						color,
						`opacity="${o}"`
					)
				)
				.join('') +
			fill(
				L.ribbon(
					lit.map((q, i) => ({ ...q, w: q.w * Math.min(1, (lit.length - 0.4 - i) / 3) })),
					1.12,
					0.55
				),
				'#ff9a3d'
			) +
			fill(
				L.ribbon(
					lit.map((q, i) => ({ ...q, w: q.w * Math.min(1, (lit.length - 0.4 - i) / 3) })),
					0.92,
					0.55
				),
				'#ffcf66'
			) +
			fill(
				L.ribbon(
					lit.map((q, i) => ({ ...q, w: q.w * Math.min(1, (lit.length - 0.4 - i) / 3) })),
					0.5,
					0.55
				),
				'#fff0b8'
			) +
			rider(
				at.x,
				at.y + 2 * s,
				0.82 * s,
				P.beams() +
					F.shadow('steady') +
					F.rider('steady', 'man', { water: 0.6, lamp: true, night: true }),
				`rotate(${n(slope)})`
			) +
			grass(
				range(Math.ceil(w / (9 * s)), (i) => [i * 9 * s, h + 3 * s, (12 + ((i * 7) % 10)) * s]),
				'#0f0719'
			)
		);
	};

	/* ---- a page that does not exist: the road ends at a lake ---- */
	const deadEnd = (w, h) => {
		const horizon = h - 262 * u * (phone ? 1 : 0.84);
		const way = h - 84 * u;
		const end = phone ? w * 0.63 : w * 0.56;
		const [hill, mid] = [
			L.waves(6, [
				[8 * u, 58 * u],
				[3 * u, 22 * u]
			]),
			L.waves(15, [
				[6 * u, 76 * u],
				[2 * u, 30 * u]
			])
		];
		const roll = dice(33);
		const k = 0.94 * u;
		const me = phone ? 92 : w * 0.36;
		/** The bank with the broken road on it; right of it lies the water. */
		const bank = poly([
			[-10, h + 10],
			[-10, way - 34 * u],
			...range(14, (i) => [
				(i * (end + 16 * u)) / 13,
				way - (34 - i * 0.7) * u + mid(i * 40) * 0.3
			]),
			[end + 30 * u, way - 14 * u],
			[end + 38 * u, way + 8 * u],
			[end + 50 * u, way + 34 * u],
			[end + 66 * u, way + 62 * u],
			[end + 84 * u, h + 10]
		]);
		const edge = [
			[end + 3 * u, way - 15 * u],
			[end + 11 * u, way - 10 * u],
			[end + 5 * u, way - 4 * u],
			[end + 15 * u, way + 2 * u],
			[end + 8 * u, way + 8 * u],
			[end + 17 * u, way + 15 * u]
		];
		const glints = range(phone ? 26 : 60, () => {
			const [x, y] = [roll() * w, horizon + (44 + roll() * 200) * u];
			const wide = (8 + roll() * 22) * u;
			return x > w * 0.1 ? `M${n(x)} ${n(y)}h${n(wide)}` : '';
		}).join('');
		return (
			L.sky(w, horizon + 20 * u, '#d9ece4', '#e6f3ea', '#f6faee') +
			L.sun(w * 0.8, horizon - 74 * u, 20 * u, '#fffdf0', '#fffbe0') +
			cloud(w * 0.6, horizon - 84 * u, 0.9 * u, '#ffffff', '#d9ebe0') +
			cloud(w * 0.08, horizon - 58 * u, 0.8 * u, '#ffffff', '#d9ebe0') +
			birds(
				[
					[w * 0.42, horizon - 66 * u],
					[w * 0.455, horizon - 72 * u],
					[w * 0.46, horizon - 62 * u]
				],
				'#6f9a86',
				0.9 * u
			) +
			[
				[0.16, 84, 0.34, 4],
				[0.52, 62, 0.26, 9],
				[0.94, 96, 0.34, 15]
			]
				.map(([x, up, wide, seed]) =>
					L.peak({
						x: w * x,
						y: horizon - up * u,
						base: horizon + 34 * u,
						left: Math.min(w * wide, 190 * u),
						right: Math.min(w * wide, 180 * u),
						seed,
						tones: ['#bfdccb', '#b0d1be', '#9cc4b0', '#8db8a3'],
						snow: ['#ffffff', '#dcebe2'],
						cap: 0.3
					})
				)
				.join('') +
			land((x) => horizon + 6 * u + hill(x), w, h, '#8fc49d') +
			pines(
				range(Math.ceil(w / (12 * u)), (i) => {
					const x = (i + 0.3 + ((i * 7) % 5) * 0.12) * 12 * u;
					return [x, horizon + 18 * u + hill(x), (15 + ((i * 11) % 11)) * u];
				}),
				'#5fa27c',
				'#7ab88f'
			) +
			land((x) => horizon + 26 * u + hill(x) * 0.4, w, h, '#a9d3a0') +
			// On the other side the road goes on.
			fill(
				L.ribbon(
					L.way(
						[
							[w * 0.86, horizon + 45 * u, 5 * u],
							[w * 0.9, horizon + 34 * u, 3.4 * u],
							[w * 0.82, horizon + 26 * u, 2.4 * u],
							[w * 0.88, horizon + 18 * u, 1.6 * u],
							[w * 0.96, horizon + 12 * u, 1 * u]
						],
						40
					),
					1,
					0.6
				),
				'#fffdf4'
			) +
			group(
				w * 0.7,
				horizon + 38 * u,
				0.6 * u,
				L.house('#fff8ea', '#e4d6bd', '#d8674a', '#5b6f66')
			) +
			`<rect x="-4" y="${n(horizon + 44 * u)}" width="${w + 8}" height="${n(h - horizon)}" fill="#7cc3c4"/>` +
			`<rect x="-4" y="${n(horizon + 44 * u)}" width="${w + 8}" height="${n(26 * u)}" fill="#97d3d0"/>` +
			fill(
				L.under((x) => way - 6 * u + mid(x) * 0.5, -10, w + 10, h + 10),
				'#5fb0b5'
			) +
			line(glints, '#d6f1ec', 1.8 * u, 'opacity=".75"') +
			group(w * 0.84, way - 28 * u, 1.5 * u, P.duck()) +
			group(w * 0.94, way - 34 * u, 1.15 * u, P.duck('#8a6a45', '#a98a63')) +
			// The bank, the broken road and a closed gate.
			`<g transform="translate(0 ${n(7 * u)})">${fill(bank, '#3f8c8f')}</g>` +
			fill(bank, '#7bb56a') +
			fill(
				poly([
					[end + 30 * u, way - 14 * u],
					[end + 38 * u, way + 8 * u],
					[end + 50 * u, way + 34 * u],
					[end + 66 * u, way + 62 * u],
					[end + 84 * u, h + 10],
					[end + 70 * u, h + 10],
					[end + 54 * u, way + 62 * u],
					[end + 40 * u, way + 34 * u],
					[end + 29 * u, way + 8 * u]
				]),
				'#c9a56c'
			) +
			fill(
				poly([
					[-10, way - 17.5 * u],
					...edge.map(([x, y]) => [x + 1.6 * u, y * 1 + (y < way ? -2.4 : 2.4) * u]),
					[-10, way + 18.5 * u]
				]),
				'#5c9a55'
			) +
			fill(poly([[-10, way - 15 * u], ...edge, [-10, way + 15 * u]]), '#8b9ba1') +
			fill(
				poly([
					[-10, way + 11 * u],
					[end + 12 * u, way + 11 * u],
					[end + 17 * u, way + 15 * u],
					[-10, way + 15 * u]
				]),
				'#73848b'
			) +
			line(
				`M-10 ${n(way - 12.6 * u)}H${n(end)}M-10 ${n(way + 9.5 * u)}H${n(end + 4 * u)}`,
				'#f6faee',
				1.6 * u
			) +
			line(
				`M-10 ${n(way - 1.5 * u)}H${n(end - 4 * u)}`,
				'#f6faee',
				1.8 * u,
				`stroke-linecap="butt" stroke-dasharray="${n(15 * u)} ${n(12 * u)}"`
			) +
			line(
				`M${n(end - 45 * u)} ${n(way + 13 * u)}l${n(4 * u)} ${n(-6 * u)}l${n(-2 * u)} ${n(-4 * u)}`,
				'#5c6c73',
				1.2 * u
			) +
			fill(
				[
					[24, 20],
					[31, 27],
					[21, 30]
				]
					.map(
						([x, y]) =>
							`M${n(end + x * u)} ${n(way + y * u)}l${n(4 * u)} ${n(-3 * u)}l${n(5 * u)} ${n(2 * u)}l${n(-1 * u)} ${n(4 * u)}l${n(-6 * u)} ${n(1 * u)}z`
					)
					.join(''),
				'#8b9ba1'
			) +
			// The sign for a road without an end on the other side.
			group(
				end + 4 * u,
				way - 21 * u,
				1.02 * u,
				line('M0 0V-92', '#8d9aa0', 3.2) +
					line('M-.900 0V-92', '#dfe7ea', 0.9) +
					`<rect x="-17" y="-118" width="34" height="34" rx="4" fill="#fff"/><rect x="-15.200" y="-116.200" width="30.400" height="30.400" rx="3" fill="#2f6fc4"/><path d="M-2.800 -89V-104H2.800V-89z" fill="#fff"/><path d="M-9.500 -111.500H9.500V-104.500H-9.500z" fill="#e23a2a"/><path d="M-15.200 -113.200a3 3 0 0 1 3 -3H4L-15.200 -96z" fill="#fff" opacity=".16"/>`
			) +
			group(end - 13 * u, way + 1 * u, 0.98 * u, P.barrier()) +
			rider(me, way + 8 * u, k, F.shadow('wait') + F.rider('wait', 'man', { water: 0.8 })) +
			`<text x="${n(me + 41 * u)}" y="${n(way - 126 * u)}" font-size="${n(34 * u)}" font-weight="850" fill="#35684a" transform="rotate(10 ${n(me + 41 * u)} ${n(way - 126 * u)})">?</text>` +
			L.tufts(() => way + 22 * u, 0, end + 20 * u, 44 * u, 26, 6, '#a3d08a', 1.1 * u) +
			`<g transform="translate(${n(w * 0.9)} ${n(h + 2 * u)}) scale(${n(1.3 * u)})">${P.reeds([-26, -20, -15, -9, 0, 7, 13, 20, 28], 0)}</g>` +
			grass(
				range(Math.ceil((end + 40 * u) / (9 * u)), (i) => [
					i * 9 * u,
					h + 1 * u,
					(11 + ((i * 7) % 9)) * u
				]),
				'#4f8f52'
			) +
			poppies(
				[
					[0.05, 13],
					[0.16, 10],
					[0.3, 14],
					[0.44, 11]
				].map(([x, s]) => [w * x, h - 6 * u, s * u])
			)
		);
	};

	/** Makes a picture that fits a page of w by h pixels, `wide` on a computer. */
	const sized =
		(draw) =>
		(w, h, wide = w > 700) => {
			[u, phone] = wide ? [1.75, false] : [1, true];
			return draw(w, h);
		};
	return { meet: sized(meet), wall: sized(wall), glow: sized(glow), deadEnd: sized(deadEnd) };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now) return;
	/** Lays a picture under everything in `host`. */
	const under = (host, w, h, art, style = 'position:absolute;inset:0') => {
		host.insertAdjacentHTML(
			'afterbegin',
			`<svg class="new" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="${style};width:${w}px;height:${h}px;z-index:0">${art}</svg>`
		);
		return host.firstElementChild;
	};
	const size = (el) => [Math.round(el.clientWidth), Math.round(el.clientHeight)];
	if (A.page === 'time-new') {
		const host = A.one('.time');
		A.css(
			`.time{position:relative;display:block!important;overflow:hidden}.time .empty{position:relative;z-index:1;display:block!important;justify-items:start!important;min-height:0!important;padding:${A.phone ? '2rem 1.25rem' : '3.4rem 2.2rem'}!important;text-align:left!important}.time .empty p{max-width:${A.phone ? '20rem' : '30rem'};margin:0 0 1.1rem!important;color:#3a1f0b;font-size:${A.phone ? '1.85rem' : '3rem'}!important;font-weight:800;line-height:1.08;letter-spacing:-.03em;text-align:left}.time .empty .go{background:#3a1f0b!important;color:#fff!important}`
		);
		under(host, ...size(host), EMPTY.meet(...size(host), !A.phone));
	}
	if (A.page === 'activities-new') {
		const host = A.one('.activities-page');
		A.css(
			'.activities-page{position:relative;overflow:hidden}.activities-page .message{position:relative;z-index:1}'
		);
		under(host, ...size(host), EMPTY.wall(...size(host), !A.phone));
	}
	if (A.page === 'heatmap-new') {
		const host = A.one('.heatmap');
		A.css(
			`.heatmap{position:relative;overflow:hidden;background:#160b28}.heatmap .map{visibility:hidden}.heatmap .map img{visibility:hidden!important}.heatmap .page,.heatmap .picture{background:none!important}.heatmap .message{z-index:1;top:${A.phone ? '1.5rem' : '3rem'}!important;bottom:auto!important;left:${A.phone ? '1.25rem' : '2.2rem'}!important;right:auto!important;transform:none!important;inset-block:${A.phone ? '1.5rem' : '3rem'} auto!important;margin:0!important}.heatmap .message .action{width:auto;padding-inline:2rem}`
		);
		under(host, ...size(host), EMPTY.glow(...size(host), !A.phone));
	}
	if (A.page === 'error') {
		const [w, h] = A.phone ? [390, 787] : [1152, 850];
		const host = A.one('main');
		A.css('.error-page{position:relative;z-index:1}');
		under(
			host,
			w,
			h,
			EMPTY.deadEnd(w, h, !A.phone),
			`position:fixed;top:0;left:${A.phone ? 0 : 240}px`
		);
	}
})();
