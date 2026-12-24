// SPDX-License-Identifier: Apache-2.0
// The nine places of the Compare page as flat posters, in the style of the coach posters: a sky,
// layers of land, one landmark that makes the place recognisable, and a road to the flag.
globalThis.Places = (() => {
	const n = (v) => Math.round(v * 10) / 10;
	const mix = (i, k = 53) => ((i * k + 17) % 97) / 97;
	const row = (count, make) => Array.from({ length: Math.ceil(count) }, (_, i) => make(i)).join('');
	const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
	const rect = (x, y, w, h, fill) => path(`M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`, fill);
	const circle = (x, y, r, fill, more = '') =>
		`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`;
	const line = (d, color, width, more = '') =>
		`<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(width)}" ${more}/>`;

	/* ---- motifs ---- */
	/** One rolling line of hills over the whole width. */
	const hill = (v, y, amp, wave, off, fill) =>
		path(
			`M0 ${n(v.h)}${row(v.w / 10 + 2, (i) => {
				const a = (i * 10) / (wave * v.u) + off;
				return `L${i * 10} ${n(y - amp * v.u * (0.5 + 0.4 * (Math.sin(a) + 0.35 * Math.sin(a * 2.1 + off))))}`;
			})}V${n(v.h)}z`,
			fill
		);
	const peak = (x, y, half, base, fill, snow) => {
		const k = (base - y) / half;
		const s = half * 0.27;
		return (
			path(`M${n(x - half)} ${n(base)}L${n(x)} ${n(y)}L${n(x + half)} ${n(base)}z`, fill) +
			(snow
				? path(
						`M${n(x)} ${n(y)}L${n(x - s)} ${n(y + s * k)}l${n(s * 0.55)} ${n(-s * 0.3)} ${n(s * 0.4)} ${n(s * 0.5)} ${n(s * 0.45)} ${n(-s * 0.55)}L${n(x + s)} ${n(y + s * k)}z`,
						snow
					)
				: '')
		);
	};
	const cloud = (x, y, u, fill) =>
		path(
			`M${n(x)} ${n(y)}h${n(70 * u)}a${n(18 * u)} ${n(18 * u)} 0 0 0 0 ${n(-36 * u)} ${n(26 * u)} ${n(26 * u)} 0 0 0 ${n(-50 * u)} ${n(-6 * u)} ${n(22 * u)} ${n(22 * u)} 0 0 0 ${n(-20 * u)} ${n(42 * u)}z`,
			fill
		);
	const pine = (x, y, h, fill) =>
		path(
			`M${n(x)} ${n(y - h)}l${n(h * 0.2)} ${n(h * 0.4)}h${n(-h * 0.09)}l${n(h * 0.17)} ${n(h * 0.32)}h${n(-h * 0.1)}l${n(h * 0.13)} ${n(h * 0.3)}h${n(-h * 0.62)}l${n(h * 0.13)} ${n(-h * 0.3)}h${n(-h * 0.1)}l${n(h * 0.17)} ${n(-h * 0.32)}h${n(-h * 0.09)}z`,
			fill
		);
	const poplar = (x, y, h, fill) =>
		`<ellipse cx="${n(x)}" cy="${n(y - h / 2)}" rx="${n(h * 0.13)}" ry="${n(h / 2)}" fill="${fill}"/>`;
	const round = (x, y, h, fill, trunk) =>
		rect(x - h * 0.04, y - h * 0.4, h * 0.08, h * 0.4, trunk) +
		circle(x, y - h * 0.64, h * 0.34, fill);
	const house = (x, y, s, wall, roof, light) =>
		rect(x - s / 2, y - s * 0.7, s, s * 0.7, wall) +
		path(
			`M${n(x - s * 0.6)} ${n(y - s * 0.68)}L${n(x)} ${n(y - s * 1.2)}L${n(x + s * 0.6)} ${n(y - s * 0.68)}z`,
			roof
		) +
		rect(x - s * 0.24, y - s * 0.48, s * 0.17, s * 0.22, light) +
		rect(x + s * 0.08, y - s * 0.48, s * 0.17, s * 0.22, light);

	/* ---- the climbed mountain ---- */
	/** `bow` above 1 is a dome, below 1 a sharp summit. Everything in `inside` stays on the mountain. */
	const mountain = (v, { bow, rough = 0, face, shade, inside = () => '' }) => {
		const { x, top, base, half } = v.mount;
		const side = (sign) =>
			Array.from({ length: 41 }, (_, i) => {
				const d = i / 40;
				const bump = rough * v.u * Math.sin(i * 1.9 + sign) * Math.min(1, d * 6);
				return `${n(x + sign * d * half)} ${n(top + (base - top) * d ** bow + bump)}`;
			});
		const outline = `M${side(-1).reverse().join('L')}L${side(1).join('L')}z`;
		const [drop, ridge] = [base - top, half * 0.1];
		return `<defs><clipPath id="mount"><path d="${outline}"/></clipPath></defs>${path(outline, face)}<g clip-path="url(#mount)">${inside()}${path(`M${n(x)} ${n(top - 9)}L${n(x + ridge)} ${n(top + drop * 0.2)}L${n(x - ridge * 0.4)} ${n(top + drop * 0.42)}L${n(x + ridge * 1.6)} ${n(top + drop * 0.7)}L${n(x + ridge)} ${n(base)}H${n(x + half)}V${n(top - 9)}z`, shade, 'opacity=".38"')}</g>`;
	};
	/**
	 * Hairpins up the mountain's face: straights joined by half circles, narrower towards the top.
	 * A low picture gets fewer, so the road never touches itself.
	 */
	const hairpins =
		(most, bow, reach = 0.66) =>
		(v) => {
			const { x, top, base, half } = v.mount;
			const turns = v.h < 260 ? Math.ceil(most * 0.5) : most;
			const foot = Math.min(base, v.h * 0.95);
			const points = [[-v.w * 0.04, foot]];
			const step = (foot - top) / (turns + 0.6);
			for (let i = 0; i < turns; i++) {
				const y = foot - step * (i + 0.62);
				const wide = half * ((y - top) / (base - top)) ** (1 / bow) * reach;
				const sign = i % 2 ? -1 : 1;
				const edge = Math.min(Math.max(x + sign * wide, v.w * 0.07), v.w * 0.93);
				const r = Math.min(step * 0.34, wide * 0.45);
				for (let k = 0; k <= 12; k++) {
					const a = (k / 12) * Math.PI;
					points.push([edge - sign * r + sign * r * Math.sin(a), y + r * Math.cos(a)]);
				}
			}
			return Object.assign([...points, [x, top + 2 * v.u]], { exact: true });
		};
	/** Bends given as shares of the picture. */
	const bends = (list) => (v) => list.map(([x, y]) => [x * v.w, y * v.h]);

	/** Trees over the land, bigger towards you, never on the road and never past the edge. */
	const woods = (v, { count, from, to, size, make, seed = 1, keep = () => true }) =>
		Array.from({ length: Math.ceil(count * Math.max(1, v.w / 480)) }, (_, i) => {
			const share = mix(i * 7 + seed, 41);
			return {
				x: v.w * mix(i + seed * 11, 37),
				y: v.h * (from + (to - from) * share),
				s: size * v.u * (0.65 + 0.6 * share)
			};
		})
			.sort((a, b) => a.y - b.y)
			.filter(
				(t) =>
					keep(t) &&
					!v.road.some(
						([x, y]) =>
							Math.abs(x - t.x) < t.s * 0.38 + 9 * v.u &&
							y > t.y - t.s - 6 * v.u &&
							y < t.y + 9 * v.u
					)
			)
			.map((t) => make(t.x, t.y, t.s))
			.join('');
	const onMountain =
		(v, bow, gap = 0.08) =>
		(t) => {
			const { x, top, base, half } = v.mount;
			return t.y - t.s > top + (base - top) * Math.min(1, Math.abs(t.x - x) / half + gap) ** bow;
		};

	/* ---- the places ---- */
	const WORLDS = {
		'Mont Ventoux': {
			sky: ['#ffc27d', '#ffe5b8'],
			ink: '#3d1c34',
			road: '#fff8ea',
			edge: '#7b4263',
			front: '#3b2057',
			flag: '#e4342b',
			mount: [0.62, 0.3, 0.98, 0.98],
			route: hairpins(5, 1.1),
			back: (v) =>
				circle(v.w * 0.3, v.h * 0.46, 44 * v.u, '#fff3d6') +
				hill(v, v.h * 0.6, 52, 110, 1.2, '#f3a784') +
				hill(v, v.h * 0.7, 44, 80, 3.4, '#dc8580'),
			land: (v) =>
				mountain(v, {
					bow: 1.1,
					face: '#b56a86',
					shade: '#5d2c58',
					inside: () => {
						// Bare white stone above the trees: the Ventoux from far away.
						const line = v.mount.top + (v.mount.base - v.mount.top) * 0.34;
						return `${rect(0, 0, v.w, line, '#f6e6d8')}${path(`M0 ${n(line - 9)}${row(v.w / 16 + 2, (i) => `L${i * 16} ${n(line + (i % 2 ? 11 : -7) * v.u * (0.5 + mix(i)))}`)}V${v.h}H0z`, '#b56a86')}${hill(v, v.h * 0.8, 34, 70, 2, '#9a5378')}`;
					}
				}) +
				woods(v, {
					count: 46,
					from: 0.62,
					to: 0.9,
					size: 25,
					make: (x, y, s) => pine(x, y, s, '#6b3563'),
					keep: onMountain(v, 1.1)
				}),
			mark: (v) => {
				const [x, y, u] = [v.end[0] + 15 * v.u, v.end[1] + 5 * v.u, v.u];
				return (
					rect(x - 8 * u, y - 14 * u, 26 * u, 14 * u, '#ffffff') +
					rect(x - 8 * u, y - 14 * u, 26 * u, 3 * u, '#d9b9b4') +
					rect(x + 2 * u, y - 34 * u, 7 * u, 20 * u, '#ffffff') +
					rect(x + 4 * u, y - 56 * u, 3 * u, 22 * u, '#e4342b') +
					rect(x + 4 * u, y - 49 * u, 3 * u, 5 * u, '#ffffff') +
					rect(x + 4 * u, y - 40 * u, 3 * u, 4 * u, '#ffffff')
				);
			},
			fore: (v) =>
				hill(v, v.h * 0.985, 34, 120, 0.4, '#5b2f7c') +
				row(9 * Math.max(1, v.w / 480), (i) =>
					circle(
						i * 46 * v.u + 10,
						v.h * 0.985 - 5 * v.u * Math.sin(i),
						9 * v.u,
						i % 2 ? '#8f5bb5' : '#7a48a3'
					)
				) +
				row(10 * Math.max(1, v.w / 480), (i) =>
					circle(i * 46 * v.u - 14, v.h + 1, 11 * v.u, i % 2 ? '#6c3d94' : '#8450ac')
				)
		},
		"Alpe d'Huez": {
			sky: ['#2b62b8', '#6aa3e0'],
			ink: '#ffffff',
			road: '#ffe08a',
			edge: '#1f5a48',
			front: '#0f3331',
			flag: '#ff7a2f',
			mount: [0.63, 0.31, 1, 0.92],
			route: hairpins(8, 0.92, 0.6),
			back: (v) =>
				row(v.w / (112 * v.u) + 1, (i) =>
					peak(
						(i * 112 + 20) * v.u,
						v.h * (0.34 + mix(i, 41) * 0.16),
						112 * v.u,
						v.h * 0.8,
						i % 2 ? '#8fb1de' : '#7b9fd3',
						'#ffffff'
					)
				) +
				row(v.w / (130 * v.u) + 1, (i) =>
					peak(
						(i * 130 - 24) * v.u,
						v.h * (0.52 + mix(i, 29) * 0.1),
						120 * v.u,
						v.h * 0.9,
						'#4a76b5'
					)
				),
			land: (v) =>
				mountain(v, {
					bow: 0.92,
					rough: 3,
					face: '#4fa07a',
					shade: '#123f3d',
					inside: () =>
						hill(v, v.h * 0.74, 40, 60, 1, '#3f8d6c') + hill(v, v.h * 0.88, 30, 50, 4, '#2f775d')
				}) +
				woods(v, {
					count: 60,
					from: 0.52,
					to: 0.92,
					size: 25,
					make: (x, y, s) => pine(x, y, s, '#1f5a4c'),
					keep: onMountain(v, 0.92)
				}),
			mark: (v) =>
				[
					[-30, 11, 13],
					[18, 5, 15],
					[36, 17, 13]
				]
					.map(([x, y, s]) =>
						house(v.end[0] + x * v.u, v.end[1] + y * v.u, s * v.u, '#8a5138', '#ffffff', '#ffe08a')
					)
					.join(''),
			fore: (v) =>
				hill(v, v.h * 0.99, 34, 90, 2.4, '#184a43') +
				row(v.w / (44 * v.u), (i) =>
					i * 44 * v.u < v.w * 0.3
						? ''
						: pine((i * 44 + 8) * v.u, v.h + 5, (36 + mix(i) * 22) * v.u, '#0f3331')
				)
		},
		'Col du Galibier': {
			sky: ['#57408f', '#ff9f8c'],
			ink: '#ffffff',
			road: '#ffe9c9',
			edge: '#2c2a5e',
			front: '#1d1b41',
			flag: '#ffcf4a',
			mount: [0.6, 0.31, 1.02, 1.05],
			route: hairpins(6, 0.85, 0.7),
			back: (v) =>
				circle(v.w * 0.24, v.h * 0.54, 40 * v.u, '#ffe3b5') +
				row(v.w / (150 * v.u) + 1, (i) =>
					peak(
						(i * 150 + 70) * v.u,
						v.h * (0.36 + mix(i, 41) * 0.16),
						140 * v.u,
						v.h * 0.86,
						i % 2 ? '#b8709f' : '#a5659b',
						'#ffd9cf'
					)
				) +
				row(v.w / (120 * v.u) + 1, (i) =>
					peak(
						(i * 120 - 10) * v.u,
						v.h * (0.6 + mix(i, 29) * 0.1),
						120 * v.u,
						v.h * 0.95,
						'#7d528f'
					)
				),
			land: (v) => {
				const { top, base } = v.mount;
				const snow = top + (base - top) * 0.26;
				return mountain(v, {
					bow: 0.85,
					rough: 4,
					face: '#5c5796',
					shade: '#1d1b41',
					inside: () =>
						path(
							`M0 0H${v.w}V${n(snow)}${row(v.w / 14 + 1, (i) => `L${n(v.w - i * 14)} ${n(snow + (i % 2 ? 20 : -8) * v.u * (0.4 + mix(i, 31)))}`)}z`,
							'#fff4f0'
						) +
						row(9, (i) =>
							path(
								`M${n(v.mount.x + (mix(i, 23) - 0.5) * v.mount.half)} ${n(snow + (24 + i * 13) * v.u)}l${n(26 * v.u)} ${n(-5 * v.u)} ${n(18 * v.u)} ${n(9 * v.u)} ${n(-30 * v.u)} ${n(5 * v.u)}z`,
								'#d9cfe8'
							)
						) +
						hill(v, v.h * 0.86, 36, 80, 2, '#4a4583')
				});
			},
			mark: () => '',
			fore: (v) => hill(v, v.h * 0.985, 40, 130, 5, '#2c2a5e')
		},
		'Mur de Huy': {
			sky: ['#ffd98a', '#fff0c9'],
			ink: '#45190f',
			road: '#fff7e6',
			edge: '#8e4a2a',
			front: '#4a1d1a',
			flag: '#e4342b',
			mount: [0.64, 0.32, 1, 0.86],
			route: (v) => {
				const { x, top, half } = v.mount;
				const at = (a, b) => [x + a * half, top + b * (v.h * 0.95 - top)];
				return [
					[-v.w * 0.04, v.h * 0.955],
					at(-0.5, 0.9),
					at(-0.1, 0.76),
					at(0.16, 0.62),
					at(0.06, 0.5),
					at(-0.2, 0.44),
					at(-0.22, 0.34),
					at(-0.05, 0.24),
					at(0.04, 0.12),
					[x, top + 2 * v.u]
				];
			},
			back: (v) =>
				circle(v.w * 0.26, v.h * 0.5, 36 * v.u, '#fffaf0') +
				hill(v, v.h * 0.62, 40, 90, 0.4, '#f3b765') +
				hill(v, v.h * 0.72, 36, 70, 2.7, '#e39a4d'),
			land: (v) =>
				mountain(v, {
					bow: 1.25,
					face: '#d17d3b',
					shade: '#7a2f22',
					inside: () =>
						hill(v, v.h * 0.76, 34, 60, 3, '#bd6733') + hill(v, v.h * 0.9, 30, 50, 1, '#a5522f')
				}) +
				woods(v, {
					count: 60,
					from: 0.5,
					to: 0.97,
					size: 32,
					seed: 3,
					make: (x, y, s) =>
						Math.round(x) % 5 < 2
							? round(x, y, s, Math.round(x) % 2 ? '#8e3b26' : '#e8a13a', '#5a2a1c')
							: house(
									x,
									y,
									s * 0.66,
									Math.round(x) % 2 ? '#b8472f' : '#f1d9b5',
									'#5e2320',
									'#ffe7a8'
								),
					keep: onMountain(v, 1.25)
				}),
			mark: (v) => {
				const [x, y, u] = [v.end[0] + 22 * v.u, v.end[1] + 9 * v.u, v.u];
				return (
					rect(x - 4 * u, y - 18 * u, 30 * u, 18 * u, '#f1d9b5') +
					path(
						`M${n(x + 8 * u)} ${n(y - 18 * u)}l${n(5 * u)} ${n(-9 * u)}h${n(14 * u)}v${n(9 * u)}z`,
						'#5e2320'
					) +
					rect(x - 4 * u, y - 34 * u, 12 * u, 34 * u, '#e6c79c') +
					path(
						`M${n(x - 6 * u)} ${n(y - 34 * u)}l${n(8 * u)} ${n(-20 * u)} ${n(8 * u)} ${n(20 * u)}z`,
						'#5e2320'
					)
				);
			},
			fore: (v) => hill(v, v.h * 0.985, 28, 100, 1.4, '#6e2a22')
		},
		'40 km flat': {
			sky: ['#8fd0ee', '#dcf3fb'],
			ink: '#0c2a3a',
			road: '#46505a',
			edge: '#ffffff',
			front: '#23543d',
			flag: '#e8483f',
			route: bends([
				[-0.04, 0.955],
				[0.4, 0.9],
				[0.82, 0.82],
				[0.8, 0.72],
				[0.42, 0.69],
				[0.2, 0.61],
				[0.42, 0.545],
				[0.72, 0.525],
				[0.8, 0.46]
			]),
			back: (v) =>
				circle(v.w * 0.62, v.h * 0.2, 26 * v.u, '#fff8d6') +
				cloud(v.w * 0.72, v.h * 0.33, 0.8 * v.u, '#ffffff') +
				cloud(v.w * 0.1, v.h * 0.4, 0.6 * v.u, '#ffffff'),
			land: (v) => {
				const far = v.h * 0.46;
				const strips = [
					'#f2c744',
					'#8bc05a',
					'#ef6f6c',
					'#6aa84f',
					'#f7a1b5',
					'#7fb856',
					'#f2c744',
					'#5d9c4b'
				];
				return (
					row(v.w / (22 * v.u) + 1, (i) =>
						poplar(i * 22 * v.u, far + 3, (15 + mix(i) * 13) * v.u, '#5f9f6d')
					) +
					strips
						.map((color, i) => rect(0, far + (v.h - far) * (i / 8) ** 1.35, v.w, v.h, color))
						.join('') +
					strips
						.map((_, i) =>
							line(
								`M0 ${n(far + (v.h - far) * (i / 8) ** 1.35)}H${v.w}`,
								'#ffffff',
								1.2,
								'opacity=".5"'
							)
						)
						.join('') +
					woods(v, {
						count: 13,
						from: 0.53,
						to: 0.9,
						size: 58,
						seed: 2,
						make: (x, y, s) => poplar(x, y, s, '#2f6b4a')
					})
				);
			},
			mark: (v) => {
				const [x, y, u] = [v.w * 0.24, v.h * 0.49, v.u];
				const sail = (a) =>
					`<g transform="rotate(${a} ${n(x)} ${n(y - 44 * u)})">${rect(x - 1 * u, y - 74 * u, 2 * u, 30 * u, '#4b2f27')}${rect(x + 1 * u, y - 73 * u, 7 * u, 23 * u, '#fff8ea')}</g>`;
				return (
					path(
						`M${n(x - 11 * u)} ${n(y)}l${n(4 * u)} ${n(-44 * u)}h${n(14 * u)}l${n(4 * u)} ${n(44 * u)}z`,
						'#8a4b38'
					) +
					path(
						`M${n(x - 9 * u)} ${n(y - 43 * u)}q${n(9 * u)} ${n(-15 * u)} ${n(18 * u)} 0z`,
						'#4b2f27'
					) +
					[20, 110, 200, 290].map(sail).join('')
				);
			},
			fore: (v) => hill(v, v.h * 0.995, 18, 120, 2, '#2f6b4a')
		},
		'5 km': {
			sky: ['#bfe9d2', '#eefadf'],
			ink: '#0d3b2c',
			road: '#fff6df',
			edge: '#3f8f5c',
			front: '#174a35',
			flag: '#e8483f',
			route: bends([
				[-0.04, 0.955],
				[0.38, 0.92],
				[0.84, 0.86],
				[0.88, 0.72],
				[0.56, 0.68],
				[0.18, 0.66],
				[0.14, 0.55],
				[0.44, 0.51],
				[0.72, 0.5],
				[0.8, 0.44]
			]),
			back: (v) =>
				circle(v.w * 0.64, v.h * 0.22, 26 * v.u, '#fffbe2') +
				hill(v, v.h * 0.45, 40, 60, 1.4, '#9ed8ae') +
				row(v.w / (30 * v.u) + 1, (i) =>
					circle(i * 30 * v.u, v.h * 0.45, (13 + mix(i) * 9) * v.u, '#7fc596')
				),
			land: (v) =>
				hill(v, v.h * 0.47, 22, 120, 0.4, '#8fd081') +
				hill(v, v.h * 0.64, 24, 90, 2.2, '#74bf73') +
				hill(v, v.h * 0.82, 24, 110, 4.2, '#58a865') +
				`<ellipse cx="${n(v.w * 0.52)}" cy="${n(v.h * 0.79)}" rx="${n(76 * v.u)}" ry="${n(17 * v.u)}" fill="#8fd3ee"/><ellipse cx="${n(v.w * 0.52)}" cy="${n(v.h * 0.785)}" rx="${n(52 * v.u)}" ry="${n(6 * v.u)}" fill="#c6ecfa"/>` +
				woods(v, {
					count: 36,
					from: 0.51,
					to: 0.95,
					size: 46,
					seed: 4,
					make: (x, y, s) =>
						round(x, y, s, ['#2f7d52', '#3f9560', '#f0a63c'][Math.round(x) % 3], '#6b4a35'),
					keep: (t) =>
						Math.abs(t.x - v.w * 0.52) > 100 * v.u ||
						t.y < v.h * 0.79 - 22 * v.u ||
						t.y > v.h * 0.79 + 60 * v.u
				}),
			mark: () => '',
			fore: (v) => hill(v, v.h * 0.995, 18, 100, 1, '#236246')
		},
		'10 km': {
			sky: ['#a9dcd6', '#ecf7ea'],
			ink: '#0d3a33',
			road: '#fff6df',
			edge: '#0f5a52',
			front: '#0b3f3a',
			flag: '#ffcf4a',
			route: bends([
				[-0.04, 0.955],
				[0.4, 0.93],
				[0.86, 0.88],
				[0.86, 0.78],
				[0.5, 0.76],
				[0.16, 0.73],
				[0.16, 0.66],
				[0.46, 0.635],
				[0.72, 0.62],
				[0.82, 0.56]
			]),
			back: (v) =>
				circle(v.w * 0.6, v.h * 0.24, 28 * v.u, '#ffffff') +
				row(v.w / (44 * v.u) + 1, (i) =>
					rect(
						(i * 44 - 8) * v.u,
						v.h * 0.46 - (14 + mix(i) * 58) * v.u,
						38 * v.u,
						v.h,
						i % 2 ? '#6db8a5' : '#8accb9'
					)
				) +
				rect(0, v.h * 0.46, v.w, v.h, '#3d9f94') +
				row(16, (i) =>
					rect(v.w * mix(i, 37), v.h * (0.49 + mix(i, 29) * 0.09), 30 * v.u, 2.5 * v.u, '#7cc9bf')
				),
			land: (v) =>
				hill(v, v.h * 0.61, 14, 150, 0.6, '#2b8478') +
				hill(v, v.h * 0.72, 18, 120, 2.4, '#1f7468') +
				hill(v, v.h * 0.86, 18, 90, 1, '#16625a') +
				woods(v, {
					count: 26,
					from: 0.66,
					to: 0.96,
					size: 44,
					seed: 5,
					make: (x, y, s) => round(x, y, s, Math.round(x) % 2 ? '#0f4f49' : '#4fae8f', '#0b3f3a')
				}),
			mark: (v) => {
				// A suspension bridge over the river.
				const [y, u] = [v.h * 0.5, v.u];
				const gap = Math.max(150 * u, v.w * 0.42);
				const posts = [-0.2, 0.8, 1.8].map((i) => v.w * 0.16 + i * gap);
				return (
					posts
						.slice(0, -1)
						.map(
							(x) =>
								line(
									`M${n(x)} ${n(y - 46 * u)}Q${n(x + gap / 2)} ${n(y + 26 * u)} ${n(x + gap)} ${n(y - 46 * u)}`,
									'#e8674a',
									3 * u
								) +
								row(9, (k) => {
									const t = (k + 1) / 10;
									return line(
										`M${n(x + gap * t)} ${n(y)}V${n(y - 46 * u + 144 * u * t * (1 - t))}`,
										'#e8674a',
										1.2 * u
									);
								})
						)
						.join('') +
					posts.map((x) => rect(x - 4 * u, y - 52 * u, 8 * u, 72 * u, '#c94f38')).join('') +
					rect(0, y - 1, v.w, 6 * u, '#c94f38')
				);
			},
			fore: (v) => hill(v, v.h * 0.995, 16, 100, 3, '#0f4f49')
		},
		'Half marathon': {
			sky: ['#ffab9c', '#ffe3c4'],
			ink: '#4a1420',
			road: '#fff6df',
			edge: '#b9695a',
			front: '#4a1a30',
			flag: '#e8483f',
			route: bends([
				[-0.04, 0.955],
				[0.36, 0.92],
				[0.8, 0.88],
				[0.9, 0.79],
				[0.6, 0.75],
				[0.2, 0.74],
				[0.12, 0.65],
				[0.36, 0.61],
				[0.62, 0.6],
				[0.78, 0.52],
				[0.8, 0.45]
			]),
			back: (v) => {
				const sea = v.h * 0.46;
				return (
					circle(v.w * 0.4, sea - 8 * v.u, 46 * v.u, '#ffe27a') +
					rect(0, sea, v.w, v.h, '#2a93aa') +
					row(8, (i) =>
						rect(
							v.w * 0.4 - (42 - i * 4) * v.u,
							sea + (5 + i * 9) * v.u,
							(84 - i * 8) * v.u,
							4 * v.u,
							'#ffe27a'
						)
					) +
					path(
						`M${n(v.w * 0.08)} ${n(sea - 4 * v.u)}l${n(16 * v.u)} 0 ${n(-4 * v.u)} ${n(6 * v.u)}h${n(-9 * v.u)}zm${n(8 * v.u)} ${n(-2 * v.u)}v${n(-20 * v.u)}l${n(11 * v.u)} ${n(20 * v.u)}z`,
						'#ffffff'
					)
				);
			},
			land: (v) => {
				const { w, h } = v;
				return (
					path(
						`M${w} ${n(h * 0.44)}L${n(w * 0.7)} ${n(h * 0.455)}Q${n(w * 0.62)} ${n(h * 0.5)} ${n(w * 0.5)} ${n(h * 0.56)}T0 ${n(h * 0.62)}V${h}H${w}z`,
						'#fff0cf'
					) +
					path(
						`M${w} ${n(h * 0.44)}L${n(w * 0.72)} ${n(h * 0.45)}Q${n(w * 0.66)} ${n(h * 0.5)} ${n(w * 0.52)} ${n(h * 0.575)}T0 ${n(h * 0.645)}V${h}H${w}z`,
						'#e99b78'
					) +
					hill(v, h * 0.75, 22, 130, 0.4, '#d57d68') +
					hill(v, h * 0.88, 20, 100, 2.6, '#b65c5c') +
					woods(v, {
						count: 24,
						from: 0.66,
						to: 0.96,
						size: 40,
						seed: 6,
						make: (x, y, s) =>
							round(x, y, s * 0.8, Math.round(x) % 2 ? '#7a2c3e' : '#2f7f7c', '#4a1a30')
					})
				);
			},
			mark: (v) => {
				const [x, y, u] = [v.w * 0.91, v.h * 0.46, v.u];
				return (
					path(
						`M${n(x - 8 * u)} ${n(y)}l${n(3 * u)} ${n(-50 * u)}h${n(10 * u)}l${n(3 * u)} ${n(50 * u)}z`,
						'#ffffff'
					) +
					path(
						`M${n(x - 7 * u)} ${n(y - 14 * u)}h${n(14 * u)}l${n(-0.8 * u)} ${n(-12 * u)}h${n(-12.4 * u)}zM${n(x - 5.7 * u)} ${n(y - 38 * u)}h${n(11.4 * u)}l${n(-0.6 * u)} ${n(-10 * u)}h${n(-10.2 * u)}z`,
						'#e8483f'
					) +
					rect(x - 5 * u, y - 59 * u, 10 * u, 9 * u, '#ffe27a') +
					path(
						`M${n(x - 7 * u)} ${n(y - 59 * u)}l${n(7 * u)} ${n(-8 * u)} ${n(7 * u)} ${n(8 * u)}z`,
						'#4a1a30'
					)
				);
			},
			fore: (v) => hill(v, v.h * 0.995, 18, 110, 5, '#6b2742')
		},
		Marathon: {
			sky: ['#ff9f7a', '#ffdca8'],
			ink: '#3a1230',
			road: '#fff1d6',
			edge: '#8a3f74',
			front: '#2e1440',
			flag: '#e4342b',
			gate: true,
			route: bends([
				[-0.04, 0.955],
				[0.4, 0.93],
				[0.86, 0.88],
				[0.88, 0.79],
				[0.54, 0.765],
				[0.14, 0.745],
				[0.13, 0.665],
				[0.44, 0.635],
				[0.7, 0.62],
				[0.72, 0.54]
			]),
			back: (v) => {
				const y = v.h * 0.54;
				return (
					circle(v.w * 0.42, v.h * 0.4, 42 * v.u, '#fff1c9') +
					row(v.w / (46 * v.u) + 1, (i) =>
						rect(
							(i * 46 - 10) * v.u,
							y - (24 + mix(i, 71) * 74) * v.u,
							40 * v.u,
							v.h,
							i % 2 ? '#ee8579' : '#e27480'
						)
					) +
					row(v.w / (58 * v.u) + 1, (i) => {
						const top = y - (4 + mix(i, 47) * 58) * v.u;
						return (
							rect((i * 58 - 22) * v.u, top, 48 * v.u, v.h, i % 3 ? '#a84b7c' : '#924176') +
							row(12, (k) =>
								mix(i * 9 + k, 61) > 0.45
									? rect(
											(i * 58 - 15 + (k % 3) * 13) * v.u,
											top + (8 + Math.floor(k / 3) * 14) * v.u,
											6 * v.u,
											8 * v.u,
											'#ffd98a'
										)
									: ''
							)
						);
					})
				);
			},
			land: (v) =>
				hill(v, v.h * 0.585, 12, 160, 0.4, '#8a3f74') +
				hill(v, v.h * 0.72, 14, 130, 2, '#733369') +
				hill(v, v.h * 0.86, 16, 110, 4, '#5a285a') +
				woods(v, {
					count: 28,
					from: 0.64,
					to: 0.96,
					size: 40,
					seed: 7,
					make: (x, y, s) => round(x, y, s, Math.round(x) % 2 ? '#43204f' : '#c4587a', '#2e1440')
				}),
			mark: () => '',
			fore: (v) => hill(v, v.h * 0.995, 16, 110, 2, '#3d1b4e')
		}
	};

	/** Smooth points along the bends, evenly spaced, so a share of the way is a share of the list. */
	const smooth = (points) => {
		const fine = points.exact ? points : [];
		for (let i = 0; !points.exact && i < points.length - 1; i++) {
			const [a, b, c, d] = [
				points[Math.max(0, i - 1)],
				points[i],
				points[i + 1],
				points[Math.min(points.length - 1, i + 2)]
			];
			for (let k = 0; k < 24; k++) {
				const t = k / 24;
				fine.push(
					[0, 1].map(
						(m) =>
							0.5 *
							(2 * b[m] +
								(c[m] - a[m]) * t +
								(2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t +
								(3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3)
					)
				);
			}
		}
		if (!points.exact) fine.push(points.at(-1));
		const far = [0];
		for (let i = 1; i < fine.length; i++)
			far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
		const total = far.at(-1);
		let j = 0;
		return Array.from({ length: 601 }, (_, i) => {
			const want = (i / 600) * total;
			while (j < fine.length - 2 && far[j + 1] < want) j++;
			const t = (want - far[j]) / (far[j + 1] - far[j] || 1);
			return [
				fine[j][0] + (fine[j + 1][0] - fine[j][0]) * t,
				fine[j][1] + (fine[j + 1][1] - fine[j][1]) * t
			];
		});
	};

	const flag = (world, x, y, u) =>
		world.gate
			? rect(x - 25 * u, y - 36 * u, 5 * u, 40 * u, world.flag) +
				rect(x + 20 * u, y - 36 * u, 5 * u, 40 * u, world.flag) +
				rect(x - 25 * u, y - 42 * u, 50 * u, 14 * u, world.flag) +
				row(7, (i) =>
					rect(x + (i * 6.2 - 21.7) * u, y - (i % 2 ? 35 : 39.5) * u, 6.2 * u, 4.5 * u, '#ffffff')
				)
			: line(
					`M${n(x)} ${n(y)}v${n(-46 * u)}`,
					world.ink === '#ffffff' ? '#ffffff' : world.front,
					3 * u
				) +
				path(
					`M${n(x)} ${n(y - 46 * u)}h${n(-30 * u)}l${n(8 * u)} ${n(9 * u)} ${n(-8 * u)} ${n(9 * u)}h${n(30 * u)}z`,
					world.flag
				);

	/** The poster of a place at one size, and the road through it as 601 points. */
	const poster = (name, w, h) => {
		const world = WORLDS[name];
		const u = Math.min(1.7, Math.max(0.62, h / 390));
		const v = { w, h, u };
		if (world.mount) {
			const [x, top, base, half] = world.mount;
			v.mount = {
				x: w * x,
				top: Math.max(h * top, 66),
				base: h * base,
				half: Math.min(w * half, h * 1.15) * (w > 700 ? 1.05 : 0.95)
			};
		}
		v.road = smooth(world.route(v));
		v.end = v.road.at(-1);
		const wide = (y) => (4.5 + 7.5 * Math.max(0, (y - v.end[1]) / (h - v.end[1]))) * u;
		return {
			...world,
			u,
			points: v.road,
			wide,
			art: `<defs><linearGradient id="sky" x2="0" y2="1"><stop offset=".25" stop-color="${world.sky[0]}"/><stop offset=".7" stop-color="${world.sky[1]}"/></linearGradient></defs><path d="M0 0H${w}V${h}H0z" fill="url(#sky)"/>${world.back(v)}${world.land(v)}${world.mark(v)}`,
			flag: flag(world, v.end[0], v.end[1], u),
			fore: world.fore(v)
		};
	};
	return { poster };
})();
