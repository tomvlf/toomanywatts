// SPDX-License-Identifier: Apache-2.0
// Prototype 14: draws the plan so far as an island of six-sided tiles, seen from above and in front.
// A tile is 100 wide from corner to corner; light comes from the left.
{
	const { $, hm, n1 } = H;
	const { fill, line } = D;
	const FLAT = 0.66;
	const A = 50;
	const DEEP = 17;
	/** How high today's piece hangs above its place. */
	const UP = 30;
	const corners = [0, 60, 120, 180, 240, 300].map((deg) => {
		const r = (deg * Math.PI) / 180;
		return [A * Math.cos(r), A * Math.sin(r) * FLAT];
	});
	const poly = (points) => `M${points.map((p) => `${n1(p[0])} ${n1(p[1])}`).join('L')}z`;
	const TOP = poly(corners);
	/** Middle of the tile in column q, row r. */
	const spot = (q, r) => [q * 1.5 * A, (r + (Math.abs(q) % 2) / 2) * Math.sqrt(3) * A * FLAT];

	const GROUND = {
		meadow: ['#9fd05b', '#7db244', '#5f9436'],
		wheat: ['#f5cf62', '#d9a93f', '#b98a2d'],
		forest: ['#5fae5b', '#46914a', '#33753b'],
		mountain: ['#8ecb68', '#6faa50', '#558a3e'],
		village: ['#b7dc78', '#8fbd55', '#6f9c40'],
		hill: ['#86c65a', '#67a546', '#4e8537']
	};
	/** The block of land under a tile. */
	const block = (kind) => {
		const [top, left, right] = GROUND[kind];
		const [a, b, c, d] = [corners[3], corners[2], corners[1], corners[0]];
		const wall = (p, q, color) =>
			fill(poly([p, q, [q[0], q[1] + DEEP], [p[0], p[1] + DEEP]]), color);
		const soil = (p, q, color) =>
			fill(
				poly([
					[p[0], p[1] + 5],
					[q[0], q[1] + 5],
					[q[0], q[1] + DEEP],
					[p[0], p[1] + DEEP]
				]),
				color
			);
		return (
			wall(a, b, left) +
			wall(b, c, right) +
			wall(c, d, right) +
			soil(a, b, '#c99262') +
			soil(b, c, '#b17a4e') +
			soil(c, d, '#96643d') +
			fill(TOP, top)
		);
	};
	const shade = (x, y, w) =>
		`<ellipse cx="${n1(x + w * 0.35)}" cy="${n1(y)}" rx="${n1(w)}" ry="${n1(w * 0.42)}" fill="#174a3a" opacity=".22"/>`;
	const pine = (x, y, s) =>
		shade(x, y, 7 * s) +
		line(`M${n1(x)} ${n1(y)}v${n1(-5 * s)}`, '#6b4a33', 2.4 * s) +
		[0, 1, 2]
			.map((i) => {
				const [w, b] = [(9.5 - i * 2.3) * s, y - (4 + i * 7) * s];
				return (
					fill(`M${n1(x - w)} ${n1(b)}L${n1(x)} ${n1(b - 13 * s)}V${n1(b + 1.6 * s)}z`, '#3b8f5a') +
					fill(`M${n1(x + w)} ${n1(b)}L${n1(x)} ${n1(b - 13 * s)}V${n1(b + 1.6 * s)}z`, '#256b47')
				);
			})
			.join('');
	const tree = (x, y, s, [light, dark] = ['#4fa04c', '#35803c']) =>
		shade(x, y, 7 * s) +
		line(`M${n1(x)} ${n1(y)}v${n1(-8 * s)}`, '#6b4a33', 2.4 * s) +
		`<circle cx="${n1(x)}" cy="${n1(y - 14 * s)}" r="${n1(8.5 * s)}" fill="${dark}"/><circle cx="${n1(x - 1.8 * s)}" cy="${n1(y - 15.6 * s)}" r="${n1(6.6 * s)}" fill="${light}"/>`;
	const home = (x, y, s, wall = '#fff6e4', roof = '#e2513c') => {
		// A small house, turned a quarter: a gable side in the light and a long side in the shade.
		const p = (dx, dy, dz) => [
			x + (dx * 0.86 + dy * 0.86) * s,
			y + (dy * 0.42 - dx * 0.42 - dz) * s
		];
		return (
			shade(x + 4 * s, y + 1 * s, 13 * s) +
			fill(poly([p(0, 0, 0), p(0, 10, 0), p(0, 10, 9), p(0, 5, 15), p(0, 0, 9)]), wall) +
			fill(poly([p(0, 10, 0), p(14, 10, 0), p(14, 10, 9), p(0, 10, 9)]), '#e3cfae') +
			fill(poly([p(-1, 11, 8.6), p(15, 11, 8.6), p(15, 5, 15.6), p(-1, 5, 15.6)]), roof) +
			fill(poly([p(-1, -1, 8.6), p(-1, 5, 15.6), p(15, 5, 15.6), p(15, -1, 8.6)]), '#b83c2c') +
			fill(poly([p(0, 3.6, 0), p(0, 6.4, 0), p(0, 6.4, 5.4), p(0, 3.6, 5.4)]), '#51413a') +
			fill(poly([p(4, 10, 3.4), p(6.6, 10, 3.4), p(6.6, 10, 6.4), p(4, 10, 6.4)]), '#51413a') +
			fill(poly([p(9, 10, 3.4), p(11.6, 10, 3.4), p(11.6, 10, 6.4), p(9, 10, 6.4)]), '#51413a')
		);
	};
	const mountain = (big) => {
		const h = big ? 62 : 46;
		return (
			`<ellipse cx="6" cy="8" rx="36" ry="15" fill="#174a3a" opacity=".2"/>` +
			// A smaller shoulder behind, then the peak with its light and dark side.
			fill(`M4 -4L20 ${-h * 0.62}L38 4L24 13z`, '#8d93a8') +
			fill(`M20 ${n1(-h * 0.62)}L38 4L24 13L17 -8z`, '#6b7089') +
			fill(`M-34 6L-6 ${-h}L2 18L-14 16z`, '#b4b9c9') +
			fill(`M-6 ${-h}L26 10L2 18L-2 -12z`, '#7c829a') +
			fill(
				`M-6 ${-h}L${n1(-6 - 28 * 0.42)} ${n1(-h + (h + 6) * 0.42)}L-12 ${n1(-h * 0.62)}L-7 ${n1(-h * 0.48)}L-4 ${n1(-h * 0.6)}z`,
				'#fff'
			) +
			fill(
				`M-6 ${-h}L${n1(-6 + 32 * 0.4)} ${n1(-h + (h + 10) * 0.4)}L2 ${n1(-h * 0.64)}L-4 ${n1(-h * 0.6)}z`,
				'#d9deea'
			) +
			pine(-27, 15, 0.62) +
			pine(-16, 21, 0.72) +
			pine(28, 15, 0.6)
		);
	};
	const windmill = (x, y, s) =>
		shade(x, y, 9 * s) +
		fill(
			`M${x - 7 * s} ${y}L${x - 4.5 * s} ${y - 24 * s}H${x + 4.5 * s}L${x + 7 * s} ${y}z`,
			'#fff6e4'
		) +
		fill(`M${x} ${y}V${y - 24 * s}H${x + 4.5 * s}L${x + 7 * s} ${y}z`, '#e3cfae') +
		fill(
			`M${x - 5.5 * s} ${y - 24 * s}Q${x} ${y - 34 * s} ${x + 5.5 * s} ${y - 24 * s}z`,
			'#e2513c'
		) +
		[20, 110, 200, 290]
			.map((deg) => {
				const r = (deg * Math.PI) / 180;
				const [c, k] = [Math.cos(r), Math.sin(r)];
				const [mx, my] = [x, y - 25 * s];
				return (
					line(
						`M${n1(mx)} ${n1(my)}L${n1(mx + 19 * s * c)} ${n1(my + 19 * s * k)}`,
						'#51413a',
						1.3 * s
					) +
					line(
						`M${n1(mx + 6 * s * c - 2.4 * s * k)} ${n1(my + 6 * s * k + 2.4 * s * c)}L${n1(mx + 18 * s * c - 2.4 * s * k)} ${n1(my + 18 * s * k + 2.4 * s * c)}`,
						'#fff',
						3.6 * s,
						'style="stroke-linecap:butt"'
					)
				);
			})
			.join('');
	const cow = (x, y, s = 1) =>
		`<ellipse cx="${x}" cy="${y}" rx="${4.4 * s}" ry="${2.6 * s}" fill="#fff"/><circle cx="${x + 1}" cy="${y - 0.6}" r="${1.5 * s}" fill="#51413a"/><circle cx="${x - 4.6 * s}" cy="${y - 1.6 * s}" r="${1.7 * s}" fill="#51413a"/>`;
	/** What stands on a tile, by kind of session, with a few versions of each. */
	const props = (kind, v) => {
		if (kind === 'forest')
			return (
				v % 2
					? [
							[-22, -8, 0.95],
							[0, -16, 1],
							[22, -7, 0.95],
							[-32, 5, 0.9],
							[-9, 2, 1.1],
							[13, 4, 1.05],
							[33, 6, 0.85],
							[-17, 18, 1.05],
							[6, 20, 1.1],
							[23, 18, 0.95]
						]
					: [
							[-12, -13, 0.95],
							[14, -14, 1],
							[-29, -1, 0.95],
							[-2, -2, 1.1],
							[27, 0, 1],
							[-20, 13, 1.1],
							[8, 13, 1.05],
							[28, 14, 0.9],
							[-6, 25, 1]
						]
			)
				.map(([x, y, s], i) => (i % 4 === 2 ? tree(x, y, s) : pine(x, y, s)))
				.join('');
		if (kind === 'mountain') return mountain(v % 2 === 0);
		if (kind === 'village')
			return v % 2
				? tree(-30, 2, 0.8) +
						home(-22, -8, 1) +
						home(4, 0, 1.05, '#fff6e4', '#e8903a') +
						tree(-14, 20, 0.85) +
						tree(31, 12, 0.75)
				: home(-6, -14, 0.95, '#fff6e4', '#e8903a') +
						tree(-27, -2, 0.85) +
						home(-24, 9, 1.05) +
						home(6, 12, 0.95) +
						tree(35, 3, 0.7);
		if (kind === 'wheat')
			return (
				`<g clip-path="url(#tile)">${[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => line(`M${-46 + i * 3} ${n1(i * 7.4 - 9)}L${46 + i * 3} ${n1(i * 7.4 + 9)}`, '#e0b244', 2.6)).join('')}</g>` +
				(v % 2 ? tree(-28, -6, 0.75) + tree(30, 14, 0.8) : windmill(22, -4, 1) + tree(-33, 2, 0.7))
			);
		if (kind === 'hill')
			return (
				`<ellipse cx="6" cy="9" rx="36" ry="14" fill="#174a3a" opacity=".18"/>` +
				fill('M-36 8C-28 -34 26 -40 36 8C24 20 -24 20 -36 8z', '#74b84c') +
				fill('M4 -26C20 -24 32 -10 36 8C28 16 14 18 2 17.500C12 6 14 -12 4 -26z', '#579a3c') +
				line('M-24 12C-8 10 10 8 12 2S-14 -4 -12 -10S6 -14 4 -20', '#fff6e4', 3) +
				tree(-26, 14, 0.7) +
				tree(27, 15, 0.75)
			);
		return v % 3 === 0
			? tree(-24, -6, 0.9) + tree(26, -10, 0.8) + cow(-6, 6) + cow(10, 13) + cow(8, -4, 0.9)
			: v % 3 === 1
				? line('M-46 2C-24 -6 -6 10 14 4S34 -8 46 0', '#f3e6bd', 5) +
					tree(-18, -12, 0.95) +
					tree(-4, -16, 0.8) +
					tree(14, 21, 0.9)
				: `<ellipse cx="4" cy="5" rx="21" ry="10" fill="#4fb8cf"/><ellipse cx="1" cy="3.500" rx="14" ry="5.500" fill="#83d3df"/>` +
					tree(-28, 0, 0.9) +
					tree(-19, 15, 0.8) +
					tree(30, -4, 0.8);
	};
	const kindOf = (s) =>
		s.sport === 'run'
			? 'village'
			: s.effort === 'hard'
				? 'mountain'
				: s.effort === 'medium'
					? 'hill'
					: s.min >= 120
						? 'forest'
						: null;
	/** The plan so far, oldest first, from the middle outwards: [column, row, kind, version]. */
	const PAST = [
		[0, 0, 'meadow', 2],
		[0, -1, 'forest', 0],
		[1, -1, 'village', 0],
		[-1, -1, 'wheat', 1],
		[-1, 0, 'mountain', 1],
		[1, 0, 'meadow', 1],
		[0, 1, 'forest', 1],
		[-1, -2, 'hill', 0],
		[1, -2, 'mountain', 0],
		[0, -2, 'mountain', 0],
		[-2, 0, 'forest', 0],
		[2, 0, 'wheat', 0],
		[-2, -1, 'village', 1],
		[2, -1, 'forest', 1],
		[-1, 1, 'wheat', 0],
		[1, 1, 'hill', 1],
		[-2, 1, 'meadow', 0],
		[2, 1, 'village', 1],
		[0, -3, 'forest', 1],
		[-2, -2, 'meadow', 1],
		[1, -3, 'meadow', 0],
		[2, -2, 'meadow', 2],
		[0, 2, 'village', 0],
		[-1, 2, 'meadow', 1],
		[-1, -3, 'wheat', 1],
		[1, 2, 'forest', 0]
	];
	/** This week's own places, by day. */
	const SLOTS = { 1: [1, 2], 3: [0, 3], 5: [2, 2], 6: [-1, 3] };

	const lighthouse = (s) =>
		`<g transform="scale(${s})">${fill('M-34 8C-30 -4 -14 -10 0 -9S30 -5 35 8C28 18 -26 19 -34 8z', '#8d93a8')}${fill('M0 -9C18 -9 30 -5 35 8C30 15 14 17 2 17C10 8 8 -2 0 -9z', '#6b7089')}${fill('M-9 -4L-6 -50H6L9 -4z', '#fff')}${fill('M0 -4V-50H6L9 -4z', '#e1e5ee')}${fill('M-8.200 -16L-7.400 -28H7.400L8.200 -16zM-6.700 -39L-6 -50H6L6.700 -39z', '#e2513c')}${rect(-8, -53, 16, 3.5, '#51413a')}${rect(-5, -63, 10, 10, '#ffd45e')}${fill('M-7 -63L0 -71L7 -63z', '#e2513c')}</g>`;
	const rect = (x, y, w, h, color, more = '') =>
		`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(w)}" height="${n1(h)}" fill="${color}" ${more}/>`;
	const boat = (s) =>
		`<g transform="scale(${s})"><ellipse cx="2" cy="6" rx="19" ry="4" fill="#0c4f68" opacity=".35"/>${fill('M-15 -2H16L10 6H-10z', '#e2513c')}${line('M0 -2V-30', '#51413a', 2)}${fill('M-2 -28V-6H-14z', '#fff')}${fill('M2 -30V-6H16z', '#fff6e4')}</g>`;

	const paint = () => {
		const pic = $('.pic');
		const [w, h] = [pic.clientWidth, pic.clientHeight];
		const wide = innerWidth >= 900;
		const words = $('.words').offsetHeight;
		const low = wide ? h : $('.card').offsetTop;
		const phase = H.phase();
		const week = H.days.slice(0, 7);
		const old = H.known ? PAST.slice(0, -1) : [];
		// Tiles on the water: [column, row, kind, version, day].
		const tiles = old.map((t) => [...t]);
		const ghosts = [];
		let now = null;
		week.forEach((d) => {
			const s = d.did ? { effort: 'easy', sport: 'ride', ...d.s, min: d.did.min } : d.s;
			if (!s && !(d.i === H.T && phase === 'new')) return;
			const [q, r] = SLOTS[d.i] ?? [3, d.i - 3];
			const kind = s ? (kindOf(s) ?? 'meadow') : 'meadow';
			if (d.did) tiles.push([q, r, kind, d.i === 3 ? 0 : 1, d.i]);
			else if (d.i === H.T) now = phase === 'new' ? [0, 0, kind, 0, d.i] : [q, r, kind, 0, d.i];
			else ghosts.push([q, r, kind, 0, d.i, true]);
		});
		const room = low - words - (wide ? 60 : 26);
		const k = Math.min((w - (wide ? 120 : 14)) / 410, room / (wide ? 470 : 500));
		const mid = [w / 2, words + (wide ? 52 : 34) + room * (wide ? 0.52 : 0.485)];
		const place = ([q, r]) => {
			const [x, y] = spot(q, r);
			return [mid[0] + x * k, mid[1] + y * k];
		};
		const put = (t, more = '', body = '') => {
			const [x, y] = place(t);
			return `<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1(k * 1000) / 1000})" ${more}>${body}</g>`;
		};
		const deep = (list) => list.sort((a, b) => place(a)[1] - place(b)[1]);
		const art = [];
		// Shallow water follows the coast.
		const all = [...tiles, ...ghosts, ...(now ? [now] : [])];
		for (const [grow, color] of [
			[2.15, '#2490b0'],
			[1.62, '#3aa9c2'],
			[1.24, '#7fd0d6']
		])
			art.push(
				all
					.map((t) =>
						put(
							t,
							'',
							`<path d="${TOP}" transform="translate(0 ${DEEP * 0.8}) scale(${grow})" fill="${color}" stroke="${color}" stroke-width="16" stroke-linejoin="round"/>`
						)
					)
					.join('')
			);
		// Waves.
		const roll = D.dice(5);
		for (let i = 0; i < (wide ? 26 : 13); i++) {
			const [x, y] = [roll() * w, words + roll() * (low - words)];
			art.push(line(`M${n1(x)} ${n1(y)}q5 -5 10 0t10 0`, '#ffffff', 2, 'opacity=".28"'));
		}
		ghosts.forEach((t) =>
			art.push(
				put(
					t,
					'',
					`<path d="${TOP}" fill="#fff" fill-opacity=".34" stroke="#fff" stroke-width="2.4" stroke-dasharray="7 6" stroke-linejoin="round"/>`
				)
			)
		);
		if (now)
			art.push(
				put(
					now,
					'',
					`<path d="${TOP}" fill="#0c4f68" fill-opacity=".45" stroke="#fff" stroke-width="2.4" stroke-dasharray="7 6" stroke-linejoin="round"/>`
				)
			);
		deep(tiles).forEach((t) => art.push(put(t, '', block(t[2]) + props(t[2], t[3]))));
		if (now)
			art.push(
				`<g class="now">${put(now, '', `<g transform="translate(0 ${-UP}) scale(1.2)"><path d="${TOP}" transform="translate(0 ${DEEP})" fill="none" stroke="#fff" stroke-width="7" stroke-linejoin="round"/><path d="${poly([corners[3], [corners[3][0], corners[3][1] + DEEP], corners[0], [corners[0][0], corners[0][1] + DEEP]])}" stroke="#fff" stroke-width="7"/>${line(TOP, '#fff', 7)}${block(now[2])}${props(now[2], now[3])}</g>`)}</g>`
			);
		// The goal: a lighthouse, and a boat on its way there.
		if (H.known) {
			const rock = wide ? [w - 120, words + 4] : [w - 58, words + 44];
			const s = wide ? 1.25 : 0.85;
			const shore = place([-2, -2]);
			const from = [shore[0] - 30 * k, shore[1] - 34 * k];
			const bow = [from[0] + (rock[0] - from[0]) * 0.22, rock[1] - (wide ? 6 : 14)];
			const share = H.goal.week / H.goal.weeks;
			const q = (t) =>
				[0, 1].map((i) => (1 - t) ** 2 * from[i] + 2 * t * (1 - t) * bow[i] + t * t * rock[i]);
			art.push(
				line(
					`M${n1(from[0])} ${n1(from[1])}Q${n1(bow[0])} ${n1(bow[1])} ${n1(rock[0])} ${n1(rock[1])}`,
					'#fff',
					wide ? 3 : 2.4,
					'stroke-dasharray="1 9" opacity=".8"'
				)
			);
			art.push(
				`<g transform="translate(${n1(rock[0])} ${n1(rock[1])})"><ellipse cx="0" cy="${8 * s}" rx="${46 * s}" ry="${17 * s}" fill="#7fd0d6"/>${lighthouse(s)}</g>`
			);
			const at = q(share);
			art.push(`<g transform="translate(${n1(at[0])} ${n1(at[1])})">${boat(wide ? 1.2 : 0.8)}</g>`);
			const flag = $('.goal');
			flag.style.left = `${n1(Math.min(rock[0], w - flag.offsetWidth / 2 - 10))}px`;
			flag.style.top = `${n1(rock[1] + 20 * s)}px`;
		}
		$('.pic > svg').setAttribute('viewBox', `0 0 ${w} ${h}`);
		$('.pic > svg').innerHTML =
			`<clipPath id="tile"><path d="${TOP}" transform="scale(.93)"/></clipPath>${art.join('')}`;
		// Tiles that open something.
		$('.taps').innerHTML = [
			...tiles.filter((t) => t[4] !== undefined),
			...ghosts,
			...(now ? [now] : [])
		]
			.map((t) => {
				const d = H.days[t[4]];
				const [x, y] = place(t);
				const up = t === now ? UP * k : 0;
				const said = `${d.name}: ${d.did ? 'done, ' : ''}${d.s ? `${d.s.title}, ${hm(d.did?.min ?? d.s.min)}` : 'your first ride'}`;
				return `<button type="button" class="tile" ${d.did && d.did === H.last ? 'data-last' : t === now ? 'data-change' : `data-day="${d.i}"`} aria-label="${said}" style="left:${n1(x)}px;top:${n1(y - up)}px"></button>${t[5] || t === now || d.i === H.T ? `<span class="next${d.i === H.T ? ' today' : ''}" aria-hidden="true" style="left:${n1(x)}px;top:${n1(y + (t === now ? (DEEP * 1.2 + 30) * k - up : d.did ? (DEEP + 24) * k : 0))}px">${d.did ? H.icon.check(14) : ''}${d.short}</span>` : ''}`;
			})
			.join('');
	};
	H.draw(() => {
		const t = S.today();
		const w = H.week();
		$('#main').innerHTML =
			`<section class="pic"><svg aria-hidden="true"></svg><div class="words"><h1>${t.title}</h1><p class="sub">${t.line}</p></div>${
				H.known
					? `<button type="button" class="pill goal" data-go="Coach" aria-label="${H.goal.name}, ${H.goal.days} days">${H.goal.days} days</button>`
					: ''
			}<div class="taps"></div></section><section class="card">${
				H.known
					? `<div class="head"><button type="button" data-go="Calendar"><b>${hm(w.done)}</b> of ${hm(w.plan)}</button><button type="button" data-form><b>${H.form.word}</b></button></div>`
					: ''
			}<div class="act">${t.act}</div>${S.rows(['week', 'form'])}</section>`;
		paint();
	});
	S.fit($('#main'), paint);
}
