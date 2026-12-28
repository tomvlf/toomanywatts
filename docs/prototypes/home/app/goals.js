// SPDX-License-Identifier: Apache-2.0
// The places of the goals, as far as the moving road and the season need them: the sky, the far
// land, the colors of the hills and what stands on them. Load after lands.js.
globalThis.GOALS = (() => {
	const { cloud, birds, pines, trees, group, hotAir } = P;
	const { fill } = D;
	/** Warm evening light, orange peaks and dark pines: the Gran fondo. */
	const fondo = {
		ground: ['#c65f45', '#8a3b41', '#4c2238'],
		wood: ['#a94c43', '#6a2a3c', '#2a0c20'],
		rim: '#ffd9a0',
		dark: '#3c1230',
		road: { top: ['#f0c193', '#dca083', '#c98a80'], edge: '#fff0d8', line: '#fff0d8' },
		old: { top: '#ffe2b6', edge: '#fff6e6', line: '#e9b98a' },
		sky: (w, h) => L.sky(w, h, '#ffc65c', '#ffd98f', '#ffeec6'),
		far: ({ w, h, y, u, wide }) =>
			L.sun(w * 0.76, y - 6 * u, 50 * u, '#fff6dc', '#fff1c9') +
			cloud(w * 0.02, y, 1.5 * u, '#fff3d4', '#ffe4b0') +
			cloud(w * 0.52, y - 52 * u, 0.95 * u, '#fff3d4') +
			cloud(w * 0.86, y + 32 * u, 1.1 * u, '#fff3d4', '#ffe4b0') +
			birds(
				[
					[w * 0.42, y - 14 * u],
					[w * 0.45, y - 8 * u],
					[w * 0.39, y - 6 * u]
				],
				'#b5674a',
				u
			) +
			[
				[0.93, 6, 0.42, 0.34, 5],
				[0.1, 4, 0.36, 0.4, 12],
				[0.37, 34, 0.24, 0.26, 21],
				[0.7, 30, 0.26, 0.24, 9]
			]
				.map(([x, dy, l, r, seed]) =>
					L.peak({
						x: w * x,
						y: y + (4 + dy) * u,
						base: y + 190 * u,
						left: w * l,
						right: w * r,
						seed,
						tones: ['#ffcb87', '#fcb873', '#f29f68', '#e98d5e'],
						snow: ['#fff8e8', '#ffdcb2'],
						cap: 0.36
					})
				)
				.join('') +
			fill(
				L.under(
					L.waves(8, [
						[9 * u, 60 * u],
						[5 * u, 23 * u]
					]),
					-60,
					w + 60,
					h
				).replace(/^/, ''),
				'none'
			) +
			`<g transform="translate(0 ${Math.round(y + 128 * u)})">${fill(
				L.under(
					L.waves(8, [
						[10 * u, 70 * u],
						[4 * u, 21 * u]
					]),
					-60,
					w + 60,
					h
				),
				'#e28a5c'
			)}</g>` +
			group(w * (wide ? 0.2 : 0.17), y - 22 * u, 0.9 * u, hotAir()),
		trees: (list) => pines(list, 'currentColor', '#ffb98a2e'),
		finish: () =>
			L.people(-66, -26, 3, ['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'], 1.9, () => -3) +
			L.people(28, 70, 8, ['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'], 1.9, () => -3) +
			group(0, 0, 1, L.arch('#e5301f', '#b0221a')) +
			group(-62, 0, 1.6, L.flag('#fbb13c')) +
			group(82, 0, 1.6, L.flag('#1d8388')),
		extras: [
			{
				aside: 150,
				deep: 0.3,
				size: 1.1,
				wide: 90,
				outside: true,
				art: () => L.chalet('#a94d3c', '#4f1c30', '#e9b98c', '#ffe39a')
			},
			{
				aside: 120,
				deep: 0.45,
				size: 1.1,
				wide: 80,
				outside: true,
				art: () =>
					group(-26, 0, 0.95, L.sheep('#ffe9d2', '#4a1a30')) +
					group(6, 9, 1.05, L.sheep('#fff3e2', '#4a1a30')) +
					group(-12, 18, 1.1, L.sheep('#fff3e2', '#4a1a30'))
			},
			{
				aside: 190,
				deep: 0.3,
				size: 1.2,
				wide: 130,
				outside: true,
				art: () =>
					group(-46, 0, 1, L.house('#ffe6c4', '#dba57f', '#7d2f3c', '#ffd98a')) +
					group(34, 0, 1, L.house('#f8d2ac', '#cf926f', '#6d2838', '#ffd98a')) +
					group(-6, 4, 1.12, L.church('#fff0d6', '#dba57f', '#7d2f3c')) +
					group(-28, 14, 1.08, L.house('#ffe6c4', '#dba57f', '#8f3a40', '#ffd98a')) +
					group(20, 16, 1.08, L.house('#fff0d6', '#dba57f', '#7d2f3c', '#ffd98a'))
			},
			{
				aside: 135,
				deep: 0.5,
				size: 1.15,
				wide: 80,
				outside: true,
				art: () => P.cow('#6d2c3a') + group(44, -14, 0.9, P.cow('#8a3b41'))
			},
			{
				aside: 170,
				deep: 0.35,
				size: 1,
				wide: 80,
				outside: true,
				art: () => P.hut('#c2674a', '#6b2f3d', '#e0a070', '#ffe9a6')
			}
		]
	};
	void trees;
	return { fondo };
})();
