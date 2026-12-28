// SPDX-License-Identifier: Apache-2.0
// The Routes page: the chosen route as real hills, with the road you ride in front of them. The hills
// keep the heights of the route, the flags stand where the part starts and ends, the two handles
// slide along the road, and what you leave out lies under a haze.
globalThis.ROUTES = (() => {
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, poplars, trees, group, grass, box, poly, poppies } = P;
	/** The picture that is being drawn: its size in pixels and how large things are. */
	let [w, h, u] = [390, 400, 1];
	/** Starts a picture of this size. */
	const size = (wide, high) => ([w, h, u] = [wide, high, wide > 500 ? 1.75 : 1]);
	/** The land under a line, over the whole width. */
	const land = (y, color) => fill(L.under(y, -10, w + 10, h + 10, 4 * u), color);
	/** Fields, a mill and a church in the distance, in the yellow of the evening. */
	const distance = (y) => {
		const [far, mid] = [
			L.waves(4, [
				[9 * u, 70 * u],
				[3 * u, 27 * u]
			]),
			L.waves(19, [
				[8 * u, 82 * u],
				[3 * u, 31 * u]
			])
		];
		const [a, b] = [(x) => y - 26 * u + far(x), (x) => y + 6 * u + mid(x)];
		return (
			land(a, '#f0ba45') +
			poplars(
				range(9, (i) => [
					w * 0.03 + i * 9 * u,
					a(w * 0.03 + i * 9 * u) + 1,
					(17 + ((i * 5) % 4)) * u
				]),
				'#d99a2b',
				'#e5ab3a'
			) +
			group(w * 0.42, a(w * 0.42) + 1.5 * u, 0.5 * u, P.mill('#c98a2c', '#a86a1f', '#ffe9ae')) +
			group(w * 0.86, a(w * 0.86) + 1.5 * u, 0.52 * u, P.village('#f7d27a', '#b97a24', '#b06a1e')) +
			land(b, '#e2a332') +
			// Hedges and rows in the fields.
			line(
				range(7, (i) => {
					const x = ((i + 0.3) * w) / 7;
					return `M${n(x)} ${n(b(x) + 5 * u)}q${n(16 * u)} ${n(9 * u)} ${n(44 * u)} ${n(11 * u)}M${n(x + 6 * u)} ${n(b(x) + 4 * u)}q${n(16 * u)} ${n(8 * u)} ${n(44 * u)} ${n(9 * u)}`;
				}).join(''),
				'#cf8e24',
				1.1 * u
			) +
			trees(
				range(16, (i) => {
					const x = ((i + 0.5) * w) / 16 + ((i * 7) % 5) * 3 * u;
					return [x, b(x) + (3 + ((i * 11) % 9)) * u, (11 + ((i * 3) % 5)) * u];
				}),
				'#bd7c1f',
				'#d1932f',
				'#96601a'
			)
		);
	};
	/** The sky with its sun and clouds. */
	const heaven = (sunX, sunY) =>
		L.sky(w, h * 0.8, '#f7c846', '#fbd666', '#fdeab0') +
		L.sun(w * sunX, h * sunY, 22 * u, '#fff8dc', '#fff4c4') +
		cloud(w * 0.6, h * sunY + 16 * u, 0.8 * u, '#fff3cf', '#f8dc8c') +
		birds(
			[
				[w * 0.5, h * sunY - 4 * u],
				[w * 0.535, h * sunY - 10 * u],
				[w * 0.54, h * sunY + 1 * u]
			],
			'#a8701c',
			0.85 * u
		);

	/**
	 * The chosen route. `list` holds its heights as points [x, y] from left to right, and `way` is the
	 * height of the middle of the road, on which the two handles slide. Gives the picture in two parts,
	 * `back` and `front`, and `part(a, b)`: what belongs to the part of the route between a and b, drawn
	 * between the two each time a handle moves.
	 */
	const land2 = ({ w: wide, h: high0, list, way }) => {
		size(wide, high0);
		const [x0, x1] = [list[0][0], list[list.length - 1][0]];
		const crest = L.heightOf(list);
		const low = Math.max(...list.map(([, y]) => y));
		const high = Math.min(...list.map(([, y]) => y));
		const foot = low + 9 * u;
		const roll = dice(9);
		/* The tops and the valleys, without the small bumps. */
		const turns = [];
		let [up, best] = [true, list[0]];
		const least = Math.max(6 * u, (low - high) * 0.06);
		for (const p of list) {
			if (up ? p[1] < best[1] : p[1] > best[1]) best = p;
			else if (Math.abs(p[1] - best[1]) > least) {
				turns.push({ x: best[0], y: best[1], top: up });
				[up, best] = [!up, p];
			}
		}
		turns.push({ x: best[0], y: best[1], top: up });
		const tops = turns
			.map((t, i) => ({ ...t, before: turns[i - 1]?.x ?? x0, after: turns[i + 1]?.x ?? x1 }))
			.filter((t) => t.top && t.y < low - least);
		/** The side of a hill that lies in the shade, right of a ridge that winds down. */
		const shade = tops
			.filter((t) => t.after > t.x + 4 * u)
			.map((t) => {
				const wide = t.after - t.x;
				const deep = foot - t.y;
				const ridge = range(9, (i) => [
					t.x +
						wide * (0.05 + 0.3 * (i / 8) ** 1.2) +
						(i % 2 ? 1 : -1) * Math.min(9 * u, wide * 0.09) * (i / 8),
					t.y + (deep * i) / 8
				]);
				const edge = list.filter(([x]) => x >= t.x && x <= t.after);
				const side = poly([
					...edge,
					[t.after, foot + 20 * u],
					[ridge[8][0], foot + 20 * u],
					...ridge.reverse()
				]);
				const folds = range(4, (i) => {
					const y = t.y + deep * (0.24 + i * 0.17);
					const x = t.x + wide * (0.24 + 0.07 * i);
					return F.leaf(
						[x, y],
						[x + wide * 0.12, y + deep * 0.12],
						[x + wide * 0.16, y + deep * 0.3],
						wide * 0.045
					);
				}).join('');
				return fill(side, '#2a7a58') + fill(folds, '#1f6350', 'opacity=".75"');
			})
			.join('');
		/** Small ridges on the sunny side. */
		const light = tops
			.filter((t) => t.x - t.before > 8 * u)
			.map((t) => {
				const wide = t.x - t.before;
				const deep = foot - t.y;
				return range(4, (i) => {
					const y = t.y + deep * (0.16 + i * 0.19);
					const x = t.x - wide * (0.1 + 0.09 * i);
					return F.leaf(
						[x, y],
						[x - wide * 0.05, y + deep * 0.13],
						[x - wide * 0.14, y + deep * 0.28],
						wide * 0.05
					);
				}).join('');
			})
			.join('');
		/** Trees stand on the hills, never above them. */
		const woods = range(150, () => {
			const x = x0 - 14 * u + roll() * (x1 - x0 + 28 * u);
			const t = roll() ** 0.6;
			const y = crest(x) + (foot + 5 * u - crest(x)) * t;
			return [x, y, (7 + 9 * ((y - high) / (foot - high))) * (0.85 + roll() * 0.4) * u];
		})
			.filter(([x, y, s]) => [-0.2, 0, 0.2].every((d) => crest(x + d * s) < y - s - 3 * u))
			.sort((a, b) => a[1] - b[1]);
		const [skin, skinDefs] = L.shadeDown([
			[0, '#9fd177'],
			[0.42, '#5dae66'],
			[1, '#378a5c']
		]);
		const hills = L.under(crest, -10, w + 10, h + 10, 2 * u);
		const meadow = L.waves(12, [
			[2 * u, 44 * u],
			[1 * u, 17 * u]
		]);
		const [m1, m2] = [(x) => foot + meadow(x), (x) => (foot + way) / 2 + 2 * u + meadow(x + 50)];
		const room = way - foot;
		/** The flag at the start or the finish. */
		const flag = (x, side, color, dark) => {
			const y = crest(x);
			const s = side * u;
			return (
				line(
					`M${n(x)} ${n(y + 4 * u)}V${n(way - 20)}`,
					'#fff6dc',
					1.4 * u,
					`stroke-dasharray="0.1 ${n(4.4 * u)}"`
				) +
				line(`M${n(x)} ${n(y)}V${n(y - 32 * u)}`, '#14262b', 2.4 * u) +
				line(`M${n(x - 0.6 * u)} ${n(y - 1 * u)}V${n(y - 31 * u)}`, '#5a7078', 0.7 * u) +
				fill(
					`M${n(x)} ${n(y - 31 * u)}C${n(x + 7 * s)} ${n(y - 34 * u)} ${n(x + 12 * s)} ${n(y - 27 * u)} ${n(x + 21 * s)} ${n(y - 31 * u)}L${n(x + 17 * s)} ${n(y - 24 * u)}L${n(x + 21 * s)} ${n(y - 17 * u)}C${n(x + 12 * s)} ${n(y - 13 * u)} ${n(x + 7 * s)} ${n(y - 20 * u)} ${n(x)} ${n(y - 17 * u)}z`,
					color
				) +
				fill(
					`M${n(x + 8.4 * s)} ${n(y - 31.4 * u)}C${n(x + 12 * s)} ${n(y - 29.4 * u)} ${n(x + 14 * s)} ${n(y - 29.6 * u)} ${n(x + 21 * s)} ${n(y - 31 * u)}L${n(x + 17 * s)} ${n(y - 24 * u)}L${n(x + 21 * s)} ${n(y - 17 * u)}C${n(x + 14 * s)} ${n(y - 15.4 * u)} ${n(x + 12 * s)} ${n(y - 15.4 * u)} ${n(x + 8.4 * s)} ${n(y - 17.4 * u)}z`,
					dark,
					'opacity=".55"'
				) +
				F.dot([x, y - 32.6 * u], 1.9 * u, '#ffd45e')
			);
		};
		const homes = [
			[0.6, 0],
			[0.655, 1],
			[0.7, 2],
			[0.76, 0],
			[0.8, 2]
		];
		const roofs = [
			['#fff3df', '#ead3ab', '#c9503c'],
			['', '', ''],
			['#f7e2bd', '#ddc08e', '#9c3b30']
		];
		const back =
			skinDefs +
			heaven(0.82, w > 500 ? 0.25 : 0.32) +
			distance(foot - (low - high) * 0.34) +
			// The hills of the route: every top and every valley as you ride them.
			fill(hills, `url(#${skin})`) +
			F.inside(hills, fill(light, '#c2e08c', 'opacity=".55"') + shade) +
			pines(
				woods.filter((_, i) => i % 3),
				'#1f6350',
				'#3a8f60'
			) +
			trees(
				woods.filter((_, i) => !(i % 3)),
				'#1f6350',
				'#4a9d66',
				'#184a41'
			) +
			line(L.along(crest, -10, w + 10, 2 * u), '#1f6350', 4.6 * u) +
			line(L.along(crest, -10, w + 10, 2 * u), '#fff6dc', 2.8 * u) +
			// The valley with its village, and the road between the two handles.
			fill(L.under(m1, -10, w + 10, h + 10, 4 * u), '#6db865') +
			trees(
				range(22, (i) => [
					((i + 0.2 + roll() * 0.6) * w) / 22,
					m1(((i + 0.5) * w) / 22) + 3 * u,
					(10 + roll() * 7) * u
				]).filter(([x]) => x < w * 0.56 || x > w * 0.84),
				'#2a7a58',
				'#4f9f63',
				'#1f5b4c'
			) +
			homes
				.map(([x, kind]) =>
					group(
						w * x,
						m1(w * x) + (4 + ((x * 97) % 4)) * u,
						(kind === 1 ? 0.66 : 0.72) * u,
						kind === 1
							? L.church('#fff3df', '#e8cfa6', '#a8432f')
							: L.house(...roofs[kind], '#5b3a3a')
					)
				)
				.join('') +
			fill(L.under(m2, -10, w + 10, h + 10, 4 * u), '#4d9f60') +
			L.tufts(m2, 0, w, room, 40, 5, '#8fce74', 0.8 * u) +
			[
				[0.13, 0],
				[0.19, 1],
				[0.9, 0]
			]
				.map(([x, i]) =>
					group(
						w * x,
						Math.min(m2(w * x) + 3 * u, way - 12 * u),
						0.6 * u,
						P.cow(['#8a5a3c', '#4a3a34'][i])
					)
				)
				.join('') +
			`<rect x="-4" y="${n(way - 9.4 * u)}" width="${w + 8}" height="${n(20.4 * u)}" fill="#2a7a58"/>` +
			`<rect x="-4" y="${n(way - 8.6 * u)}" width="${w + 8}" height="${n(17 * u)}" fill="#f3f6e6"/>` +
			`<rect x="-4" y="${n(way - 7.2 * u)}" width="${w + 8}" height="${n(14.2 * u)}" fill="#8496a0"/>` +
			line(
				`M-4 ${n(way)}H${w + 4}`,
				'#f3f6e6',
				1.6 * u,
				`stroke-linecap="butt" stroke-dasharray="${n(11 * u)} ${n(10 * u)}"`
			);
		const front =
			fill(
				L.under((x) => way + 15 * u + meadow(x), -10, w + 10, h + 10, 4 * u),
				'#2f8558'
			) +
			grass(
				range(Math.ceil(w / (8 * u)), (i) => [i * 8 * u, h + 2 * u, (10 + ((i * 7) % 8)) * u]),
				'#1f6350'
			) +
			poppies(
				range(13, (i) => [
					w * 0.1 + i * 25 * u,
					h - ((i * 5) % 7) * u,
					(9 + ((i * 3) % 5)) * u
				]).filter(([x]) => x < w - 8)
			);
		/** The stretch from `a` to `b` in color; the rest of the land under a veil. */
		const part = (a, b) => {
			const veil = [
				[-10, a],
				[b, w + 10]
			]
				.map(([l, r]) =>
					F.inside(box(l, 0, Math.max(0, r - l), h), fill(hills, '#f6cd5c', 'opacity=".62"'))
				)
				.join('');
			const k = 0.36 * u;
			const x = P.clamp(a + (b - a) * 0.36, a + 48 * u, Math.max(a + 48 * u, b - 48 * u));
			return (
				veil +
				(b - a > 110 * u
					? `<g transform="translate(${n(x - 49.5 * k)} ${n(way + 3 * u - 34 * k)}) scale(${n(k * 1000) / 1000})" color="#10352f">${F.shadow('steady')}${F.rider('steady', 'man', { water: 0.6 })}</g>`
					: '') +
				flag(a, 1, '#ffffff', '#c9d6cf') +
				flag(b, -1, '#e23a2a', '#a92418')
			);
		};
		return { back, front, part };
	};

	/* ---- no routes yet: a crossing, a signpost without names and you ---- */
	const none = (wide, high0) => {
		size(wide, high0);
		const g = h * (w > 500 ? 0.66 : 0.68);
		const near = L.waves(7, [
			[4 * u, 66 * u],
			[2 * u, 25 * u]
		]);
		const [cx, cy] = [w * 0.5, g + 46 * u];
		const arms = [
			L.way([
				[cx, cy, 13 * u],
				[w * 0.33, g + 26 * u, 7 * u],
				[w * 0.2, g + 14 * u, 3.6 * u],
				[w * 0.1, g - 2 * u, 1.8 * u]
			]),
			L.way([
				[cx, cy, 13 * u],
				[w * 0.55, g + 22 * u, 7 * u],
				[w * 0.5, g + 8 * u, 3.4 * u],
				[w * 0.56, g - 5 * u, 1.6 * u]
			]),
			L.way([
				[cx, cy, 13 * u],
				[w * 0.7, g + 32 * u, 8 * u],
				[w * 0.86, g + 22 * u, 5 * u],
				[w * 1.02, g + 13 * u, 3 * u]
			])
		];
		const stem = L.way([
			[cx - 6 * u, h + 20 * u, 40 * u],
			[cx - 2 * u, g + 86 * u, 26 * u],
			[cx, cy, 13 * u],
			[cx, cy - 8 * u, 9 * u]
		]);
		const all = [stem, ...arms];
		/** A wooden signpost; its boards have no names yet. */
		const board = (x, y, dir, wide, tone) => {
			const [a, b] = [x - dir * 6, x + dir * wide];
			return (
				fill(
					`M${n(a)} ${n(y - 6)}H${n(b)}L${n(b + dir * 8)} ${n(y)}L${n(b)} ${n(y + 6)}H${n(a)}z`,
					tone[0]
				) +
				fill(`M${n(a)} ${n(y + 2.6)}H${n(b + dir * 4.4)}L${n(b)} ${n(y + 6)}H${n(a)}z`, tone[1]) +
				line(`M${n(a + dir * 3)} ${n(y - 3.4)}H${n(b - dir * 3)}`, '#fff', 1.1, 'opacity=".45"') +
				F.dot([x - dir * 1, y - 1], 1, '#5b3a22') +
				line(
					`M${n(x + dir * 12)} ${n(y)}H${n(b - dir * 6)}`,
					tone[2],
					2.2,
					'stroke-dasharray="5 4.500"'
				)
			);
		};
		const post =
			`<ellipse cx="6" cy="1" rx="20" ry="3.4" fill="#10352f" opacity=".3"/>` +
			fill(box(-3.4, -104, 6.8, 105), '#8a5a34') +
			fill(box(0.8, -104, 2.6, 105), '#6b4226') +
			fill('M-4.600 -103L0 -109L4.600 -103z', '#6b4226') +
			line('M-1.600 -96V-60M-2 -40V-8', '#b07f4c', 0.9) +
			board(0, -92, -1, 42, ['#fff6dc', '#ecd9a8', '#c9a24a']) +
			board(0, -74, 1, 50, ['#fff6dc', '#ecd9a8', '#c9a24a']) +
			board(0, -56, -1, 34, ['#f0533f', '#c93a2c', '#ffd0c4']) +
			grass(
				[
					[-7, 1.5, 12],
					[6, 1.5, 10],
					[0, 2, 8]
				],
				'#2f7f59'
			);
		/** Whether a thing of size r keeps clear of every road. */
		const free = (x, y, r) =>
			all.every((road) =>
				road.every((p) => Math.abs(p.x - x) > r + p.w || Math.abs(p.y - y) > 7 * u)
			);
		const roll = dice(14);
		const k = 0.86 * u;
		const [px, py] = [w * 0.24, h - 27 * u];
		return (
			heaven(0.76, w > 500 ? 0.26 : 0.3) +
			distance(g - 16 * u) +
			land((x) => g + near(x), '#5caa62') +
			land((x) => g + 24 * u + near(x + 90), '#3f925c') +
			land((x) => g + 66 * u + near(x + 40), '#2c7a57') +
			L.tufts(
				(x) => g + 4 * u + near(x),
				0,
				w,
				h - g,
				90,
				12,
				'#86c971',
				1 * u,
				(x, y) => free(x, y, 8 * u)
			) +
			all
				.map((road) =>
					fill(
						L.ribbon(
							road.map((p) => ({ ...p, y: p.y + 1.8 * u })),
							1.12,
							0.5
						),
						'#256b4f'
					)
				)
				.join('') +
			[...all]
				.reverse()
				.map((road) => fill(L.ribbon(road, 1.05, 0.5), '#fff6dc'))
				.join('') +
			[...all]
				.reverse()
				.map((road) => fill(L.ribbon(road, 0.94, 0.5), '#ecd9a8'))
				.join('') +
			[...arms, stem.slice(0, 40)].map((road) => fill(L.dashes(road, 3), '#fffaf0')).join('') +
			group(w * 0.2, g + 5 * u, 0.7 * u, L.house('#fff3df', '#ead3ab', '#c9503c', '#5b3a3a')) +
			group(w * 0.27, g + 7 * u, 0.62 * u, L.house('#f7e2bd', '#ddc08e', '#9c3b30', '#5b3a3a')) +
			trees(
				range(16, () => [roll() * w, g + (6 + roll() * 34) * u, (17 + roll() * 12) * u])
					.filter(([x, y, s]) => free(x, y, s * 0.3 + 3 * u) && Math.abs(x - w * 0.23) > 26 * u)
					.sort((a, b) => a[1] - b[1]),
				'#1f6350',
				'#3f8f5f',
				'#184a41'
			) +
			group(w * 0.055, g + 58 * u, 0.98 * u, P.cow('#8a5a3c')) +
			group(w * 0.945, g + 66 * u, 1.02 * u, P.cow('#4a3a34')) +
			group(w * 0.735, g + 92 * u + (w > 500 ? 40 * u : 0), 1.12 * u, post) +
			`<g transform="translate(${n(px)} ${n(py - 34 * k)}) scale(${n(k * 100) / 100})" color="#10352f">${F.shadow('wait')}${F.rider('wait', 'man', { water: 0.8 })}</g>` +
			grass(
				range(Math.ceil(w / (8 * u)), (i) => [
					i * 8 * u,
					h + 1 * u,
					(9 + ((i * 7) % 8)) * u
				]).filter(([x]) => Math.abs(x - cx + 8 * u) > 52 * u),
				'#1f6350'
			) +
			poppies(
				range(9, (i) => [w * 0.64 + i * 15 * u, h - ((i * 5) % 9) * u, (10 + ((i * 3) % 5)) * u])
			)
		);
	};
	return { land: land2, none };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now || !/^routes/.test(A.page)) return;
	const old = A.one('.land svg');
	const [, , w, h] = old.getAttribute('viewBox').split(' ').map(Number);
	if (A.page !== 'routes') {
		A.replace(old, w, h, ROUTES.none(w, h));
		return;
	}
	const list = A.points(A.one('.ground', old).getAttribute('d')).filter(([, y]) => y < h - 0.5);
	const [x0, x1] = [list[0][0], list[list.length - 1][0]];
	const land = ROUTES.land({ w, h, list, way: A.box(A.one('.cut'), old).y + 24 });
	const scene = A.replace(old, w, h, `${land.back}<g class="part"></g>${land.front}`);
	const [from, to] = A.all('.cut input');
	/** The part between the handles stays clear; you ride in it. */
	const part = () => {
		const at = (input) => x0 + ((x1 - x0) * Number(input.value)) / Number(input.max);
		A.one('.part', scene).innerHTML = land.part(at(from), at(to));
	};
	part();
	from.addEventListener('input', () => {
		if (+from.value > +to.value - 20) from.value = +to.value - 20;
		part();
	});
	to.addEventListener('input', () => {
		if (+to.value < +from.value + 20) to.value = +from.value + 20;
		part();
	});
	A.css('.cut::before{opacity:0!important}');
})();
