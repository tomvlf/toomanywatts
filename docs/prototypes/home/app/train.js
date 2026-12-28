// SPDX-License-Identifier: Apache-2.0
// The shelf of the ride page: every record lies on a turntable, with its needle at the start. The
// ring keeps the intervals of the app: longer is longer, wider is harder. The label in the middle is a small round world
// that tells what kind of ride it is: over the hills, in a room, or outside.
(() => {
	if (A.now || A.page !== 'train') return;
	const { fill, line, n, dice } = D;
	const { range, poplars, trees, cloud, circle, box } = P;
	const { dot, ring } = F;
	/** Something that stands on the edge of the round world, `deg` degrees from the top. */
	const stand = (deg, r, s, art) =>
		`<g transform="rotate(${n(deg)}) translate(0 ${n(-r)}) scale(${Math.round(s * 1000) / 1000})">${art}</g>`;
	/** Hills all around: a wavy edge between the ground and the sky. */
	const hills = (r, high, count, seed, color) => {
		const roll = dice(seed);
		const list = range(count, () => high * (0.35 + roll() * 0.65));
		const at = (a, q) => `${n(Math.sin(a) * q)} ${n(-Math.cos(a) * q)}`;
		let d = '';
		for (let i = 0; i <= 120; i++) {
			const t = (i / 120) * count;
			const [a, b] = [list[Math.floor(t) % count], list[(Math.floor(t) + 1) % count]];
			const f = (1 - Math.cos((t % 1) * Math.PI)) / 2;
			d += `${i ? 'L' : 'M'}${at((i / 120) * 6.2832, r + a + (b - a) * f)}`;
		}
		return fill(`${d}z`, color);
	};
	const peak = (white) =>
		fill('M-13 1L-3 -20L0 -24L4 -18L13 1z', '#c9705a') +
		fill('M0 -24L4 -18L13 1H2L-2 -9z', '#a64f52') +
		fill('M-3 -20L0 -24L4 -18L2 -14L0 -17L-3 -13z', white);
	const cypress = (s) =>
		fill(F.leaf([0, 1], [-0.4, -s * 0.5], [0, -s], s * 0.15), '#7a5a2c') +
		fill(F.leaf([-0.4, 0], [-1, -s * 0.5], [-0.2, -s * 0.9], s * 0.07), '#a07a38');
	/* What the three records tell: hard over the hills, inside, outside. */
	const WORLD = [
		(r, edge, s) =>
			dot([0, 0], edge, '#ffd08a') +
			stand(-52, r + 19 * s, 1, dot([0, 0], 6.4 * s, '#fff3d0')) +
			[-116, -84, 58, 92, 128, 168, 208]
				.map((a, i) => stand(a, r - 1, (0.86 + (i % 3) * 0.16) * s, peak('#fff6e4')))
				.join('') +
			hills(r, 7 * s, 11, 4, '#ef9660') +
			hills(r - 1, 3 * s, 9, 9, '#d9774f') +
			stand(-28, r + 2 * s, 0.42 * s, P.mas('#fff0d6', '#f2c79a', '#c9503c', '#7a5a2c')) +
			[-66, -61, 38, 44, 112, 188, 194, 240]
				.map((a, i) => stand(a, r + 1 * s, s, cypress(12 + (i % 3) * 2.4)))
				.join('') +
			[74, 150, 224, 262]
				.map((a) =>
					stand(a, r + 1 * s, 0.5 * s, trees([[0, 0, 26]], '#8a7434', '#ad9445', '#7a3f2c'))
				)
				.join('') +
			stand(
				6,
				r + 2.4 * s,
				0.168 * s,
				`<g transform="translate(-49.5 -34)">${F.rider('climb', 'man', { water: 0.6 })}</g>`
			),
		(r, edge, s) =>
			dot([0, 0], edge, '#cfe6e2') +
			// Boards on the wall, then the floor.
			line(
				range(36, (i) => {
					const a = (i / 36) * 6.2832;
					return `M${n(Math.sin(a) * r)} ${n(-Math.cos(a) * r)}L${n(Math.sin(a) * edge)} ${n(-Math.cos(a) * edge)}`;
				}).join(''),
				'#bcdad5',
				0.7
			) +
			ring([0, 0], r + 1.2 * s, 3 * s, '#f5fbf9') +
			dot([0, 0], r, '#d9a877') +
			line(
				range(24, (i) => {
					const a = (i / 24) * 6.2832;
					return `M${n(Math.sin(a) * r * 0.4)} ${n(-Math.cos(a) * r * 0.4)}L${n(Math.sin(a) * r)} ${n(-Math.cos(a) * r)}`;
				}).join(''),
				'#c08d5d',
				0.7
			) +
			// A window, a frame, a lamp, a plant, a shelf and the cat.
			[-62, 118, 204]
				.map((a, i) =>
					stand(
						a,
						r + 9 * s,
						s,
						fill(box(-7, -14, 14, 14), '#ffffff') +
							fill(box(-5.6, -12.6, 11.2, 11.2), ['#8fd0ee', '#f7c948', '#8fd0ee'][i]) +
							(i === 1
								? fill('M-5.600 -1.400V-5L-1.500 -9L1.500 -5.500L3 -7L5.600 -4V-1.400z', '#3f8f5f')
								: line('M0 -12.600V-1.400M-5.600 -7H5.600', '#ffffff', 1.1))
					)
				)
				.join('') +
			[-96, 86, 236]
				.map((a) =>
					stand(
						a,
						r,
						0.27 * s,
						line('M0 -14Q-8 -40 -20 -50M0 -14Q4 -44 2 -62M0 -14Q10 -36 24 -48', '#2f6b4a', 2.4) +
							fill(
								F.leaf([-8, -34], [-16, -48], [-26, -56], 9) +
									F.leaf([2, -38], [-1, -56], [3, -74], 9) +
									F.leaf([10, -34], [18, -48], [30, -54], 9) +
									F.leaf([-4, -24], [-16, -30], [-28, -34], 7) +
									F.leaf([5, -24], [18, -28], [30, -32], 7),
								'#3f9160'
							) +
							fill('M-13 -20H13L10 0H-10z', '#e07a4a') +
							fill('M3 -20H13L10 0H1z', '#bf5c33')
					)
				)
				.join('') +
			[-24, 154]
				.map((a) =>
					stand(
						a,
						r,
						0.3 * s,
						line('M0 0V-66', '#5a6373', 3) +
							fill('M-14 -56L-8 -78H8L14 -56z', '#ffd45e') +
							fill('M2 -56V-78H8L14 -56z', '#e9a92c') +
							fill('M-10 0C-10 -4 10 -4 10 0z', '#3a4250')
					)
				)
				.join('') +
			stand(48, r, 0.36 * s, B.other(B.catSits())) +
			stand(
				-38,
				r,
				0.3 * s,
				`<g transform="translate(0 -34)">${B.fan('#fff3ea', '#46606a', '#9ad0cb')}</g>`
			) +
			stand(
				8,
				r + 0.4 * s,
				0.168 * s,
				`<g transform="translate(-49.5 -34)">${F.rider('steady', 'man', { water: 0.6, indoor: true })}</g>`
			),
		(r, edge, s) =>
			dot([0, 0], edge, '#a9dcf2') +
			stand(-64, r + 19 * s, 1, dot([0, 0], 6 * s, '#fff7d6')) +
			[
				[-34, 21],
				[66, 22],
				[146, 21],
				[226, 22]
			]
				.map(([a, up]) => stand(a, r + up * s, 0.4 * s, cloud(-20, 0, 1, '#ffffff', '#cfe6f2')))
				.join('') +
			hills(r, 8 * s, 10, 7, '#8fcf86') +
			hills(r - 1, 3 * s, 8, 3, '#57b06a') +
			stand(-94, r + 2.6 * s, 0.38 * s, P.mill('#b5673f', '#5b3424', '#fff6e2')) +
			stand(98, r + 2 * s, 0.4 * s, P.village('#fff6e2', '#8a6a5a', '#c9503c')) +
			[-40, -34, 34, 40, 46, 172, 178, 184]
				.map((a, i) =>
					stand(a, r + 1.4 * s, s, poplars([[0, 0, 13 + (i % 3) * 2.4]], '#2f7a50', '#4d9b62'))
				)
				.join('') +
			[-122, 70, 128, 206, 246]
				.map((a) =>
					stand(a, r + 1 * s, 0.5 * s, trees([[0, 0, 26]], '#2f7a50', '#58a860', '#6b4a2c'))
				)
				.join('') +
			[-66, 152]
				.map((a) => stand(a, r + 1 * s, 0.36 * s, P.cow(a > 0 ? '#8a5a3c' : '#4a3a34')))
				.join('') +
			stand(
				6,
				r + 2.4 * s,
				0.168 * s,
				`<g transform="translate(-49.5 -34)">${F.rider('steady', 'man', { water: 0.6 })}</g>`
			)
	];
	/* The first record is today's workout, as the app draws it: minutes, color of the zone, power. */
	const [soft, blue, green] = ['#98a2b9', '#5fa8ee', '#5fcf94'];
	const WORKOUT = [
		...range(15, (i) => [i, i + 1, i < 3 ? soft : blue, 0.4 + 0.0118 * i]),
		[15, 35, green, 0.7],
		[35, 40, blue, 0.42],
		[40, 60, green, 0.7],
		[60, 65, blue, 0.44],
		...range(10, (i) => [65 + i, 66 + i, soft, 0.433 - 0.0073 * i])
	];
	const strip = ([from, to, color, power], inner, deep) => {
		const [a, b] = [(from / 75) * 6.28319 - 1.5708, (to / 75) * 6.28319 - 1.5708 - 0.014];
		const q = inner + deep * power;
		const at = (angle, far) => `${n(Math.cos(angle) * far)} ${n(Math.sin(angle) * far)}`;
		const wide = b - a > Math.PI ? 1 : 0;
		return (
			fill(
				`M${at(a, inner)}L${at(a, q)}A${n(q)} ${n(q)} 0 ${wide} 1 ${at(b, q)}L${at(b, inner)}A${n(inner)} ${n(inner)} 0 ${wide} 0 ${at(a, inner)}z`,
				color
			) +
			line(
				`M${at(a + 0.012, q - 1.6)}A${n(q - 1.6)} ${n(q - 1.6)} 0 ${wide} 1 ${at(b - 0.012, q - 1.6)}`,
				'#ffffff',
				1.4,
				'opacity=".4"'
			) +
			line(
				`M${at(a + 0.012, inner + 1.4)}A${n(inner + 1.4)} ${n(inner + 1.4)} 0 ${wide} 1 ${at(b - 0.012, inner + 1.4)}`,
				'#1b0b22',
				1.6,
				'opacity=".22"'
			)
		);
	};
	const discs = A.all('.disc-wrap').map((wrap) => ({ wrap, image: A.one('img', wrap) }));
	discs.forEach(({ wrap, image }, at) => {
		const [w, h] = [parseFloat(image.style.width), parseFloat(image.style.height)];
		/* The sizes of record.ts. */
		const r = Math.min(w, h) / 2 - 16;
		const hub = r * 0.6 - 6;
		const [cx, cy] = [w / 2, h / 2 + 6];
		const [top, low] = [cy - r - 44, cy + r + 30];
		const layer = (art, z) =>
			`<svg class="new" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="position:absolute;left:0;top:0;width:${w}px;height:${h}px;z-index:${z};overflow:visible;pointer-events:none">${art}</svg>`;
		const [deck, deckDefs] = L.shadeDown([
			[0, '#4a2a5a'],
			[0.5, '#3f234d'],
			[1, '#341b41']
		]);
		const [metal, metalDefs] = L.shadeDown([
			[0, '#cbb9d6'],
			[0.45, '#8f7a9f'],
			[0.55, '#b7a3c4'],
			[1, '#6b557b']
		]);
		const slot = (x, y, wide, high, color) =>
			`<rect x="${n(x)}" y="${n(y)}" width="${n(wide)}" height="${n(high)}" rx="${n(Math.min(wide, high) / 2)}" fill="${color}"/>`;
		wrap.insertAdjacentHTML(
			'afterbegin',
			layer(
				deckDefs +
					metalDefs +
					`<rect x="2" y="${n(top + 12)}" width="${n(w - 4)}" height="${n(low - top + 2)}" rx="26" fill="#170a1e" opacity=".55"/>` +
					`<rect x="0" y="${n(top + 7)}" width="${w}" height="${n(low - top)}" rx="26" fill="#25112f"/>` +
					`<rect x="0" y="${n(top)}" width="${w}" height="${n(low - top)}" rx="26" fill="url(#${deck})"/>` +
					`<rect x="1.2" y="${n(top + 1.2)}" width="${n(w - 2.4)}" height="${n(low - top - 2.4)}" rx="25" fill="none" stroke="#7a5590" stroke-width="1.2" opacity=".55"/>` +
					// Start and speed on the left, the slider on the right, a lamp that is on.
					dot([26, low - 27], 13, '#25112f') +
					dot([26, low - 28], 11.4, `url(#${metal})`) +
					dot([26, low - 28], 7.6, '#8f7a9f') +
					line(`M26 ${n(low - 34)}v5`, '#fff4ff', 1.8) +
					slot(48, low - 18, 15, 7, '#25112f') +
					slot(48, low - 18.6, 8, 7, '#cbb9d6') +
					dot([72, low - 14.6], 2.2, '#7df0a8') +
					dot([72, low - 14.6], 4.6, '#7df0a8', 'opacity=".25"') +
					slot(w - 27, low - 78, 8, 58, '#25112f') +
					line(range(7, (i) => `M${n(w - 34)} ${n(low - 72 + i * 7.6)}h4`).join(''), '#7a5590', 1) +
					slot(w - 33, low - 54, 20, 10, '#cbb9d6') +
					line(`M${n(w - 29)} ${n(low - 49)}h12`, '#6b557b', 1.2) +
					// The middle for small records.
					dot([24, top + 26], 10, '#25112f') +
					dot([24, top + 25], 8.6, `url(#${metal})`) +
					dot([24, top + 25], 2.4, '#25112f') +
					// The plate, with its dots.
					dot([cx, cy + 5], r + 8.5, '#1a0b22', 'opacity=".5"') +
					dot([cx, cy], r + 8, `url(#${metal})`) +
					dot([cx, cy], r + 5.4, '#4a3558') +
					fill(
						range(96, (i) => {
							const a = (i / 96) * 6.2832;
							return circle(cx + Math.cos(a) * (r + 3.4), cy + Math.sin(a) * (r + 3.4), 0.95);
						}).join(''),
						'#d9c8e4',
						'opacity=".75"'
					),
				0
			)
		);
		image.style.display = 'none';
		/** Light on the vinyl: two soft wedges, as on a real record. */
		const shine = (deg) =>
			[26, 19, 12, 6]
				.map((wide) => {
					const [a, b] = [((deg - wide) * Math.PI) / 180, ((deg + wide) * Math.PI) / 180];
					return fill(
						`M${n(Math.cos(a) * hub)} ${n(Math.sin(a) * hub)}L${n(Math.cos(a) * (r - 1))} ${n(Math.sin(a) * (r - 1))}A${n(r - 1)} ${n(r - 1)} 0 0 1 ${n(Math.cos(b) * (r - 1))} ${n(Math.sin(b) * (r - 1))}L${n(Math.cos(b) * hub)} ${n(Math.sin(b) * hub)}z`,
						'#ffffff',
						'opacity=".045"'
					);
				})
				.join('');
		const button = (A.phone ? 104 : 132) * 0.5 * (A.phone ? 0.8 : 0.66);
		const world = button + 5;
		const clip = L.id('label');
		const [px, py] = [w - 34, top + 28];
		const [hx, hy] = [cx + 7, cy - r + 9];
		wrap.insertAdjacentHTML(
			'beforeend',
			layer(
				`<g transform="translate(${n(cx)} ${n(cy)})">` +
					dot([0, 0], r, '#1b0b22') +
					range(15, (i) =>
						ring(
							[0, 0],
							hub + 10 + i * 4,
							i % 4 ? 0.6 : 1.2,
							'#ffffff',
							`opacity="${i % 4 ? 0.05 : 0.07}"`
						)
					).join('') +
					shine(-52) +
					shine(128) +
					(at ? '' : WORKOUT.map((piece) => strip(piece, r * 0.6, r - 6 - r * 0.6)).join('')) +
					ring([0, 0], r - 1, 1.6, '#ffffff', 'opacity=".16"') +
					ring([0, 0], r - 4.6, 1, '#000000', 'opacity=".35"') +
					// The label.
					`<clipPath id="${clip}"><circle r="${n(hub - 1)}"/></clipPath>` +
					dot([0, 0], hub, '#fff6e8') +
					`<g clip-path="url(#${clip})">${WORLD[at % 3](world, hub - 2.6, (hub - world) / 34)}</g>` +
					ring([0, 0], hub - 1.3, 2.6, '#fff6e8') +
					ring([0, 0], hub, 0.8, '#1b0b22', 'opacity=".5"') +
					`</g>` +
					// The arm: from its foot in the corner to the start of the ride at the top.
					line(
						`M${n(px + 1)} ${n(py + 4)}C${n(px - 34)} ${n(py + 2)} ${n(hx + 62)} ${n(hy - 6)} ${n(hx + 10)} ${n(hy + 3)}`,
						'#170a1e',
						5,
						'opacity=".4"'
					) +
					dot([px, py + 2], 20, '#25112f', 'opacity=".8"') +
					dot([px, py], 19, `url(#${metal})`) +
					dot([px, py], 14.5, '#5a4069') +
					ring([px, py], 14.5, 1, '#cbb9d6', 'opacity=".5"') +
					line(`M${n(px + 6)} ${n(py)}L${n(px + 22)} ${n(py + 1.5)}`, '#e9dcf0', 4) +
					`<rect x="${n(px + 15)}" y="${n(py - 6.5)}" width="13" height="14" rx="3" fill="#cbb9d6"/><rect x="${n(px + 22)}" y="${n(py - 6.5)}" width="6" height="14" rx="3" fill="#8f7a9f"/>` +
					line(
						`M${n(px + 4)} ${n(py)}C${n(px - 34)} ${n(py - 3)} ${n(hx + 62)} ${n(hy - 12)} ${n(hx + 12)} ${n(hy - 3)}`,
						'#8f7a9f',
						4.6
					) +
					line(
						`M${n(px + 4)} ${n(py - 0.8)}C${n(px - 34)} ${n(py - 3.8)} ${n(hx + 62)} ${n(hy - 12.8)} ${n(hx + 12)} ${n(hy - 3.8)}`,
						'#f3eaf7',
						2.4
					) +
					dot([px, py], 7, '#e9dcf0') +
					dot([px, py], 3, '#6b557b') +
					// Its head, with the needle on the first second of the ride.
					`<g transform="translate(${n(hx)} ${n(hy)}) rotate(-9)">${fill('M16 -8L-8 -7C-10 -7 -11 -6 -11 -4V4C-11 6 -10 7 -8 7L16 5z', '#f3eaf7')}${fill('M16 0L-11 .500V4C-11 6 -10 7 -8 7L16 5z', '#b7a3c4')}${fill('M-8 7L-7 12L-3 7z', '#f0533f')}${line('M2 -5V4M7 -5V4', '#8f7a9f', 1)}${dot([-6, 0], 1.5, '#6b557b')}</g>`,
				2
			)
		);
	});
	A.css(`.album .hit{scale:${A.phone ? 0.8 : 0.66};z-index:3}`);
})();
