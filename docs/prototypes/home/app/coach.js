// SPDX-License-Identifier: Apache-2.0
// Coach: the road to the goal as real land. The hills, the bends and the places of the weeks are
// those of the page itself; only what is drawn on them is new.
(() => {
	if (A.now || A.page !== 'coach') return;
	const { fill, line, n, dice } = D;
	const { inside, dot } = F;
	const { circle, group, range, cloud, birds, pines, trees, grass, hotAir, poly } = P;
	const { one, all } = A;
	const stage = one('.stage');
	const { w, h } = A.box(stage);
	const wide = !A.phone;
	/** How large things are drawn: the land is wider on a computer. */
	const u = wide ? 1.3 : 1;

	/* ---- what the page knows: hills, road and weeks ---- */
	const land = one('#land');
	const hills = all('path', land)
		.filter((p) => p.getAttribute('d').startsWith('M-2 '))
		.map((p) => {
			const list = A.points(p.getAttribute('d')).slice(1, -1);
			return { list, y: A.heightOf(list), color: p.getAttribute('fill') };
		});
	const place = (value, unit = '') =>
		value
			.match(new RegExp(`translate\\(([\\d.]+)${unit},? ([\\d.]+)${unit}\\)`))
			.slice(1)
			.map(Number);
	const [fx, fy] = place(one('#land g').getAttribute('transform'));
	const [rx, ry] = place(one('#rider').style.transform, 'px');
	const stops = all('.stop').map((el) => ({
		el,
		mark: one('i', el),
		...A.box(one('i', el), stage),
		here: el.classList.contains('here'),
		done: el.classList.contains('done')
	}));
	const words = all('.stop span')
		.map((el) => A.box(el, stage))
		.concat([{ x: 0, y: 0, w: wide ? 300 : 230, h: wide ? 110 : 90 }]);
	const beads = all('circle', land).map((c) => ['cx', 'cy', 'r'].map((k) => +c.getAttribute(k)));
	/* The road of road.ts: 1 is the first week. The next stop tells how high the road climbs. */
	const FAR = 2.4;
	const [mid, reach] = [w / 2, Math.min(wide ? 210 : 104, w * 0.26)];
	const here = Math.round((2 * Math.PI - Math.asin((mid - rx) / reach)) / 0.75);
	const next = stops.find((s) => !s.here && !s.done);
	const rise = (ry - next.y - next.h / 2) * (1 + FAR);
	const step = rise / FAR;
	const spot = (d) => {
		const s = d >= 0 ? FAR / (d + FAR) : Math.min(1.5, 1 - d * 0.18);
		return {
			d,
			s,
			x: mid + reach * Math.sin((here + d) * 0.75) * Math.min(1, s),
			y: d >= 0 ? ry - (rise * d) / (d + FAR) : ry - step * d,
			w: 10.5 * u * s
		};
	};
	const end = ((ry - fy) * FAR) / (rise - (ry - fy));
	/* The place on the road at one height of the page. */
	const onRoad = (y) => spot(y > ry ? (ry - y) / step : ((ry - y) * FAR) / (rise - (ry - y)));
	/** Whether a thing of this size keeps clear of the road, the weeks and the words. */
	const free = (x, y, wide2, high) => {
		for (const k of [0, 0.5, 1]) {
			const r = onRoad(Math.max(fy + 2, y - high * k * 0.6));
			if (Math.abs(r.x - x) < wide2 + r.w * 1.5 + 3) return false;
		}
		const hit = (b, pad) =>
			x + wide2 > b.x - pad &&
			x - wide2 < b.x + b.w + pad &&
			y > b.y - pad &&
			y - high < b.y + b.h + pad;
		return !words.some((b) => hit(b, 4)) && !stops.some((b) => hit(b, 6));
	};

	/* ---- the far land ---- */
	const horizon = hills[0].y(0);
	const top = fy - 70 * u;
	const far =
		L.sky(w, h, '#ffc65c', '#ffd98f', '#ffeec6') +
		L.sun(w * 0.76, top + 20 * u, 50 * u, '#fff6dc', '#fff1c9') +
		cloud(w * 0.02, top + 26 * u, 1.5 * u, '#fff3d4', '#ffe4b0') +
		cloud(w * 0.52, top - 26 * u, 0.95 * u, '#fff3d4') +
		cloud(w * 0.86, top + 58 * u, 1.1 * u, '#fff3d4', '#ffe4b0') +
		birds(
			[
				[w * 0.42, top + 12 * u],
				[w * 0.45, top + 18 * u],
				[w * 0.39, top + 20 * u]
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
					y: top + 30 * u + dy * u,
					base: horizon + 40 * u,
					left: w * l,
					right: w * r,
					seed,
					tones: ['#ffcb87', '#fcb873', '#f29f68', '#e98d5e'],
					snow: ['#fff8e8', '#ffdcb2'],
					cap: 0.36
				})
			)
			.join('') +
		group(w * (wide ? 0.2 : 0.17), top + 4 * u, 0.9 * u, hotAir());

	/* ---- the hills, from the goal to here ---- */
	const DARK = '#3c1230';
	/* Hill 0 is the goal; the others stand 1.35 weeks apart, as in road.ts. */
	const last = Math.floor((Math.round(here + end) - 0.9) / 1.35);
	const placeOf = (j) => (j ? (last - j + 1) * 1.35 + 0.35 - here : end);
	/* On every hill lies the road from the top of the hill before it up to its own top. */
	const segments = hills.map((_, j) => [j + 1 < hills.length ? placeOf(j + 1) : -1.9, placeOf(j)]);
	const paved = (from, to) => {
		const list = [];
		for (let d = from; d < to + 0.049; d += 0.05) list.push(spot(Math.min(d, to)));
		return list;
	};
	const ribbon = (from, to) => {
		const [a, b] = [Math.max(from, -1.9), Math.min(to, end)];
		if (b - a < 0.02) return '';
		const old = a < 0 ? paved(a, Math.min(0, b)) : null;
		const now = b > 0 ? paved(Math.max(0, a), b) : null;
		const tone = (s) =>
			s > 0.8 ? ['#c98a80', '#ffe9c9'] : s > 0.5 ? ['#dca083', '#fff0d3'] : ['#f0c193', '#fff4df'];
		return (
			(now
				? (() => {
						const [top2, edge] = tone(now[0].s);
						return (
							fill(L.ribbon(now, 1.42), '#5a1f38', 'opacity=".32" transform="translate(0 2.200)"') +
							fill(L.ribbon(now, 1.26), edge) +
							fill(L.ribbon(now, 0.98), top2) +
							fill(L.dashes(now), edge)
						);
					})()
				: '') +
			// Where you have been the road is bright, with the trace of your wheels.
			(old
				? fill(L.ribbon(old, 1.42), '#2a0c22', 'opacity=".4" transform="translate(0 2.200)"') +
					fill(L.ribbon(old, 1.26), '#fff6e6') +
					fill(L.ribbon(old, 1), '#ffe2b6') +
					fill(L.ribbon(old, 0.1), '#e9b98a')
				: '')
		);
	};
	/* Houses, animals and people take their places first; the trees grow around them. */
	const houses = {};
	hills.forEach((hill, j) => (houses[j] = extras(j, hill)));
	const land2 = hills
		.map((hill, j) => {
			const s = Math.min(1.1, spot(placeOf(j)).s);
			const below = hills[j + 1]?.y ?? (() => h);
			const roll = dice(40 + j);
			const shape = `M-2 ${h}L${hill.list.map(([x, y]) => `${x} ${y}`).join('L')}V${h}z`;
			const crossing = onRoad(hill.y(onRoad(hill.y(mid)).x));
			/* The side of the hill away from the sun lies in the shade. */
			const shade = poly([
				[crossing.x + 4, hill.y(crossing.x) - 2],
				[crossing.x + 26 * s * u, hill.y(crossing.x) + 22 * s * u],
				[crossing.x + 12 * s * u, hill.y(crossing.x) + 60 * s * u],
				[crossing.x + 60 * s * u, hill.y(crossing.x) + 130 * s * u],
				[crossing.x + 50 * s * u, h],
				[w + 10, h],
				[w + 10, 0]
			]);
			let art =
				fill(shape, hill.color) +
				inside(
					shape,
					(j < 7 ? fill(shade, DARK, `opacity="${j < 3 ? 0.13 : 0.09}"`) : '') +
						line(
							`M${hill.list.map(([x, y]) => `${x} ${n(y + 1.2 * u)}`).join('L')}`,
							'#ffd9a0',
							n((1.4 + 2.2 * s) * u),
							`opacity="${n(0.5 - s * 0.22)}"`
						)
				);
			const deep = (x) => Math.max(8, below(x) - hill.y(x));
			/* Grass and stones, larger when they are near. */
			art += L.tufts(
				hill.y,
				0,
				w,
				Math.max(26, deep(mid)),
				wide ? 90 : 46,
				60 + j,
				DARK,
				(0.5 + s) * u * 0.9,
				(x, y) => y < below(x) + 6 && Math.abs(onRoad(y).x - x) > 26 * s * u
			).replace('fill="none"', 'fill="none" opacity=".2"');
			/* Trees in groups: pines high up, round trees near the villages. */
			const count = [0, 0, 9, 14, 20, 20, 16, 11, 8, 0][j] * (wide ? 1.7 : 1);
			const tall = (12 + 64 * s) * u;
			const wood = range(Math.round(count), () => {
				const side = roll() > 0.5;
				const x = side ? w * (0.62 + roll() * 0.42) : w * (roll() * 0.4 - 0.03);
				const y = hill.y(x) + 3 + roll() * deep(x) * 0.8;
				return [x, y, tall * (0.75 + roll() * 0.5)];
			})
				.filter(([x, y, t]) => free(x, y, t * 0.24, t))
				.sort((a, b) => a[1] - b[1]);
			const green = [
				['#a94c43', '#c4634a'],
				['#a94c43', '#c4634a'],
				['#9a4140', '#b85846'],
				['#8c3a3f', '#ac4f45'],
				['#7b3140', '#9a4444'],
				['#6a2a3c', '#873a42'],
				['#5c2338', '#76323f'],
				['#4b1b32', '#65293a'],
				['#3a142a', '#541f34'],
				['#2a0c20', '#3f1529']
			][j];
			art += pines(wood, green[0], green[1]);
			return art + ribbon(...segments[j]) + (houses[j] ?? '');
		})
		.join('');
	/** Houses, animals and people that belong to one hill. */
	function extras(j, hill) {
		const put = (x, dy, k, art, wide2 = 14, high = 30) => {
			const y = hill.y(x) + dy;
			if (!free(x, y, wide2 * k, high * k)) return '';
			words.push({ x: x - wide2 * k, y: y - high * k, w: wide2 * 2 * k, h: high * k });
			return group(x, y, n(k), art);
		};
		const [a, b] = [w / 100, 0.55 * u];
		if (j === 3)
			return put(80 * a, 7, 0.34 * u, P.hut('#c2674a', '#6b2f3d', '#e0a070', '#ffe9a6'), 22, 34);
		if (j === 4)
			return [
				[8, 9, 0.5, L.house('#ffe6c4', '#dba57f', '#7d2f3c', '#ffd98a')],
				[25, 9, 0.5, L.house('#f8d2ac', '#cf926f', '#6d2838', '#ffd98a')],
				[17, 11, 0.56, L.church('#fff0d6', '#dba57f', '#7d2f3c')],
				[12.5, 15, 0.54, L.house('#ffe6c4', '#dba57f', '#8f3a40', '#ffd98a')],
				[22, 16, 0.54, L.house('#fff0d6', '#dba57f', '#7d2f3c', '#ffd98a')]
			]
				.map(([x, dy, k, art]) => put(x * a * (wide ? 0.8 : 1), dy * u, k * u, art, 8, 20))
				.join('');
		if (j === 5)
			return put(
				87 * a,
				18 * u,
				b * 1.05,
				L.chalet('#a94d3c', '#4f1c30', '#e9b98c', '#ffe39a'),
				26,
				40
			);
		if (j === 6)
			return (
				put(11 * a, 20 * u, 0.62 * u, L.sheep('#ffe9d2', '#4a1a30'), 10, 12) +
				put(17 * a, 27 * u, 0.7 * u, L.sheep('#fff3e2', '#4a1a30'), 10, 12) +
				put(7 * a, 31 * u, 0.74 * u, L.sheep('#fff3e2', '#4a1a30'), 10, 12)
			);
		if (j === 7)
			return (
				put(80 * a, 62 * u, 1.02 * u, P.cow('#6d2c3a'), 20, 18) +
				put(95 * a, 40 * u, 0.86 * u, P.cow('#8a3b41'), 20, 18)
			);
		return '';
	}

	/* ---- the goal, the coming weeks and you ---- */
	const goal =
		L.people(
			fx - 21 * u,
			fx - 8 * u,
			3,
			['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'],
			0.62 * u,
			() => fy + 1
		) +
		L.people(
			fx + 9 * u,
			fx + 22 * u,
			8,
			['#7d2f3c', '#e2694a', '#5b2140', '#fbd08a'],
			0.62 * u,
			() => fy + 1
		) +
		group(fx, fy + 2, 0.3 * u, L.arch('#e5301f', '#b0221a')) +
		group(fx - 19 * u, fy + 2, 0.5 * u, L.flag('#fbb13c')) +
		group(fx + 25 * u, fy + 2, 0.5 * u, L.flag('#1d8388'));
	/* A week is a stone beside the road, as tall as its hours. */
	const stone = (high, done) =>
		group(
			0,
			0,
			n(high / 36),
			done ? L.milestone('#3d8f6b', '#fffaf0', '#e9d8c4', '#2c6f52') : L.milestone()
		);
	const later = beads
		.map(([x, y, r]) => {
			const beside = (x > mid ? 1 : -1) * (onRoad(y).w * 1.3 + r * 0.8);
			return `<g transform="translate(${n(x + beside)} ${n(y + r * 0.9)})">${stone(Math.max(5.5, r * 2.2))}</g>`;
		})
		.reverse()
		.join('');
	const foot = spot(-0.2);
	const you = `<g transform="translate(${n(foot.x)} ${n(foot.y)}) scale(${n(0.56 * u * 100) / 100}) translate(0 -34)" style="color:#1d0818">${B.behindShadow()}${B.behind('man')}</g>`;
	const ground = hills[hills.length - 1];
	const front =
		grass(
			range(wide ? 46 : 22, (i) => {
				const x = (i * w) / (wide ? 45 : 21);
				return [x, ground.y(x) + 3, (12 + ((i * 7) % 9)) * u];
			}).filter(([x, y]) => Math.abs(onRoad(y).x - x) > 24 * u),
			'#2a0c20'
		) +
		pines(
			wide
				? [
						[w * 0.02, h * 0.93, 210],
						[w * 0.1, h * 0.97, 150],
						[w * 0.95, h * 0.95, 240],
						[w * 0.86, h * 0.985, 160],
						[w * 0.78, h * 1.02, 130]
					]
				: [
						[w * 0.96, ry + 112, 128],
						[w * 0.86, ry + 122, 92],
						[w * 0.02, ry + 118, 96]
					],
			'#260a1d',
			'#3f1529'
		);
	const svg = A.replace(land, w, h, far + land2 + goal + later + front);
	one('#far').style.display = 'none';
	svg.style.overflow = 'hidden';
	one('#rider').remove();
	/* You ride on top of the stones. */
	const me = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	me.setAttribute('viewBox', `0 0 ${w} ${h}`);
	me.setAttribute('class', svg.getAttribute('class'));
	me.innerHTML = you;
	me.style.pointerEvents = 'none';
	one('#stops').after(me);
	for (const s of stops) {
		if (s.here) {
			s.mark.style.cssText = 'background:none;box-shadow:none';
			continue;
		}
		const number = s.mark.innerHTML;
		const high = s.h * 1.16;
		/* The stone stands beside the road, on the side of its hours. */
		const aside =
			(s.el.classList.contains('left') ? -1 : 1) * (onRoad(s.y + s.h).w * 1.3 + s.w * 0.36);
		one('span', s.el).style.transform = `translateX(${n(aside * 0.8)}px)`;
		s.mark.style.cssText =
			'background:none;box-shadow:none;position:relative;color:#4c1430;transform:translateX(' +
			n(aside) +
			'px)';
		s.mark.innerHTML = `<svg viewBox="-20 -36 40 38" style="position:absolute;left:50%;bottom:-12%;width:${n(high * 1.05)}px;height:${n(high)}px;transform:translateX(-50%);overflow:visible" aria-hidden="true">${s.done ? L.milestone('#3d8f6b', '#fffaf0', '#e9d8c4', '#2c6f52') : L.milestone()}</svg><b style="position:relative;top:${n(high * 0.12)}px;font-size:${n(Math.max(12, s.h * 0.42))}px;font-weight:800">${number}</b>`;
	}

	/* ---- the whole season as one hill, beside the road on a computer ---- */
	const card = one('svg[aria-label="Your season as a climb"]');
	if (!card || !card.getBoundingClientRect().width) return;
	const [, , cw, ch] = card.getAttribute('viewBox').split(' ').map(Number);
	const own = all('path', card).map((p) => ({
		d: p.getAttribute('d'),
		color: p.getAttribute('fill') ?? '',
		dash: p.getAttribute('stroke-dasharray'),
		stroke: p.getAttribute('stroke')
	}));
	const [ex, ey] = place(one('g', card).getAttribute('transform'));
	const layers = own.filter((p) => /ground-/.test(p.color));
	const ridden = own.filter((p) => p.stroke && !p.dash && /^M[\d.]+ [\d.]+L/.test(p.d))[0];
	const coming = own.find((p) => p.dash);
	const all2 = [...(ridden ? A.points(ridden.d) : []), ...A.points(coming.d)];
	const ground2 = A.heightOf(all2);
	const [gx, gy] = all2[all2.length - 1];
	const done2 = ridden ? A.points(ridden.d).filter(([x]) => x < ex - 2) : [];
	const text = all('text', card)
		.map((el) => el.outerHTML)
		.join('');
	const roll = dice(5);
	const wood = range(46, () => [roll() * cw, 0, 9 + roll() * 9])
		.map(([x, , t]) => [x, ground2(x) + 14 + roll() * 26, t])
		.filter(([, y]) => y < ch - 36)
		.sort((a, b) => a[1] - b[1]);
	const track = (list) => `M${list.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
	A.replace(
		card,
		cw,
		ch,
		L.sky(cw, ch, '#ffc65c', '#ffe3a8') +
			L.sun(cw * 0.72, 34, 24, '#fff6dc', '#fff1c9') +
			cloud(18, 34, 0.8, '#fff3d4') +
			cloud(cw * 0.42, 24, 0.6, '#fff3d4') +
			[
				[0.16, 34, 0.24, 0.26, 12],
				[0.5, 50, 0.2, 0.2, 21],
				[0.93, 30, 0.26, 0.3, 5]
			]
				.map(([x, y, l, r, seed]) =>
					L.peak({
						x: cw * x,
						y,
						base: 118,
						left: cw * l,
						right: cw * r,
						seed,
						tones: ['#ffcb87', '#fcb873', '#f29f68', '#e98d5e'],
						snow: ['#fff8e8', '#ffdcb2'],
						cap: 0.36
					})
				)
				.join('') +
			layers
				.map((p, i) => fill(p.d, p.color) + (i === 0 ? pines(wood, '#7b2f3c', '#9d4642') : ''))
				.join('') +
			line(track(all2.map(([x, y]) => [x, y + 2.4])), '#4c2238', 7, 'opacity=".35"') +
			line(track(all2), '#dca083', 6.4) +
			line(track(all2), '#fff0d3', 0.9, 'stroke-dasharray="4 5"') +
			(ridden
				? line(
						`M-8 ${n(done2[0][1])}L${track(done2).slice(1)}L${n(ex)} ${n(ground2(ex))}`,
						'#fff0d3',
						6.4
					)
				: '') +
			group(gx - 4, gy + 2, 0.32, L.arch('#e5301f', '#b0221a')) +
			group(gx - 24, gy + 1, 0.46, L.flag('#fbb13c')) +
			`<g transform="translate(${n(ex)} ${n(ground2(ex) - 2)}) scale(.23) translate(-50 -34)">${F.rider('steady', 'man', { water: 0.5 })}</g>` +
			text
	);
	void ey;
	void circle;
	void trees;
	void dot;
})();
