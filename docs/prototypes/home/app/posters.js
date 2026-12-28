// SPDX-License-Identifier: Apache-2.0
// The nine goals as posters: who you will be on the day, and where. Each is drawn for the shape it
// gets: a wide tile on a phone, a tall strip on a computer, a small tile in an opened goal.
globalThis.POSTERS = (() => {
	const { fill, line, n, dice } = D;
	const { leaf, inside, dot, ring } = F;
	const { circle, box, poly, group, range, cloud, birds, pines, grass, trees, bunting } = P;

	/** The shape of a poster: tall, wide or small, with the place of the person in it. */
	const form = (w, h) => {
		const tall = h > w * 2;
		const small = !tall && w < 130;
		const top = tall ? 108 : small ? 38 : 58;
		return { w, h, tall, small, top };
	};
	/** A drawing in centimetres, moved to its place on the poster. */
	const scene = (move, art) => `<g transform="${move}">${art}</g>`;

	/* ---- your route: a map with a red line and a pin ---- */
	const route = (f) => {
		const { w, h, tall, small } = f;
		const m = tall
			? { x: 7, y: 152, w: w - 14, h: h - 176, folds: 5 }
			: {
					x: small ? 5 : 9,
					y: small ? 40 : 62,
					w: w - (small ? 10 : 18),
					h: h - (small ? 46 : 70),
					folds: 4
				};
		const z = small ? 3 : 5;
		/** How far this fold of the map stands forward. */
		const edge = (i) => (i % 2 ? z : 0);
		const panels = range(m.folds, (i) => {
			const [a, b] = [i / m.folds, (i + 1) / m.folds];
			return tall
				? poly([
						[m.x + edge(i), m.y + m.h * a],
						[m.x + m.w - z + edge(i), m.y + m.h * a],
						[m.x + m.w - z + edge(i + 1), m.y + m.h * b],
						[m.x + edge(i + 1), m.y + m.h * b]
					])
				: poly([
						[m.x + m.w * a, m.y + edge(i)],
						[m.x + m.w * b, m.y + edge(i + 1)],
						[m.x + m.w * b, m.y + m.h - z + edge(i + 1)],
						[m.x + m.w * a, m.y + m.h - z + edge(i)]
					]);
		});
		/** From a share of the map's width to the poster. */
		const X = (u) => m.x + m.w * u;
		/** From a share of the map's height to the poster. */
		const Y = (u) => m.y + m.h * u;
		const s = small ? 0.62 : tall ? 1 : 0.92;
		const pts = tall
			? [
					[0.3, 0.93],
					[0.62, 0.86],
					[0.76, 0.74],
					[0.46, 0.66],
					[0.22, 0.56],
					[0.42, 0.45],
					[0.72, 0.4],
					[0.66, 0.27],
					[0.44, 0.17]
				]
			: [
					[0.07, 0.74],
					[0.2, 0.52],
					[0.33, 0.62],
					[0.45, 0.82],
					[0.6, 0.7],
					[0.64, 0.42],
					[0.76, 0.3],
					[0.87, 0.46]
				];
		const way =
			D.fill &&
			`M${D.at([X(pts[0][0]), Y(pts[0][1])])}${F.flow(pts.map(([a, b]) => [X(a), Y(b)]))}`;
		const [ex, ey] = [X(pts[pts.length - 1][0]), Y(pts[pts.length - 1][1])];
		const [sx, sy] = [X(pts[0][0]), Y(pts[0][1])];
		const roll = dice(4);
		const river = tall
			? `M${n(X(-0.05))} ${n(Y(0.36))}C${n(X(0.3))} ${n(Y(0.3))} ${n(X(0.2))} ${n(Y(0.5))} ${n(X(0.6))} ${n(Y(0.52))}S${n(X(0.8))} ${n(Y(0.62))} ${n(X(1.05))} ${n(Y(0.58))}`
			: `M${n(X(0.36))} ${n(Y(-0.1))}C${n(X(0.3))} ${n(Y(0.3))} ${n(X(0.52))} ${n(Y(0.4))} ${n(X(0.5))} ${n(Y(0.62))}S${n(X(0.68))} ${n(Y(0.9))} ${n(X(0.7))} ${n(Y(1.1))}`;
		const woods = range(tall ? 7 : 6, () => [X(roll()), Y(roll()), (9 + roll() * 9) * s]);
		const hills = range(4, (i) => {
			const [x, y] = tall ? [X(0.86 - i * 0.02), Y(0.14)] : [X(0.9), Y(0.86)];
			return `M${n(x - (10 + i * 9) * s)} ${n(y)}a${n((10 + i * 9) * s)} ${n((6 + i * 6) * s)} 0 1 0 ${n((20 + i * 18) * s)} 0a${n((10 + i * 9) * s)} ${n((6 + i * 6) * s)} 0 1 0 ${n(-(20 + i * 18) * s)} 0`;
		}).join('');
		/** A few roofs of a village on the map. */
		const town = (x, y) =>
			fill(
				range(7, (i) =>
					box(X(x) + ((i * 7) % 15) * s, Y(y) + ((i * 5) % 11) * s, 4 * s, 3.4 * s)
				).join(''),
				'#e58a6f'
			);
		const land =
			fill(box(0, 0, w, h), '#dcebb4') +
			fill(
				woods
					.map(
						([x, y, r]) =>
							circle(x, y, r) +
							circle(x + r, y + r * 0.4, r * 0.7) +
							circle(x - r * 0.9, y + r * 0.3, r * 0.6)
					)
					.join(''),
				'#a9d07f'
			) +
			line(hills, '#bdd48f', 0.9) +
			line(river, '#7cc4ea', 8 * s) +
			line(river, '#a6dcf6', 4.4 * s) +
			line(
				tall
					? `M${n(X(0.1))} ${n(Y(0))}L${n(X(0.34))} ${n(Y(0.3))}L${n(X(0.12))} ${n(Y(0.72))}L${n(X(0.3))} ${n(Y(1))}M${n(X(0))} ${n(Y(0.8))}L${n(X(1))} ${n(Y(0.68))}`
					: `M${n(X(0))} ${n(Y(0.3))}L${n(X(0.28))} ${n(Y(0.2))}L${n(X(0.6))} ${n(Y(0.24))}L${n(X(1))} ${n(Y(0.1))}M${n(X(0.16))} ${n(Y(0))}L${n(X(0.24))} ${n(Y(1))}M${n(X(0.8))} ${n(Y(0))}L${n(X(0.74))} ${n(Y(1))}`,
				'#fffdf2',
				2.6 * s
			) +
			(tall
				? town(0.62, 0.79) + town(0.08, 0.2) + town(0.5, 0.34)
				: town(0.1, 0.18) + town(0.54, 0.16) + town(0.3, 0.8)) +
			line(way, '#ffffff', 7.4 * s) +
			line(way, '#e23a2a', 4.2 * s);
		const whole = panels.join('');
		/** The red pin at the end of the route. */
		const pin = (x, y, k) =>
			group(
				x,
				y,
				k,
				`<ellipse cx="7" cy="0" rx="13" ry="3.600" fill="#17212b" opacity=".25"/>` +
					fill('M0 0C-3 -13 -15 -20 -15 -33A15 15 0 0 1 15 -33C15 -20 3 -13 0 0z', '#e23a2a') +
					fill('M0 0C3 -13 15 -20 15 -33A15 15 0 0 0 5 -47C9 -36 5 -18 0 0z', '#b3271c') +
					dot([0, -33], 6.4, '#fff') +
					line('M-9 -38A10 10 0 0 1 -3 -44', '#ff9d8c', 2.2)
			);
		/** A small rider on the map. */
		const rider = (x, y, k) =>
			`<g transform="translate(${n(x)} ${n(y)}) scale(${k}) translate(-50 -34)" color="#17212b">${F.shadow('steady')}${F.rider('steady', 'man', { water: 0.6 })}</g>`;
		return (
			L.sky(w, h, '#f7c948', '#fbd768', '#f3bb35') +
			(tall
				? /* A compass above the map. */
					group(
						w - 27,
						132,
						0.62,
						ring([0, 0], 22, 3, '#17212b') +
							dot([0, 0], 20.5, '#fff8e2') +
							line('M0 -19v4M0 19v-4M-19 0h4M19 0h-4', '#17212b', 1.5) +
							fill('M0 -15L4 0H-4z', '#e23a2a') +
							fill('M0 15L4 0H-4z', '#17212b')
					)
				: '') +
			`<g transform="rotate(${tall ? -1.5 : -2} ${n(w / 2)} ${n(h / 2)})">` +
			`<g transform="translate(3 5)" opacity=".2">${fill(whole, '#5a3a05')}</g>` +
			inside(whole, land) +
			fill(panels.filter((_, i) => i % 2).join(''), '#17212b', 'opacity=".09"') +
			fill(panels.filter((_, i) => i % 2 === 0).join(''), '#fff', 'opacity=".1"') +
			dot([sx, sy], 5.4 * s, '#fff') +
			dot([sx, sy], 3 * s, '#17212b') +
			pin(ex, ey, tall ? 0.92 : small ? 0.5 : 0.72) +
			`</g>` +
			(tall ? rider(X(0.4), Y(0.655), 0.33) : small ? '' : rider(X(0.46), Y(0.74), 0.25))
		);
	};

	/* ---- gran fondo: a bunch on a climb between towers of rock ---- */
	const fondo = (f) => {
		const { w, h, tall, small, top } = f;
		const k = tall ? 0.6 : small ? 0.36 : 0.385;
		const { v, move, tilt } = L.view(w, h, {
			k,
			left: tall ? 5 : w - 166 * k - (small ? 8 : 6),
			low: tall ? h * 0.74 : h - (small ? 12 : 13),
			top,
			peak: tall ? 176 : small ? 44 : 32,
			slope: 7,
			calm: !tall,
			steps: tall
				? [
						[8, 0.5],
						[16, 0.96],
						[6, 0.5]
					]
				: small
					? [
							[26, 0.42],
							[16, 0.9],
							[7, 0.5],
							[18, 1],
							[6, 0.5]
						]
					: [
							[40, 0.4],
							[13, 0.84],
							[6, 0.5],
							[19, 1],
							[4, 0.5]
						]
		});
		const p = P.SCENES.hard(v);
		/** Another rider of the bunch, some way behind or ahead. */
		const mate = (x, who, pose) =>
			`<g transform="translate(${x} ${n(v.rise(49.5 + x))})"><g transform="${tilt}">${F.shadow(pose)}${F.rider(pose, who, { water: 0.6 })}</g></g>`;
		return (
			scene(
				move,
				p.back +
					P.crest(p.stage, p.crest) +
					P.road(v, p.road) +
					`<g color="#2c0f22">${tall ? '' : (small ? '' : mate(-196, 'sky', 'climb')) + mate(small ? -112 : -98, 'rose', 'climb')}${mate(0, 'man', 'climb')}</g>` +
					p.front(tall ? 56 : 48)
			) +
			(tall
				? hairpin(
						f,
						'rose',
						{
							edge: '#6b2440',
							top: '#b67a7c',
							low: '#9b616b',
							line: '#ffe6b8',
							near: '#3a162b',
							far: '#2a0c20'
						},
						['#2c0f22', '#45192f']
					)
				: '')
		);
	};

	/** The road one bend lower, with someone who still has to pass the hairpin. */
	const hairpin = (f, who, tones, wood, more = {}) => {
		const { w, h } = f;
		const { v, move, tilt } = L.view(w, h, {
			k: 0.62,
			left: 2,
			low: h - 18,
			top: h - 120,
			slope: 8,
			steps: [[1, 1]]
		});
		return `<g transform="translate(${w} 0) scale(-1 1)">${scene(
			move,
			pines(
				[
					[v.x0 + 16, 22, 88],
					[v.x0 + 44, 14, 64],
					[v.x1 - 12, 0, 70]
				],
				wood[0],
				wood[1]
			) +
				P.road(v, tones) +
				`<g color="#1d0818"><g transform="${tilt}">${F.shadow('climb')}${F.rider('climb', who, { water: 0.4, ...more })}</g></g>`
		)}</g>`;
	};

	/* ---- a hundred kilometres: the flat land, a mill and the sign ---- */
	const century = (f) => {
		const { w, h, tall, small, top } = f;
		const k = tall ? 0.6 : small ? 0.36 : 0.4;
		const left = tall ? 4 : small ? w - 166 * k - 6 : w - 166 * k - 34;
		const { v, move } = L.view(w, h, {
			k,
			left,
			low: tall ? h * 0.74 : h - 12,
			top,
			peak: tall ? 150 : 30,
			calm: !tall,
			steps: [[60, 0.45]]
		});
		const p = P.SCENES.easy(v);
		/** The road sign with 100 on it. */
		const sign = (x, y, s) =>
			group(
				x,
				y,
				s,
				line('M0 0V-40', '#e6edeb', 3.4) +
					line('M1 0V-40', '#a5b5b1', 1.3) +
					fill(
						'M-19 -76H19Q23 -76 23 -72V-52Q23 -48 19 -48H-19Q-23 -48 -23 -52V-72Q-23 -76 -19 -76z',
						'#ffffff'
					) +
					fill(
						'M-18 -73.500H18Q20.500 -73.500 20.500 -71V-53Q20.500 -50.500 18 -50.500H-18Q-20.500 -50.500 -20.500 -53V-71Q-20.500 -73.500 -18 -73.500z',
						'#1b5fae'
					) +
					`<text x="0" y="-55.500" text-anchor="middle" font-size="19" font-weight="800" fill="#fff">100</text>`
			);
		return scene(
			move,
			p.back +
				group(
					tall ? 22 : -88,
					tall ? -92 : -34,
					tall ? 1.7 : 0.95,
					P.mill('#b9683f', '#6b3a2a', '#fffaf0', 24)
				) +
				P.road(v, p.road) +
				(tall ? '' : small ? '' : sign(158, 27, 0.98)) +
				`<g color="#0d3338">${F.shadow('steady')}${F.rider('steady', 'woman', { water: 0.7 })}</g>` +
				p.front(tall ? 74 : 50) +
				(tall
					? sign(112, 88, 1.05) +
						group(-2, 128, 1.9, P.cow()) +
						P.poppies(range(9, (i) => [-26 + i * 19, 176 + ((i * 7) % 13), 24 + ((i * 5) % 12)])) +
						grass(
							range(24, (i) => [-32 + i * 8, 178, 22 + ((i * 7) % 11)]),
							'#1c5a41'
						)
					: '')
		);
	};

	/* ---- holiday rides: a packed bike at the sea ---- */
	const holiday = (f) => {
		const { w, h, tall, small } = f;
		const sea = tall ? h * 0.44 : h * (small ? 0.52 : 0.5);
		const sand = tall ? h * 0.62 : h * 0.74;
		const [sx, sr] = [w * (tall ? 0.55 : 0.7), tall ? 40 : small ? 18 : 24];
		const roll = dice(6);
		const glints = range(tall ? 9 : 6, (i) => {
			const y = sea + 5 + i * (tall ? 9.5 : 5);
			const half = sr * (0.95 - i * 0.075) * (0.75 + roll() * 0.35);
			return y < sand ? `M${n(sx - half)} ${n(y)}H${n(sx + half * 0.86)}` : '';
		}).join('');
		const k = tall ? 0.52 : small ? 0.33 : 0.37;
		const low = tall ? h * 0.83 : h - 9;
		/** A parasol in the sand. */
		const parasol = (x, y, s) =>
			group(
				x,
				y,
				s,
				`<g transform="rotate(12)">${
					line('M0 0V-66', '#fff6ea', 3) +
					fill(
						'M-34 -60C-30 -86 30 -86 34 -60C28 -63 23 -63 17 -60C11 -63 6 -63 0 -60C-6 -63 -11 -63 -17 -60C-23 -63 -28 -63 -34 -60z',
						'#e8483f'
					) +
					fill(
						'M-17 -60C-16 -72 -9 -79 0 -79.500C-4 -76 -5 -68 0 -60C-6 -63 -11 -63 -17 -60zM17 -60C16 -72 9 -79 0 -79.500C10 -80 30 -78 34 -60C28 -63 23 -63 17 -60z',
						'#fff6ea'
					) +
					fill(
						'M17 -60C18 -70 14 -77 4 -79.500C22 -80 32 -72 34 -60C28 -63 23 -63 17 -60z',
						'#7a2140',
						'opacity=".16"'
					) +
					line('M0 -79.500V-83', '#fff6ea', 2.4)
				}</g>` + `<ellipse cx="4" cy="0" rx="24" ry="4" fill="#7a2c3e" opacity=".16"/>`
			);
		/** A sailing boat. */
		const boat = (x, y, s) =>
			group(
				x,
				y,
				s,
				fill('M-14 -4H15L10 3H-10z', '#fff6ea') +
					fill('M-12 -1H13L10 3H-10z', '#e8483f') +
					line('M0 -4V-38', '#7a2c3e', 1.2) +
					fill('M1.500 -37C12 -26 14 -14 13 -7H1.500z', '#fffaf2') +
					fill('M-1.500 -32C-8 -22 -11 -13 -11.500 -7H-1.500z', '#ffd9c2') +
					line('M-18 5h9M4 6h12', '#a6e0ea', 1.2)
			);
		/** An island, with a lighthouse when `light` is true. */
		const isle = (x, y, s, light) =>
			group(
				x,
				y,
				s,
				fill('M-44 0C-36 -14 -22 -16 -12 -22C-2 -27 14 -18 24 -12C32 -8 40 -4 46 0z', '#176b80') +
					fill('M-12 -22C-2 -27 14 -18 24 -12C32 -8 40 -4 46 0H6C4 -8 -4 -14 -12 -22z', '#0f5163') +
					(light
						? fill('M-9 -22L-7.500 -46H-1.500L0 -22z', '#fff6ea') +
							fill(
								'M-8.600 -28H-.400L-.800 -34H-8.200zM-7.900 -40H-1.100L-1.500 -46H-7.500z',
								'#e8483f'
							) +
							fill('M-8.500 -46H-.500V-52H-8.500z', '#ffe27a') +
							fill('M-10 -52L-4.500 -57L1 -52z', '#7a2c3e')
						: '')
			);
		/* A palm in the evening light. */
		const palm = (x, y, s) =>
			group(
				x,
				y,
				s,
				fill('M-4 0C0 -40 4 -80 14 -116H19C12 -80 8 -40 6 0z', '#8a4a44') +
					line(
						range(9, (i) => `M${n(-2 + i * 1.7)} ${-10 - i * 11.5}l6 -2`).join(''),
						'#6a3038',
						1.3
					) +
					fill(
						[
							[-46, -14],
							[-38, 14],
							[-14, 32],
							[44, -8],
							[40, 18],
							[12, 34],
							[-20, -34],
							[24, -32]
						]
							.map(([dx, dy]) =>
								leaf([16, -116], [16 + dx * 0.5, -124 + dy * 0.2 - 10], [16 + dx, -112 + dy], 8)
							)
							.join(''),
						'#1b6b5a'
					) +
					fill(
						[
							[-42, -8],
							[40, 0],
							[-22, 24]
						]
							.map(([dx, dy]) =>
								leaf([16, -116], [16 + dx * 0.5, -126 + dy * 0.2 - 8], [16 + dx, -114 + dy], 3)
							)
							.join(''),
						'#3f9c7c'
					) +
					fill(circle(11, -112, 4) + circle(19, -110, 4) + circle(15, -106, 4), '#7a2c3e')
			);
		return (
			L.sky(w, h, '#ffb3a1', '#ffc9a6', '#ffe6bd') +
			L.sun(sx, sea - sr * 0.28, sr, '#ffe27a', '#fff0b8') +
			(tall
				? cloud(w * 0.05, 150, 0.9, '#ffe3d6', '#ffd0bd') + cloud(w * 0.5, 118, 0.7, '#ffe3d6')
				: cloud(w * 0.76, small ? 30 : 24, small ? 0.5 : 0.7, '#ffe3d6')) +
			birds(
				tall
					? [
							[w * 0.2, sea - sr - 8],
							[w * 0.29, sea - sr - 13]
						]
					: [
							[w * 0.46, sea - 9],
							[w * 0.52, sea - 12]
						],
				'#a4475a',
				tall ? 1 : 0.8
			) +
			isle(tall ? w * 0.1 : w * 0.16, sea + 0.5, tall ? 0.9 : small ? 0.42 : 0.58, tall) +
			fill(box(-10, sea, w + 20, h - sea), '#1f8fa8') +
			fill(box(-10, sea, w + 20, 3), '#4fb3c6') +
			line(glints, '#ffe27a', tall ? 3 : 1.9) +
			line(
				range(
					tall ? 16 : 10,
					() => `M${n(roll() * w)} ${n(sea + 5 + roll() * (sand - sea - 8))}q3 -2 6 0`
				).join(''),
				'#6cc3d2',
				1
			) +
			boat(tall ? w * 0.8 : w * 0.42, sea + (tall ? 26 : 9), tall ? 0.86 : small ? 0.36 : 0.5) +
			/* The beach, with foam where the water ends. */
			fill(
				`M-10 ${n(sand)}C${n(w * 0.25)} ${n(sand - 7)} ${n(w * 0.5)} ${n(sand + 6)} ${n(w * 0.74)} ${n(sand)}S${n(w + 10)} ${n(sand + 3)} ${n(w + 10)} ${n(sand + 3)}V${h + 10}H-10z`,
				'#e8fbfb'
			) +
			fill(
				`M-10 ${n(sand + 3)}C${n(w * 0.25)} ${n(sand - 3)} ${n(w * 0.5)} ${n(sand + 10)} ${n(w * 0.74)} ${n(sand + 4)}S${n(w + 10)} ${n(sand + 7)} ${n(w + 10)} ${n(sand + 7)}V${h + 10}H-10z`,
				'#f7dcae'
			) +
			line(
				range(
					tall ? 34 : 18,
					() => `M${n(roll() * w)} ${n(sand + 14 + roll() * (h - sand - 16))}h${n(1 + roll() * 3)}`
				).join(''),
				'#e3b98a',
				1.1
			) +
			(tall
				? parasol(w * 0.2, h * 0.7, 0.86) +
					fill(
						poly([
							[w * 0.34, h * 0.705],
							[w * 0.66, h * 0.7],
							[w * 0.74, h * 0.735],
							[w * 0.36, h * 0.742]
						]),
						'#3f8fd6'
					) +
					line(
						`M${n(w * 0.43)} ${n(h * 0.704)}L${n(w * 0.47)} ${n(h * 0.74)}M${n(w * 0.55)} ${n(h * 0.702)}L${n(w * 0.62)} ${n(h * 0.737)}`,
						'#fff',
						2.2
					) +
					palm(w * 0.84, h * 0.93, 1.5) +
					fill(box(-10, h * 0.845, w + 20, h * 0.2), '#a4475a') +
					fill(box(-10, h * 0.845, w + 20, 4), '#d9826f') +
					line(
						range(6, (i) => `M${-12 + i * 26} ${n(h * 0.853)}L${-26 + i * 30} ${h}`).join(''),
						'#7a2c3e',
						1.2
					)
				: parasol(small ? w * 0.86 : w * 0.16, h - (small ? 16 : 8), small ? 0.34 : 0.62)) +
			`<g transform="translate(${n(tall ? w / 2 : small ? w * 0.42 : w * 0.66)} ${n(low)}) scale(${k}) translate(-46 -34)"><ellipse cx="50" cy="34.500" rx="82" ry="4" fill="#7a2c3e" opacity=".2"/>${B.packed('man')}</g>`
		);
	};

	/* ---- a stage race in the mountains: the leader on the hairpins ---- */
	const mountain = (f) => {
		const { w, h, tall, small, top } = f;
		const base = tall ? h * 0.62 : h * 0.86;
		const [px, py] = tall ? [w * 0.6, 150] : [w * 0.72, small ? 34 : 22];
		const tones = ['#a9c6ef', '#8fb2e4', '#5c86c4', '#47709f'.replace('9f', 'b0')];
		const snow = ['#ffffff', '#cfe0f7'];
		const k = tall ? 0.58 : small ? 0.35 : 0.38;
		const low = tall ? h * 0.76 : h - 12;
		const { v, move, tilt } = L.view(w, h, {
			k,
			left: tall ? 7 : w - 166 * k - 6,
			low,
			top,
			slope: 7,
			steps: [[1, 1]]
		});
		const roll = dice(14);
		/** The ridge that the road climbs to. */
		const ledge = (x) =>
			base -
			(tall ? 34 : 18) +
			Math.sin(x / (tall ? 26 : 34) + 1) * (tall ? 10 : 5) -
			x * (tall ? 0.1 : 0.06);
		/* Switchbacks up to the ridge, narrower the higher they get. */
		const bends = [
			[-0.05, 11, 2.7],
			[0.4, 5, 2.5],
			[0.475, 1, 2.3],
			[0.4, -2.6, 2.1],
			[0.17, -5.6, 1.8],
			[0.115, -8.6, 1.6],
			[0.18, -11, 1.45],
			[0.35, -13.8, 1.2],
			[0.395, -16, 1.05],
			[0.34, -18, 0.9],
			[0.27, -20, 0.7]
		];
		const s = tall ? 1 : small ? 0.55 : 0.7;
		return (
			L.sky(w, h, '#2456a6', '#4a7cc6', '#a9c8f0') +
			fill(
				range(tall ? 12 : 7, (i) =>
					circle(
						(tall ? 0 : w * 0.66) + roll() * w * (tall ? 1 : 0.34),
						(tall ? 122 : 6) + ((i * 17) % (tall ? 60 : 30)),
						0.7
					)
				).join(''),
				'#fff',
				'opacity=".7"'
			) +
			L.peak({
				x: w * (tall ? 0.06 : 0.02),
				y: py + (tall ? 70 : small ? 26 : 64),
				base,
				left: w * 0.5,
				right: w * (tall ? 0.7 : 0.34),
				seed: 4,
				tones: ['#8fb2e4', '#7ba2da', '#5480bf', '#4470b0'],
				snow,
				cap: 0.3
			}) +
			(tall
				? ''
				: L.peak({
						x: w * 0.44,
						y: py + (small ? 32 : 56),
						base,
						left: w * 0.3,
						right: w * 0.26,
						seed: 17,
						tones: ['#8fb2e4', '#7ba2da', '#5480bf', '#4470b0'],
						snow,
						cap: 0.3
					})) +
			L.peak({
				x: px,
				y: py,
				base,
				left: w * (tall ? 0.66 : 0.34),
				right: w * (tall ? 0.7 : 0.38),
				seed: 8,
				tones,
				snow,
				cap: 0.4
			}) +
			(tall ? cloud(-8, py + 96, 1.1, '#dfeafb') : '') +
			cloud(tall ? w * 0.62 : w * 0.8, py + (tall ? 150 : 58), tall ? 1 : 0.6, '#dfeafb') +
			fill(L.under(ledge, -10, w + 10, h + 10), '#2b5596') +
			line(L.along(ledge, -10, w + 10), '#6f97cf', 1.4) +
			(tall
				? /* A cable car over the valley. */
					line(`M-10 ${n(base - 96)}L${w + 10} ${n(base - 176)}`, '#dfeafb', 1) +
					group(
						w * 0.3,
						base - 119,
						0.9,
						line('M0 0V9', '#dfeafb', 1.6) +
							fill(
								'M-13 9H13Q15 9 15 12V27Q15 31 11 31H-11Q-15 31 -15 27V12Q-15 9 -13 9z',
								'#f0533f'
							) +
							fill('M4 9H13Q15 9 15 12V27Q15 31 11 31H4z', '#c93a2c') +
							fill(box(-12, 13, 7, 8) + box(-3.5, 13, 7, 8) + box(5, 13, 7, 8), '#fff2c4')
					)
				: ((road) =>
						fill(
							L.ribbon(
								road.map((p) => ({ ...p, y: p.y + 1.4 * s })),
								1.5,
								0.5
							),
							'#17386f'
						) +
						fill(L.ribbon(road, 1.3, 0.5), '#dfeafb') +
						fill(L.ribbon(road, 1, 0.5), '#7f97bd') +
						fill(L.dashes(road, 2), '#ffd34d'))(
						L.way(
							bends.map(([x, y, half]) => [
								w * x,
								base + y * (small ? 0.7 : 1),
								half * (small ? 0.66 : 1)
							]),
							90
						)
					)) +
			pines(
				range(tall ? 26 : 22, () => {
					const x = roll() * w;
					return [x, ledge(x) + 6 + roll() * (tall ? 60 : 20), (13 + roll() * 9) * s];
				})
					.filter(
						([x, y]) =>
							y < low - 4 &&
							!(tall
								? Math.abs(y - base) < 30 && x > w * 0.12 && x < w * 0.9
								: x < w * 0.52 && x > w * 0.12)
					)
					.sort((a, b) => a[1] - b[1]),
				'#1b3f78',
				'#2f5c9f'
			) +
			group(
				tall ? w * 0.86 : w * 0.62,
				tall ? base + 26 : base + 1,
				tall ? 0.6 : small ? 0.34 : 0.44,
				L.chalet('#7a4a5a', '#142e58', '#c9d8ee', '#ffe08a')
			) +
			scene(
				move,
				P.band(v, 18, '#1b3a6d') +
					P.road(v, {
						edge: '#234a86',
						top: '#7f97bd',
						low: '#6880a8',
						line: '#ffd34d',
						near: '#142e58',
						far: '#0e2347'
					}) +
					`<g color="#071633"><g transform="${tilt}">${F.shadow('climb')}${F.rider('climb', 'gold', { number: true, water: 0.4 })}</g></g>` +
					grass(
						P.spread(v, 9, 17, (x, r) => [x, P.on(v, x, tall ? 56 : 50), 9 + r() * 9]),
						'#0b1d3d'
					)
			) +
			(tall
				? hairpin(
						f,
						'sky',
						{
							edge: '#234a86',
							top: '#7f97bd',
							low: '#6880a8',
							line: '#ffd34d',
							near: '#0e2347',
							far: '#0a1a38'
						},
						['#0b1d3d', '#17386f'],
						{ number: true }
					)
				: '')
		);
	};

	/* ---- half marathon: over the bridge into the city ---- */
	const tower = (x, y, tw, th, color, side, glass, cap = '') => {
		const cols = Math.max(2, Math.round(tw / 6));
		const rows = Math.max(2, Math.floor((th - 8) / 8));
		return (
			fill(box(x, y - th, tw, th), color) +
			fill(box(x + tw * 0.7, y - th, tw * 0.3, th), side) +
			fill(
				range(rows, (r) =>
					range(cols, (c) =>
						(r * 3 + c * 5) % 7
							? box(x + (tw * (c + 0.5)) / cols - 1.1, y - th + 5 + r * 8, 2.2, 3.6)
							: ''
					).join('')
				).join(''),
				glass
			) +
			(cap === 'point'
				? fill(
						poly([
							[x, y - th],
							[x + tw / 2, y - th - tw * 0.9],
							[x + tw, y - th]
						]),
						side
					) + line(`M${n(x + tw / 2)} ${n(y - th - tw * 0.9)}v-7`, side, 1)
				: cap === 'dome'
					? fill(
							`M${n(x)} ${n(y - th)}A${n(tw / 2)} ${n(tw / 2)} 0 0 1 ${n(x + tw)} ${n(y - th)}z`,
							side
						) + line(`M${n(x + tw / 2)} ${n(y - th - tw / 2)}v-6`, side, 1.2)
					: cap === 'mast'
						? line(`M${n(x + tw / 2)} ${n(y - th)}v-12`, side, 1.2)
						: '')
		);
	};
	/** Half marathon: over the old bridge into the city. */
	const half = (f) => {
		const { w, h, tall, small } = f;
		const deck = tall ? h * 0.72 : h - (small ? 20 : 24);
		const k = tall ? 0.62 : small ? 0.36 : 0.41;
		const s = tall ? 1.25 : small ? 0.72 : 1;
		const roll = dice(11);
		/** One row of houses and towers. */
		const row = (seed, base, size, colors, caps) => {
			const r = dice(seed);
			let art = '';
			for (let x = -6; x < w + 6;) {
				const tw = (11 + r() * 9) * s;
				art += tower(
					x,
					base,
					tw,
					(size + r() * size * 0.9) * s,
					colors[0],
					colors[1],
					colors[2],
					caps[Math.floor(r() * caps.length)]
				);
				x += tw + r() * 3;
			}
			return art;
		};
		const span = tall ? w * 0.86 : 62 * s;
		const arches = range(Math.ceil(w / span) + 2, (i) => {
			const x = (tall ? -w * 0.36 : -span * 0.55) + i * span;
			const [a, b, r] = [x + span * 0.1, x + span * 0.9, span * 0.4];
			return `M${n(a)} ${n(h + 20)}V${n(deck + 9 * s + r * 0.86)}A${n(r)} ${n(r * 0.86)} 0 0 1 ${n(b)} ${n(deck + 9 * s + r * 0.86)}V${n(h + 20)}z`;
		}).join('');
		const water = tall ? h * 0.9 : h - 4;
		return (
			L.sky(w, h, '#bfe5d6', '#d9f1e6', '#f4fbf4') +
			L.sun(
				tall ? w * 0.72 : w * 0.84,
				tall ? 176 : small ? 50 : 46,
				tall ? 26 : small ? 9 : 14,
				'#ffffff',
				'#ffffff'
			) +
			(tall ? cloud(w * 0.04, 206, 0.9, '#f4fbf8') : '') +
			(tall
				? birds(
						[
							[w * 0.3, 150],
							[w * 0.36, 144]
						],
						'#3f9482'
					)
				: '') +
			row(
				3,
				deck + 6,
				tall ? 62 : 26,
				['#a5d9c8', '#8fcab7', '#d9f1e6'],
				['', 'point', '', 'mast', 'dome']
			) +
			row(
				9,
				deck + 6,
				tall ? 34 : 15,
				['#7cc3ae', '#5fb09a', '#c4e9dc'],
				['', 'point', 'dome', '']
			) +
			trees(
				range(tall ? 5 : 9, (i) => [i * (w / (tall ? 4 : 8)), deck + 6, (15 + roll() * 6) * s]),
				'#3d9481',
				'#58ad99',
				'#2b8478'
			) +
			/* The bridge: a wall with arches, and the river under it. */
			fill(box(-10, deck, w + 20, h - deck + 10), '#3d9481') +
			fill(box(-10, water, w + 20, h), '#2b8478') +
			fill(box(-10, deck, w + 20, h - deck + 10), '#f4f1e4') +
			line(
				range(tall ? 9 : 4, (i) => `M-10 ${n(deck + 16 * s + i * 9 * s)}H${w + 10}`).join(''),
				'#e0dac6',
				0.9
			) +
			line(
				range(
					tall ? 40 : 34,
					() =>
						`M${n(roll() * w)} ${n(deck + 16 * s + Math.floor(roll() * (tall ? 9 : 3)) * 9 * s)}v${n(9 * s)}`
				).join(''),
				'#e0dac6',
				0.9
			) +
			fill(arches, '#2f8d7b') +
			inside(
				arches,
				fill(box(-10, water, w + 20, h), '#1f7263') +
					fill(arches, '#0f5a52', `opacity=".35" transform="translate(${n(-6 * s)} ${n(3 * s)})"`) +
					line(
						range(
							tall ? 14 : 8,
							() => `M${n(roll() * w)} ${n(water + 2 + roll() * (h - water))}h${n(6 + roll() * 12)}`
						).join(''),
						'#8fd6c4',
						1.2
					)
			) +
			line(arches, '#cfc7ae', 1.3) +
			(tall
				? group(w * 0.2, water + 7, 1.1, P.duck('#ffffff', '#ffffff')) +
					group(w * 0.88, water + 9, 0.9, P.duck())
				: '') +
			/* The road over it, with lamps and a rail. */
			fill(box(-10, deck - 3 * s, w + 20, 12 * s), '#fffdf4') +
			fill(box(-10, deck + 6 * s, w + 20, 3.4 * s), '#d9d2bc') +
			[tall ? 0.1 : 0.06, 0.94]
				.map((u) =>
					group(
						w * u,
						deck - 2 * s,
						(tall ? 0.72 : 0.52) * (small ? 0.75 : 1),
						line('M0 0V-84', '#0f5a52', 3) +
							fill('M-7 -84H7L5 -98H-5z', '#ffe9a0') +
							fill('M-8 -97L0 -104L8 -97z', '#0f5a52') +
							line('M-6 -84H6', '#0f5a52', 2.4)
					)
				)
				.join('') +
			`<g transform="translate(${n(tall ? w * 0.5 : w * (small ? 0.52 : 0.6))} ${n(deck + 3 * s)}) scale(${k}) translate(-42 -34)" color="#0b443e">${F.runShadow()}${F.runner('woman', { number: true })}</g>` +
			(tall
				? fill(
						L.under((x) => h - 26 + Math.sin(x / 19) * 5, -10, w + 10, h + 10),
						'#0b443e'
					) +
					grass(
						range(16, (i) => [i * 7.4, h - 22 + Math.sin((i * 7.4) / 19) * 5, 12 + ((i * 5) % 8)]),
						'#0b443e'
					)
				: '')
		);
	};

	/* ---- marathon: the last metres through the gate ---- */
	const marathon = (f) => {
		const { w, h, tall, small } = f;
		const road = tall ? h * 0.76 : h - (small ? 12 : 15);
		const s = tall ? 1.3 : small ? 0.72 : 1;
		const k = tall ? 0.64 : small ? 0.36 : 0.41;
		const r0 = dice(21);
		/** One row of the city behind the finish. */
		const city = (base, size, colors, step) => {
			let art = '';
			for (let x = -8; x < w + 8;) {
				const tw = (step + r0() * step * 0.7) * s;
				art += tower(
					x,
					base,
					tw,
					(size + r0() * size) * s,
					colors[0],
					colors[1],
					colors[2],
					['', 'mast', '', 'point'][Math.floor(r0() * 4)]
				);
				x += tw + 1;
			}
			return art;
		};
		/* A gate of six columns with a bronze group on top; the finish hangs in it. */
		const gate = (x, y, g) =>
			group(
				x,
				y,
				g,
				fill(box(-62, -76, 124, 12) + box(-56, -92, 112, 17) + box(-44, -103, 88, 12), '#f6ecd6') +
					fill(box(-62, -66, 124, 3) + box(-56, -78, 112, 2.4) + box(-44, -93, 88, 2), '#d6c3a4') +
					line(range(13, (i) => `M${-50 + i * 8.3} -89v9`).join(''), '#d6c3a4', 2) +
					fill([-60, -39, -18, 6, 27, 48].map((c) => box(c, -64, 12, 64)).join(''), '#f6ecd6') +
					fill([-60, -39, -18, 6, 27, 48].map((c) => box(c + 8, -64, 4, 64)).join(''), '#d6c3a4') +
					fill(
						[-60, -39, -18, 6, 27, 48]
							.map((c) => box(c - 1.5, -5, 15, 5) + box(c - 1.5, -66, 15, 4))
							.join(''),
						'#fff8e6'
					) +
					/* The four horses and the wagon. */
					fill(
						'M-16 -103V-108C-20 -110 -20 -116 -16 -117L-19 -122L-13 -119C-9 -119 -8 -113 -9 -110H-4C-8 -114 -7 -120 -3 -121L-5 -126L1 -122C5 -121 5 -114 4 -110H9C8 -114 10 -118 13 -118L17 -122L16 -116C19 -114 18 -109 16 -108V-103z',
						'#3f8f7a'
					) +
					line('M0 -120V-134', '#3f8f7a', 2.2) +
					fill('M-7 -134C-3 -139 3 -139 7 -134C3 -131 -3 -131 -7 -134z', '#fbb13c')
			);
		const roll = dice(9);
		const bits = range(tall ? 40 : 24, () => {
			const [x, y] = [roll() * w, (tall ? 120 : 26) + roll() * (road - (tall ? 160 : 46))];
			return { x, y, c: Math.floor(roll() * 4), t: Math.round(roll() * 180) };
		}).filter(({ x, y }) => tall || x > w * 0.58 || y > (small ? 42 : 62));
		/** A row of people along the road; some have their arms up. */
		const fansAt = (y, size, seed) => {
			const r = dice(seed);
			let art = '';
			for (let x = -4; x < w + 6; x += (6 + r() * 2.4) * size) {
				const [high, tone] = [
					(15 + r() * 4) * size,
					['#8878d8', '#6a56c8', '#a99bea', '#5a45b0'][Math.floor(r() * 4)]
				];
				const up = r() > 0.62;
				art +=
					fill(
						`M${n(x - 3.3 * size)} ${n(y)}V${n(y - high + 4 * size)}Q${n(x)} ${n(y - high - 1.5 * size)} ${n(x + 3.3 * size)} ${n(y - high + 4 * size)}V${n(y)}z`,
						tone
					) +
					(up
						? line(
								`M${n(x + 2.6 * size)} ${n(y - high + 4 * size)}l${n(2 * size)} ${n(-9 * size)}M${n(x - 2.6 * size)} ${n(y - high + 4 * size)}l${n(-2 * size)} ${n(-9 * size)}`,
								tone,
								1.7 * size
							)
						: '') +
					dot([x, y - high - 2.2 * size], 2.5 * size, r() > 0.4 ? '#f3c9a8' : '#b98563') +
					fill(
						`M${n(x - 2.6 * size)} ${n(y - high - 2 * size)}C${n(x - 3 * size)} ${n(y - high - 6 * size)} ${n(x + 3 * size)} ${n(y - high - 6 * size)} ${n(x + 2.6 * size)} ${n(y - high - 2 * size)}z`,
						['#2c1c63', '#4a3a34', '#7a4f36'][Math.floor(r() * 3)]
					);
			}
			return art;
		};
		const g = tall ? 1.02 : small ? 0.56 : 0.8;
		const gx = tall ? w * 0.5 : w * (small ? 0.54 : 0.715);
		return (
			L.sky(w, h, '#e9e4fb', '#ddd3fa', '#fbeef0') +
			L.sun(
				tall ? w * 0.24 : w * 0.12,
				tall ? 196 : road - (small ? 30 : 38),
				tall ? 22 : small ? 8 : 12,
				'#fbb13c',
				'#ffd98a'
			) +
			city(road - 4, tall ? 70 : 24, ['#cbbff4', '#b8acef', '#efeafd'], 13) +
			city(road - 4, tall ? 40 : 15, ['#a899e6', '#9a8ae0', '#fbd48c'], 11) +
			gate(gx, road + 1, g) +
			/* The banner in the gate. */
			group(
				gx,
				road - 40 * g,
				g,
				fill(box(-62, -13, 124, 13), '#f0533f') +
					fill(range(31, (i) => box(-62 + i * 4, i % 2 ? 0 : 2.4, 4, 2.4)).join(''), '#fff') +
					fill(range(31, (i) => box(-62 + i * 4, i % 2 ? 2.4 : 0, 4, 2.4)).join(''), '#1e1249')
			) +
			fansAt(road - 3 * s, 0.86 * s, 3) +
			fansAt(road + 1 * s, 1 * s, 7) +
			fill(box(-10, road - 1, w + 20, h), '#efeafd') +
			fill(box(-10, road - 1, w + 20, 2), '#fff') +
			fill(box(-10, road + (tall ? 58 : 9), w + 20, h), '#46319d') +
			line(
				range(9, (i) => `M${n(i * w * 0.16 - 6)} ${n(road + (tall ? 26 : 5))}h${n(w * 0.08)}`).join(
					''
				),
				'#c9bdf4',
				tall ? 2.2 : 1.3
			) +
			(tall
				? bunting([-4, 128], [w + 4, 120], 9, ['#f0533f', '#fbb13c', '#6a56c8', '#fff']) +
					fill(box(-10, road + 58, w + 20, 4), '#fbb13c') +
					fansAt(h + 8, 2.1, 31)
				: '') +
			(tall
				? ''
				: `<g transform="translate(${n(small ? w * 0.27 : w * 0.38)} ${n(road + 1)}) scale(${k * 0.94}) translate(-42 -34)" color="#1e1249">${F.runShadow()}${F.runner('woman', { number: true })}</g>`) +
			`<g transform="translate(${n(tall ? w * 0.5 : w * (small ? 0.68 : 0.74))} ${n(road + (tall ? 30 : 4))}) scale(${k}) translate(-42 -34)" color="#1e1249">${F.runShadow()}${F.runner('man', { number: true, up: true })}</g>` +
			bits
				.map(
					({ x, y, c, t }) =>
						`<rect x="${n(x)}" y="${n(y)}" width="${tall ? 3.4 : 2.4}" height="${tall ? 2.4 : 1.7}" rx=".5" transform="rotate(${t} ${n(x)} ${n(y)})" fill="${['#f0533f', '#fbb13c', '#6a56c8', '#1d8388'][c]}"/>`
				)
				.join('')
		);
	};

	/* ---- stage race on trails: up through the forest ---- */
	const trail = (f) => {
		const { w, h, tall, small, top } = f;
		const k = tall ? 0.6 : small ? 0.35 : 0.4;
		const low = tall ? h * 0.76 : h - 13;
		const s = tall ? 1.2 : small ? 0.66 : 0.9;
		const slope = 9;
		const { v, move, tilt } = L.view(w, h, {
			k,
			left: tall ? 18 : w * (small ? 0.4 : 0.56),
			low,
			top,
			slope,
			steps: [[1, 1]]
		});
		const base = tall ? h * 0.6 : h * 0.84;
		const green = ['#bcd88f', '#a8c77c', '#86ad66', '#739b5a'];
		/** A row of pines across the poster. */
		const wood = (y, count, size, seed) => {
			const r = dice(seed);
			return range(count, (i) => [
				((i + r() * 0.8) * w) / (count - 1),
				y + r() * 9 * s,
				(size + r() * size * 0.5) * s
			]).sort((a, b) => a[1] - b[1]);
		};
		const fx = tall ? w * 0.3 : w * 0.34;
		/** A boulder. */
		const rock = (x, y, z) =>
			group(
				x,
				y,
				z,
				fill('M-20 0L-17 -11L-6 -18L8 -16L18 -7L21 0z', '#8f9c86') +
					fill('M-6 -18L8 -16L18 -7L21 0H4L0 -8z', '#6f7d68') +
					fill('M-17 -11L-6 -18L0 -8L-9 -4z', '#b3bfa6') +
					line('M-12 -1l3 -4M8 -1l4 -5', '#5c6a56', 1)
			);
		return (
			L.sky(w, h, '#d7e6a5', '#e6f0c0', '#f7f9e0') +
			L.sun(
				tall ? w * 0.76 : w * 0.88,
				tall ? 160 : small ? 48 : 34,
				tall ? 22 : 11,
				'#fffbe0',
				'#fffbe0'
			) +
			birds(
				[
					[w * 0.62, tall ? 190 : 50],
					[w * 0.68, tall ? 184 : 46]
				],
				'#6b8f4f',
				tall ? 1 : 0.7
			) +
			L.peak({
				x: tall ? w * 0.72 : w * 0.76,
				y: tall ? 206 : small ? 46 : 46,
				base,
				left: w * (tall ? 0.8 : 0.42),
				right: w * 0.6,
				seed: 6,
				tones: ['#cfe3a6', '#bcd88f', '#a0c27c', '#8fb46e'],
				snow: ['#fbfdf0', '#e3edc8'],
				cap: 0.2
			}) +
			L.peak({
				x: fx - (tall ? 4 : 8),
				y: tall ? 236 : small ? 58 : 66,
				base,
				left: w * 0.5,
				right: w * (tall ? 0.6 : 0.34),
				seed: 13,
				tones: green
			}) +
			pines(wood(base + 4, tall ? 9 : 15, tall ? 38 : 24, 5), '#7fab66', '#97bf79') +
			pines(wood(base + (tall ? 24 : 9), tall ? 7 : 11, tall ? 46 : 28, 8), '#5c8f55', '#74a566') +
			scene(
				move,
				P.band(v, 14, '#3c6e43') +
					P.road(v, {
						edge: '#5c8f55',
						top: '#d9c48e',
						low: '#c4ac74',
						line: '#f3e3b2',
						near: '#2a5636',
						far: '#1b3d2a'
					}) +
					line(
						P.spread(
							v,
							13,
							6,
							(x, r) => `M${n(x)} ${n(P.on(v, x, 33 + r() * 6))}l3 -1.500l3 1.500`
						).join(''),
						'#9c8450',
						1.3
					)
			) +
			(tall
				? pines(
						[
							[w * 0.06, low + 14, 128],
							[w * 0.98, low - 6, 146]
						],
						'#2a5636',
						'#3c6e43'
					)
				: pines([[w * 0.98, low - 2, 62 * s]], '#2a5636', '#3c6e43')) +
			rock(tall ? w * 0.9 : w * 0.5, low + (tall ? 20 : 4), tall ? 0.9 : small ? 0.36 : 0.5) +
			scene(
				move,
				/* The way is marked with a sign. */
				(small
					? ''
					: group(
							tall ? 84 : -46,
							tall ? 108 : P.on(v, -46, 27),
							tall ? 1.15 : 0.95,
							line('M0 0V-46', '#8a5a34', 4) +
								fill('M-4 -46H20L27 -40L20 -34H-4z', '#e8553a') +
								line('M3 -40H17M13 -43.500L17 -40L13 -36.500', '#fff', 1.8)
						)) +
					`<g color="#14301f"><g transform="${tilt}">${F.runShadow()}${F.runner('man', { trail: true })}</g></g>` +
					grass(
						P.spread(v, 8, 17, (x, r) => [x, P.on(v, x, tall ? 58 : 49), 9 + r() * 9]),
						'#1b3d2a'
					) +
					(tall
						? pines(
								[
									[v.x0 + 14, 150, 120],
									[v.x0 + 40, 168, 78]
								],
								'#14301f',
								'#1f4a30'
							) +
							group(104, 156, 1.7, P.rabbit()) +
							grass(
								range(22, (i) => [v.x0 + i * 9, 196, 26 + ((i * 7) % 13)]),
								'#14301f'
							) +
							fill(
								range(7, (i) => circle(v.x0 + 60 + i * 17, 172 + ((i * 11) % 14), 2.2)).join(''),
								'#f3e3b2'
							)
						: '')
			)
		);
	};

	/* ---- get fitter: at home on the trainer ---- */
	const fitness = (f) => {
		const { w, h, tall, small } = f;
		const floor = tall ? h * 0.74 : h - (small ? 14 : 17);
		const k = tall ? 0.52 : small ? 0.33 : 0.37;
		const s = tall ? 1 : small ? 0.5 : 0.62;
		const roll = dice(5);
		const [wx, wy, ww, wh] = tall
			? [18, 150, w - 36, 118]
			: small
				? [w * 0.6, 34, 34, 40]
				: [w * 0.66, 16, 48, 58];
		const pane = box(wx, wy, ww, wh);
		return (
			L.sky(w, h, '#ff6f4e', '#ff8160', '#ff9a78') +
			/* A window with the evening outside, and rain that does not matter. */
			fill(box(wx - 4 * s, wy - 4 * s, ww + 8 * s, wh + 8 * s), '#fff0e2') +
			inside(
				pane,
				fill(pane, '#4a4a9c') +
					fill(box(wx, wy + wh * 0.4, ww, wh), '#7a62b4') +
					fill(
						range(9, (i) =>
							box(wx + (i * ww) / 8 - 3, wy + wh * (0.5 + ((i * 5) % 4) * 0.08), ww / 9, wh)
						).join(''),
						'#2f2a66'
					) +
					fill(
						range(16, () => box(wx + roll() * ww, wy + wh * (0.64 + roll() * 0.3), 1.8, 2.2)).join(
							''
						),
						'#ffe08a'
					) +
					line(
						range(
							tall ? 26 : 14,
							() => `M${n(wx + roll() * ww)} ${n(wy + roll() * wh)}l${n(-2 * s)} ${n(7 * s)}`
						).join(''),
						'#b9b4e8',
						0.9
					)
			) +
			line(
				`M${n(wx + ww / 2)} ${n(wy)}V${n(wy + wh)}M${n(wx)} ${n(wy + wh * 0.46)}H${n(wx + ww)}`,
				'#fff0e2',
				3 * s
			) +
			fill(box(wx - 7 * s, wy + wh + 3 * s, ww + 14 * s, 5 * s), '#ffd9c2') +
			(small
				? ''
				: /* A plant on the sill. */
					group(
						wx + ww - 10 * s,
						wy + wh + 3 * s,
						0.72 * s,
						fill('M-9 -13H9L7 0H-7z', '#fff0e2') +
							fill(
								[
									[-13, -14],
									[-7, -24],
									[0, -28],
									[8, -23],
									[13, -13]
								]
									.map(([x, y]) => leaf([0, -12], [x * 0.7, y - 6], [x, y], 4))
									.join(''),
								'#2c8268'
							)
					)) +
			/* The floor and its skirting. */
			fill(box(-10, floor - 7 * s, w + 20, 7 * s), '#fff0e2') +
			fill(box(-10, floor, w + 20, h), '#8f2412') +
			/* Boards that run towards us. */
			fill(
				range(tall ? 8 : 14, (i) => {
					const [a, b] = [(i * 2) / (tall ? 16 : 28), (i * 2 + 1) / (tall ? 16 : 28)];
					/** Where a board of the floor starts, at the wall. */
					const wide2 = (u) => w * (u - 0.5) * 2.2 + w / 2;
					/** Where the same board ends, close to you. */
					const near = (u) => w * (u - 0.5) * 3.6 + w / 2;
					return poly([
						[wide2(a), floor],
						[wide2(b), floor],
						[near(b), h + 2],
						[near(a), h + 2]
					]);
				}).join(''),
				'#9e2c17'
			) +
			(tall
				? group(
						w * 0.5,
						floor + 88,
						1,
						`<ellipse rx="44" ry="13" fill="#ffb59c"/><ellipse rx="37" ry="10" fill="none" stroke="#ff7a58" stroke-width="2"/>`
					) +
					group(w * 0.5, floor + 80, 1.7, F.cat()) +
					line(`M${n(w * 0.5 + 24)} ${n(floor + 58)}h6l-6 7h6`, '#ffd9c2', 1.6)
				: small
					? ''
					: group(w * 0.17, floor + 8, 0.82, F.cat())) +
			(small
				? ''
				: group(tall ? 15 : w * 0.36, floor + (tall ? 8 : 5), tall ? 0.6 : 0.4, B.fan())) +
			`<g transform="translate(${n(tall ? w * 0.56 : w * (small ? 0.5 : 0.68))} ${n(floor + (tall ? 26 : 6))}) scale(${k}) translate(-47 -34)">${F.rider('steady', 'man', { indoor: true, water: 0.4 })}</g>`
		);
	};

	const ART = { route, fondo, century, holiday, mountain, half, marathon, trail, fitness };
	/** One poster for a box of w by h pixels. */
	const draw = (id, w, h) => ART[id](form(w, h));
	return { draw, tower };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now || !/^goal/.test(A.page)) return;
	for (const tile of A.all('.poster')) {
		const id = tile.getAttribute('style').match(/--poster-(\w+)-sky/)[1];
		const { w, h } = A.box(tile);
		if (!w) continue;
		const svg = A.replace(
			A.one('svg', tile),
			Math.round(w),
			Math.round(h),
			POSTERS.draw(id, Math.round(w), Math.round(h))
		);
		svg.style.cssText = 'margin:0;height:100%;aspect-ratio:auto';
	}
	/* The opened goal: the season ahead as one road through the same land. */
	const card = A.one('svg[aria-label^="Season climb"]');
	if (!card) return;
	const { fill, line, n, dice } = D;
	const { range, cloud, birds, pines, group, grass, hotAir, clamp } = P;
	const [, , w, h] = card.getAttribute('viewBox').split(' ').map(Number);
	const paths = A.all('path', card).map((p) => ({
		d: p.getAttribute('d'),
		color: p.getAttribute('fill') ?? '',
		dash: p.getAttribute('stroke-dasharray')
	}));
	const layers = paths.filter((p) => /ground-/.test(p.color));
	const road = A.points(paths.filter((p) => p.dash && /^M[\d.]+ [\d.]+L/.test(p.d)).pop().d);
	const y = L.heightOf(road);
	const [gx, gy] = road[road.length - 1];
	const [sx] = road[0];
	const high = Math.min(...road.map(([, v]) => v));
	const wide = w > 600;
	const u = wide ? 1.35 : 1;
	const roll = dice(12);
	const below = L.heightOf(A.points(layers[1].d).slice(1, -1));
	const wood = range(wide ? 120 : 44, () => {
		const x = roll() * w;
		return [x, y(x) + 14 * u + roll() * Math.max(4, below(x) - y(x) + 10), (13 + roll() * 12) * u];
	}).sort((a, b) => a[1] - b[1]);
	const k = wide ? 0.42 : 0.32;
	/* The whole bike fits on the picture, on the slope of the road. */
	const start = clamp(sx + 60 * k, 100 * k, w);
	A.replace(
		card,
		w,
		h,
		L.sky(w, h, '#ffc65c', '#ffdc97', '#ffeec6') +
			L.sun(w * 0.7, high + (wide ? 6 : 2), 34 * u, '#fff6dc', '#fff1c9') +
			cloud(w * (wide ? 0.42 : 0.62), high - 46 * u, 0.9 * u, '#fff3d4') +
			cloud(w * 0.86, high - 18 * u, 1.1 * u, '#fff3d4', '#ffe4b0') +
			birds(
				[
					[w * 0.5, high - 6],
					[w * 0.53, high - 11]
				],
				'#b5674a',
				u
			) +
			(wide
				? [
						[0.08, 34, 0.12, 0.13, 12],
						[0.27, 58, 0.1, 0.1, 21],
						[0.5, 40, 0.13, 0.13, 9],
						[0.92, 26, 0.13, 0.14, 5]
					]
				: [
						[0.14, 40, 0.3, 0.3, 12],
						[0.48, 62, 0.22, 0.22, 21],
						[0.93, 34, 0.32, 0.32, 5]
					]
			)
				.map(([x, dy, l, r, seed]) =>
					L.peak({
						x: w * x,
						y: high - 74 * u + dy * u,
						base: gy + 26,
						left: w * l,
						right: w * r,
						seed,
						tones: ['#ffcb87', '#fcb873', '#f29f68', '#e98d5e'],
						snow: ['#fff8e8', '#ffdcb2'],
						cap: 0.36
					})
				)
				.join('') +
			(wide ? group(w * 0.37, high - 62, 1.1, hotAir()) : '') +
			layers
				.map(
					(p, i) =>
						fill(p.d, p.color) +
						(i === 0
							? pines(wood, '#8a3b41', '#aa4f45')
							: i === 1
								? grass(
										range(wide ? 60 : 24, (j) => [
											(j * w) / (wide ? 59 : 23),
											below((j * w) / (wide ? 59 : 23)) + 4,
											7 + ((j * 7) % 6)
										]),
										'#6b2a3c'
									)
								: '')
				)
				.join('') +
			(wide
				? group(w * 0.41, y(w * 0.41) + 24, 0.7, L.church('#ffe6c4', '#dba57f', '#7d2f3c')) +
					group(
						w * 0.445,
						y(w * 0.445) + 26,
						0.66,
						L.house('#fff0d6', '#dba57f', '#7d2f3c', '#ffd98a')
					) +
					group(
						w * 0.37,
						y(w * 0.37) + 25,
						0.66,
						L.house('#ffe6c4', '#dba57f', '#8f3a40', '#ffd98a')
					)
				: '') +
			line(
				`M-10 ${n(road[0][1] + 3)}L${road.map(([a, b]) => `${n(a)} ${n(b + 3)}`).join('L')}H${w + 10}`,
				'#4c2238',
				10 * u,
				'opacity=".32"'
			) +
			line(
				`M-10 ${n(road[0][1])}L${road.map(([a, b]) => `${n(a)} ${n(b)}`).join('L')}H${w + 10}`,
				'#ffe9c9',
				9 * u
			) +
			line(
				`M-10 ${n(road[0][1])}L${road.map(([a, b]) => `${n(a)} ${n(b)}`).join('L')}H${w + 10}`,
				'#d99b80',
				7 * u
			) +
			line(
				`M-10 ${n(road[0][1])}L${road.map(([a, b]) => `${n(a)} ${n(b)}`).join('L')}H${w + 10}`,
				'#fff0d3',
				1 * u,
				'stroke-dasharray="6 7"'
			) +
			L.people(
				gx - 44 * u,
				gx - 18 * u,
				3,
				['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'],
				0.9 * u,
				() => gy - 3
			) +
			group(gx - 4 * u, gy, 0.42 * u, L.arch('#e5301f', '#b0221a')) +
			group(gx - 27 * u, gy - 1, 0.6 * u, L.flag('#fbb13c')) +
			`<g transform="${L.ride((x) => y(x) - 1, start, k)}" style="color:#2c0f22">${F.shadow('steady')}${F.rider('steady', 'man', { water: 1 })}</g>`
	);
})();
