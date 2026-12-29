// SPDX-License-Identifier: Apache-2.0
// The public welcome page: the same rider as in the app. Above, the road to the top of a mountain,
// behind the two phones; below, the four steps go up beside the same road, now with the lights on.
// Both pictures measure the words first and stay out of their way.
globalThis.WELCOME = (() => {
	const { fill, n, dice } = D;
	const { range, cloud, birds, pines, group, grass, clamp, circle } = P;
	/** A road up a mountain, narrower the higher it gets. */
	const climb = (road, c, u) =>
		fill(
			L.ribbon(
				road.map((p) => ({ ...p, y: p.y + 1.6 * u })),
				1.5,
				0.5
			),
			c.low,
			'opacity=".55"'
		) +
		fill(L.ribbon(road, 1.32, 0.5), c.edge) +
		fill(L.ribbon(road, 1, 0.5), c.top);
	/** The rider and the road in front, `k` pixels for a centimetre. */
	const front = ({ w, h, k, left, low, slope, tones, ink, who, more, after = () => '' }) => {
		const { v, move, tilt } = L.view(w, h, { k, left, low, top: 0, slope });
		return `<g transform="${move}">${P.road(v, tones)}<g color="${ink}"><g transform="${tilt}">${more.lamp ? P.beams() : ''}${F.shadow('climb')}${F.rider('climb', who, more)}</g></g>${after(v)}</g>`;
	};

	/* ---- the opening: an evening in the mountains ---- */
	/**
	 * `w` and `h` are the part of the page in pixels and `big` a computer; `words` is the box of the
	 * buttons under the words, `phone` the box of the phone in front.
	 */
	const opening = ({ w, h, big, words, phone }) => {
		const clear = words.y + words.h;
		// Where the wheels stand, and how large the rider is.
		const low = big ? h - clamp(h * 0.105, 60, 110) : phone.y + 5;
		const k = big
			? clamp((low - clear - 26) / 172, 0.6, 1.36)
			: clamp((low - clear - 12) / 172, 0.5, 1.1);
		const slope = big ? 5 : 3;
		const left = big ? phone.x * 0.37 : Math.max(18, phone.x * 0.6);
		const u = big ? clamp(w / 1440, 0.8, 1.35) : clamp(w / 390, 1, 1.15);
		const broad = Math.max(1, w / 390);
		const roll = dice(23);
		const back = ['#ffd296', '#fcc383', '#f4ac72', '#eb9a67'];
		const tones = ['#ffc27c', '#fbae68', '#ea8357', '#dc704b'];
		const snow = ['#fffaf0', '#ffdcb4'];
		/** The height of the road at x. */
		const road = (x) =>
			low + 34 * k - (x - left - 83 * k) * Math.tan((slope * Math.PI) / 180) - 34 * k;
		const base = big ? low - 60 * k : low;
		const [sx, sy] = big
			? [phone.x + phone.w + (w - phone.x - phone.w) * 0.42, phone.y - 128 * u]
			: [w * 0.76, clear + 34 * u];
		// Fields and hills between the mountains and the road.
		const mid = L.waves(7, [
			[9 * u, 120 * u],
			[4 * u, 47 * u]
		]);
		const near = L.waves(12, [
			[7 * u, 96 * u],
			[3 * u, 38 * u]
		]);
		/** The first row of hills. */
		const hill1 = (x) => (big ? road(x) - 112 * k : low - 46 * u) + mid(x) * (big ? 1 : 0.6);
		/** The second row of hills, close to the road. */
		const hill2 = (x) => (big ? road(x) - 72 * k : low - 24 * u) + near(x) * (big ? 1 : 0.5);
		/** Pines over a strip below a line. */
		const wood = (line0, count, deep, size, dark, light, free = () => true) =>
			pines(
				range(count, () => {
					const x = roll() * w;
					return [x, line0(x) + (4 + roll() * deep) * u, size * u * (0.75 + roll() * 0.5)];
				})
					.filter(([x, y, s]) => free(x, y, s))
					.sort((a, b) => a[1] - b[1]),
				dark,
				light
			);
		const town = big ? phone.x - 150 * u : phone.x + phone.w - 8;
		const farm = big ? left - 74 * u : 0;
		/** Whether a tree here leaves the village and the farm in sight. */
		const calm = (x) => !big || (Math.abs(x - town) > 96 * u && Math.abs(x - farm) > 66 * u);
		/** A village around its church. */
		const village = (x, s) =>
			group(x, hill1(x) + 20 * s, 0.94 * s, L.church('#fff1d8', '#e9b98a', '#8a3b41')) +
			[
				[-52, 24, 0.86, '#ffe6c4'],
				[38, 24, 0.92, '#fff1d8'],
				[66, 30, 0.8, '#ffe6c4'],
				[-30, 32, 0.8, '#fff6e6']
			]
				.map(([dx, dy, z, wall]) =>
					group(
						x + dx * s,
						hill1(x + dx * s) + dy * s,
						z * s,
						L.house(wall, '#e9b98a', '#a8483f', '#ffe08a')
					)
				)
				.join('');
		/* A road over the mountain to the flag on top, seen above the phones. */
		const top = big
			? L.way(
					[
						[phone.x + phone.w * 0.92, phone.y + 40 * u, 6],
						[sx + 78 * u, sy + 178 * u, 5],
						[sx + 98 * u, sy + 160 * u, 4.6],
						[sx + 68 * u, sy + 148 * u, 4.2],
						[sx - 58 * u, sy + 126 * u, 3.6],
						[sx - 72 * u, sy + 112 * u, 3.3],
						[sx - 46 * u, sy + 101 * u, 3],
						[sx + 28 * u, sy + 82 * u, 2.5],
						[sx + 36 * u, sy + 71 * u, 2.2],
						[sx + 20 * u, sy + 61 * u, 1.9],
						[sx - 16 * u, sy + 42 * u, 1.5],
						[sx - 14 * u, sy + 30 * u, 1.3],
						[sx + 1 * u, sy + 4 * u, 1]
					].map(([a, b, c]) => [a, b, c * u]),
					150
				)
			: [];
		return (
			L.sky(w, base, '#ffd08a', '#ffdc9e', '#fff0cd') +
			(big
				? L.sun(phone.x - 46 * u, phone.y + 58 * u, 66 * u, '#fffbea', '#fff4cf')
				: L.sun(w * 0.5, clear + 74 * u, 30 * u, '#fffbea', '#fff4cf')) +
			(big
				? cloud(w * 0.525, phone.y - 172 * u, 1.5 * u, '#fff3d6', '#ffe0ad') +
					cloud(sx + 60 * u, sy + 44 * u, 1.7 * u, '#fff3d6', '#ffe0ad') +
					group(phone.x + phone.w * 0.36, phone.y - 96 * u, 1.9 * u, P.hotAir()) +
					birds(
						[
							[phone.x + phone.w * 0.82, phone.y - 78 * u],
							[phone.x + phone.w * 0.88, phone.y - 90 * u],
							[phone.x + phone.w * 0.94, phone.y - 74 * u]
						],
						'#a8593f',
						1.6 * u
					)
				: birds(
						[
							[w * 0.46, clear + 24 * u],
							[w * 0.51, clear + 18 * u]
						],
						'#a8593f',
						u
					)) +
			/* Far mountains, below the words. */
			(big
				? L.peak({
						x: w * 0.045,
						y: clear + 34 * u,
						base,
						left: 210 * u,
						right: 240 * u,
						seed: 12,
						tones: back,
						snow,
						cap: 0.34
					}) +
					L.peak({
						x: w * 0.235,
						y: clear + 62 * u,
						base,
						left: 190 * u,
						right: 210 * u,
						seed: 21,
						tones: back,
						snow,
						cap: 0.34
					}) +
					L.peak({
						x: w * 0.41,
						y: clear - 28 * u,
						base,
						left: 230 * u,
						right: 260 * u,
						seed: 5,
						tones: back,
						snow,
						cap: 0.34
					}) +
					L.peak({
						x: sx,
						y: sy,
						base,
						left: 470 * u,
						right: 420 * u,
						seed: 8,
						tones,
						snow,
						cap: 0.3,
						lean: 0.03
					}) +
					climb(top, { edge: '#fff6e2', top: '#c98a78', low: '#a8483f' }, u) +
					group(sx, sy + 2 * u, 0.95 * u, L.flag('#e5301f', '#4a1a2a', 48))
				: L.peak({
						x: w * 0.06,
						y: clear + 34 * u,
						base,
						left: 90 * broad,
						right: 100 * broad,
						seed: 12,
						tones: back,
						snow,
						cap: 0.34
					}) +
					L.peak({
						x: sx,
						y: sy,
						base,
						left: 170 * broad,
						right: 150 * broad,
						seed: 8,
						tones,
						snow,
						cap: 0.32
					}) +
					group(sx, sy + 1.5 * u, 0.42 * u, L.flag('#e5301f', '#4a1a2a', 48))) +
			/* Hills with a village, a farm and woods. */
			fill(L.under(hill1, -10, w + 10, h + 10), '#f2a062') +
			L.tufts(hill1, 0, w, 40 * u, big ? 90 : 30, 5, '#dd7a50', u) +
			wood(hill1, big ? 70 : 20, 16, 30, '#c65f45', '#dd7a50', calm) +
			(big ? village(town, 1.12 * u) : '') +
			fill(L.under(hill2, -10, w + 10, h + 10), '#d9724c') +
			L.tufts(hill2, 0, w, 40 * u, big ? 80 : 24, 9, '#c2573f', u) +
			(big
				? group(
						farm,
						hill2(farm) + 12 * u,
						0.92 * u,
						P.mas('#fff1d8', '#e9b98a', '#a8483f', '#7a2f3c')
					) +
					[
						[0.2, 14, 0.9],
						[0.245, 24, 1.05],
						[0.31, 18, 0.96]
					]
						.map(([x, dy, z]) =>
							group(
								phone.x * (x + 0.42),
								hill2(phone.x * (x + 0.42)) + dy * u,
								z * u,
								L.sheep('#fff6e6', '#5b2136')
							)
						)
						.join('')
				: '') +
			wood(
				hill2,
				big ? 60 : 16,
				22,
				44,
				'#8a3b41',
				'#a8483f',
				(x) => calm(x) && (!big || x < left - 100 * k || x > left + 210 * k)
			) +
			/* The road, the rider and the dark ground in front. */
			front({
				w,
				h,
				k,
				left,
				low,
				slope,
				ink: '#3a1228',
				who: 'woman',
				tones: {
					edge: '#7f3341',
					top: '#b98084',
					low: '#93596a',
					line: '#fff0d0',
					near: '#6b2438',
					far: '#8a3b41'
				},
				more: { water: 0.8 },
				after: (v) =>
					(big
						? P.poppies(P.spread(v, 13, 8, (x, r) => [x, P.on(v, x, 52 + r() * 12), 11 + r() * 5]))
						: '') +
					(big
						? P.band(v, 68, '#4c2238') +
							grass(
								P.spread(v, 7, 17, (x, r) => [x, P.on(v, x, 71), 10 + r() * 10]),
								'#4c2238'
							)
						: '')
			}) +
			(big
				? pines(
						[
							[w * 0.012, h + 18 * u, 214 * u],
							[w * 0.062, h + 26 * u, 160 * u],
							[w * 0.105, h + 30 * u, 112 * u],
							[w * 0.985, h + 20 * u, 250 * u]
						],
						'#32132a',
						'#45203a'
					)
				: /* Beside the phone the slopes go on, darker and darker. */
					[
						[90, '#7f2f3e'],
						[190, '#6b2438'],
						[290, '#571d34'],
						[390, '#43182d']
					]
						.map(([dy, color], i) => {
							/** One row of hills behind the telephone. */
							const y = (x) => low + dy * u + mid(x + i * 70) * 1.2;
							const list = range(26, () => [roll() * w, 0, 0]).filter(
								([x]) => x < phone.x + 4 || x > phone.x + phone.w - 4
							);
							return (
								fill(L.under(y, -10, w + 10, h + 10), color) +
								pines(
									list
										.map(([x]) => [x, y(x) + (6 + roll() * 30) * u, (34 + roll() * 22) * u])
										.sort((a, b) => a[1] - b[1]),
									['#571d34', '#45182e', '#351226', '#280d1e'][i],
									['#6b2438', '#571d34', '#45182e', '#351226'][i]
								)
							);
						})
						.join(''))
		);
	};

	/* ---- get started: the same road when the lamps are on ---- */
	/**
	 * `steps` are the boxes of the four steps, `title` and `button` those of the heading and the last
	 * button, and `last` is where the words of the last steps end.
	 */
	const evening = ({ w, h, big, steps, title, button, last }) => {
		const halo = D.id('halo');
		const u = big ? clamp(w / 1440, 0.8, 1.35) : clamp(w / 390, 1, 1.5);
		const roll = dice(31);
		const low = big ? h - 58 * u : h - 62 * u;
		const k = big ? clamp((low - last - 40) / 158, 0.6, 1.25) : 0.74 * Math.min(u, 1.25);
		const slope = 6;
		const left = big ? w * 0.665 : w * 0.3;
		/** The height of the road at x. */
		const road = (x) => low - (x - left - 83 * k) * Math.tan((slope * Math.PI) / 180);
		const ground = big ? road(w * 0.5) - 90 * k : button.y + button.h * 0.62;
		// Light enough to see, dark enough for white words on top.
		const rock = ['#3c6fbc', '#3767b3', '#2b59a3', '#264f95'];
		const far = ['#3465b1', '#3160aa', '#2b57a0', '#284f96'];
		const snow = ['#e6effc', '#a9c6ef'];
		const mid = L.waves(5, [
			[10 * u, 130 * u],
			[4 * u, 44 * u]
		]);
		const low1 = L.waves(14, [
			[8 * u, 90 * u],
			[3 * u, 33 * u]
		]);
		/** The first row of hills. */
		const hill1 = (x) => (big ? road(x) - (118 + 20 * (x / w)) * k - 10 * u : ground) + mid(x);
		/** The second row of hills, close to the road. */
		const hill2 = (x) => (big ? road(x) - 62 * k : ground + 66 * u) + low1(x);
		const base = Math.max(hill1(0), hill1(w)) + 30 * u;
		const [px, py] = big
			? [(title.x + title.w + steps[2].x) / 2 - 20 * u, 44 * u]
			: [w * 0.79, 20 * u];
		// The snow ends above the dotted line and the words.
		const [bx, by] = big ? [steps[3].x - 128 * u, 118 * u] : [0, 0];
		/** Which share of the mountain has snow when the snow ends at this height. */
		const share = (y, end) => (end - y) / (base - y) / 1.5;
		const white = big ? Math.min(200 * u, steps[3].y + 2) : title.y + title.h + 8;
		const stars = range(big ? 90 : 46, () => [
			roll() * w,
			roll() * (big ? 210 * u : steps[0].y - 6),
			(0.6 + roll() ** 3 * 1.1) * u
		]).filter(
			([x, y]) =>
				Math.abs(x - px) > 90 * u + (y - py) * 0.4 &&
				!(
					x > title.x - 10 &&
					x < title.x + title.w + 10 &&
					y > title.y - 8 &&
					y < title.y + title.h + 8
				)
		);
		const [mx, my, mr] = big ? [w - 104 * u, 92 * u, 25 * u] : [w * 0.93, 30 * u, 0];
		/** Pines over a strip below a line. */
		const wood = (line0, count, deep, size, dark, light, free) =>
			pines(
				range(count, () => {
					const x = roll() * w;
					return [x, line0(x) + (2 + roll() * deep) * u, size * u * (0.75 + roll() * 0.5)];
				})
					.filter(([x]) => free(x))
					.sort((a, b) => a[1] - b[1]),
				dark,
				light
			);
		const homes = big
			? [
					[w * 0.36, 0.9],
					[w * 0.425, 1.12],
					[w * 0.5, 0.96]
				]
			: [
					[w * 0.64, 0.66],
					[w * 0.8, 0.82]
				];
		/** Whether a tree here leaves the houses in sight. */
		const free = (x) =>
			homes.every(([a, z]) => Math.abs(x - a) > 34 * z * u) &&
			(!big || x > button.x + button.w + 20 * u || x < button.x - 30 * u);
		return (
			L.sky(w, h * (big ? 0.72 : 0.8), '#1c478f', '#2558a8', '#3365b4') +
			fill(stars.map(([x, y, r]) => circle(x, y, r)).join(''), '#fff', 'opacity=".85"') +
			(mr
				? `<radialGradient id="${halo}"><stop offset=".3" stop-color="#fff3cf" stop-opacity=".26"/><stop offset="1" stop-color="#fff3cf" stop-opacity="0"/></radialGradient><g transform="translate(${n(mx)} ${n(my)})"><circle r="${n(mr * 3.4)}" fill="url(#${halo})"/>${fill(`M${n(-mr * 0.3)} ${n(-mr)}a${n(mr)} ${n(mr)} 0 1 0 ${n(mr * 1.24)} ${n(mr * 1.3)}a${n(mr * 1.02)} ${n(mr * 1.02)} 0 0 1 ${n(-mr * 1.24)} ${n(-mr * 1.3)}z`, '#fff3cf')}</g>`
				: '') +
			(big
				? L.peak({
						x: w * 0.09,
						y: 270 * u,
						base,
						left: 330 * u,
						right: 400 * u,
						seed: 21,
						tones: far,
						bow: 1
					}) +
					L.peak({
						x: w * 0.985,
						y: 190 * u,
						base,
						left: 400 * u,
						right: 300 * u,
						seed: 12,
						tones: far,
						bow: 1
					}) +
					L.peak({
						x: bx,
						y: by,
						base,
						left: 430 * u,
						right: 400 * u,
						seed: 5,
						tones: far,
						snow,
						cap: share(by, white),
						bow: 1,
						streaks: false
					}) +
					L.peak({
						x: px,
						y: py,
						base,
						left: 560 * u,
						right: 520 * u,
						seed: 8,
						tones: rock,
						snow,
						cap: share(py, white),
						bow: 1,
						streaks: false
					})
				: L.peak({
						x: w * 0.06,
						y: 250 * u,
						base,
						left: 260 * u,
						right: 330 * u,
						seed: 21,
						tones: far,
						bow: 0.9
					}) +
					L.peak({
						x: px,
						y: py,
						base,
						left: 520 * u,
						right: 330 * u,
						seed: 8,
						tones: rock,
						snow,
						cap: share(py, white),
						bow: 0.86,
						streaks: false
					})) +
			fill(L.under(hill1, -10, w + 10, h + 10), '#234a86') +
			L.tufts(hill1, 0, w, 50 * u, big ? 80 : 24, 6, '#2d5a9c', u) +
			wood(hill1, big ? 90 : 34, 20, 34, '#1b3d74', '#254f8f', free) +
			homes
				.map(([x, z]) =>
					group(
						x,
						hill1(x) + 22 * z * u,
						z * u,
						L.chalet('#5b4a78', '#1c2f5c', '#8fa6d4', '#ffe08a')
					)
				)
				.join('') +
			(big
				? group(
						w * 0.565,
						hill1(w * 0.565) + 24 * u,
						0.94 * u,
						L.church('#9fb4de', '#7c94c6', '#1c2f5c')
					)
				: '') +
			P.lights(
				homes.flatMap(([x, z]) => [
					[x - 10 * z * u, hill1(x) + 4 * z * u],
					[x + 10 * z * u, hill1(x) + 4 * z * u]
				]),
				4 * u
			) +
			fill(L.under(hill2, -10, w + 10, h + 10), '#1b3a6d') +
			L.tufts(hill2, 0, w, 40 * u, big ? 70 : 20, 9, '#28508c', u) +
			wood(
				hill2,
				big ? 64 : 18,
				14,
				52,
				'#122c57',
				'#1e437c',
				(x) =>
					(big
						? x < left - 60 * k || x > left + 240 * k
						: x < left - 30 * k || x > left + 230 * k) &&
					(!big || x > button.x + button.w + 30 * u || x < button.x - 40 * u)
			) +
			front({
				w,
				h,
				k,
				left,
				low,
				slope,
				ink: '#050e24',
				who: 'man',
				tones: {
					edge: '#234a86',
					top: '#5f79a6',
					low: '#48628f',
					line: '#ffd34d',
					near: '#122a52',
					far: '#1e4078'
				},
				more: { water: 0.6, lamp: true, night: true },
				after: (v) =>
					grass(
						P.spread(v, 8, 17, (x, r) => [x, P.on(v, x, 58), 9 + r() * 9]),
						'#0a1b3a'
					) + P.band(v, 57, '#0a1b3a')
			}) +
			pines(
				big
					? [
							[w * 0.978, h + 16 * u, 230 * u],
							[w * 0.935, h + 24 * u, 150 * u]
						]
					: [
							[w * 0.02, h + 14 * u, 150 * u],
							[w * 0.13, h + 20 * u, 104 * u]
						],
				'#081631',
				'#10244a'
			)
		);
	};

	return { opening, evening };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now) {
		// The pictures of the app as they are today too.
		const NEW = /welcome\/((?:home|coach|athlete)-phone|coach-desk|time-[a-z-]*desk)\.webp/;
		for (const el of A.all('img, source'))
			for (const name of ['src', 'srcset'])
				if (el[name]) el[name] = el.getAttribute(name).replace(NEW, 'welcome/now/$1.webp');
		return;
	}
	const wide = () => innerWidth >= 900;
	// On a narrow screen the rider needs room above the phone, and below the last button.
	A.css(`@media (max-width: 899px) {
		.hero .phones { margin-top: 6.25rem; }
		.start { padding-bottom: 17rem; }
	}
	.hero .land, .start .land { top: 0; height: 100%; }`);
	/** What the opening needs to know of the page. */
	const hero = (part, w, h) => ({
		w,
		h,
		big: wide(),
		words: A.box(A.one('.acts', part), part),
		phone: A.box(A.one('.phone:not(.back)', part), part)
	});
	/** What the evening needs to know of the page. */
	const start = (part, w, h) => ({
		w,
		h,
		big: wide(),
		steps: A.all('li', part).map((li) => A.box(li, part)),
		title: A.box(A.one('h2', part), part),
		button: A.box(A.one('.go', part), part),
		last: Math.max(
			...A.all('li p', part)
				.slice(wide() ? 2 : 0)
				.map((p) => A.box(p, part))
				.map((b) => b.y + b.h)
		)
	});
	/** Draws a picture in the place of the old one, and again when the page gets another size. */
	const show = (part, facts, draw) => {
		const old = A.one('.land', part);
		let last = '';
		const paint = () => {
			const { width, height } = part.getBoundingClientRect();
			const size = `${Math.round(width)} ${Math.round(height)}`;
			if (size === last) return;
			last = size;
			A.one('.land.new', part)?.remove();
			A.replace(old, Math.round(width), Math.round(height), draw(facts(part, width, height)));
		};
		new ResizeObserver(paint).observe(part);
	};
	show(A.one('.hero'), hero, WELCOME.opening);
	show(A.one('.start'), start, WELCOME.evening);
})();
