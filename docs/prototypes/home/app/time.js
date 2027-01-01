// SPDX-License-Identifier: Apache-2.0
// The Time machine: today beside a year ago. Every picture keeps what the app measures: the edge
// between shadow and sun, the place of both riders on the road, the power at every length of time
// and the two bottles (large is fit, full is fresh).
globalThis.TIME = (() => {
	const { fill, line, n } = D;
	const { range, group, cloud, birds, pines, trees, grass, circle, poly } = P;
	/** You: on the bike, or on foot on the pages about running. */
	const me = (run, pose, who, more) => (run ? F.runner(who) : F.rider(pose, who, more));
	/** On a slope a bike leans with the road; a runner stays upright. */
	const onSlope = (run, y, x, k) =>
		run
			? `translate(${n(x - 50 * k)} ${n(y(x) + 1.5 * k)}) scale(${n(k * 1000) / 1000}) translate(0 -34)`
			: L.ride(y, x, k);

	/* ---- the climbs and the races ---- */
	/** A strip along the road, `out` pixels wider and `down` pixels lower. */
	const strip = (road, out = 0, down = 0, scale = 1) => {
		const [l, r] = [[], []];
		road.forEach((p, i) => {
			const [q, s] = [road[Math.max(0, i - 1)], road[Math.min(road.length - 1, i + 1)]];
			const long = Math.hypot(s.x - q.x, s.y - q.y) || 1;
			const half = p.w * scale + out;
			const [dx, dy] = [((s.y - q.y) / long) * half, ((q.x - s.x) / long) * half];
			l.push([p.x + dx, p.y + dy + down]);
			r.push([p.x - dx, p.y - dy + down]);
		});
		return P.poly([...l, ...r.reverse()]);
	};
	/** The whole road: its edge, its surface and its white line. */
	const way = (road, c, u) =>
		fill(strip(road, 1.3 * u, 2.4 * u), c.edge) +
		fill(strip(road, 0.9 * u, 0), c.edge) +
		fill(strip(road, 0, 1.3 * u), c.low) +
		fill(strip(road, 0, 0, 0.96), c.top) +
		line(
			`M${road.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`,
			c.dash,
			0.8 * u,
			`stroke-dasharray="${n(5 * u)} ${n(6 * u)}"`
		);
	/**
	 * One place of `worlds.js` as a picture of w by h pixels. `road` is the middle and half the width
	 * of the road, from the start to the flag, as { x, y, w }; it lies in a box that starts `top`
	 * pixels below the top of the picture. `mount` is the mountain that the road climbs: the x and
	 * the top of its peak, the height of its foot and half its width. `u` is the size of things.
	 */
	const place = (id, { w, h: full, top: down = 0, u, road, mount = null }) => {
		const h = full - down;
		const end = [road[road.length - 1].x, road[road.length - 1].y];
		const sparse = road.filter((_, i) => i % 6 === 0);
		/** Whether a thing of size r keeps clear of the road. */
		const free = (x, y, r) => sparse.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (r + p.w) ** 2);
		const top = end[1] - 2 * u;
		const f = {
			w,
			h,
			u,
			road,
			end,
			free,
			mount: mount ?? { x: end[0], top, base: h, half: 290 * u }
		};
		const art = WORLDS[id](f);
		const [name, defs] = L.shadeDown([
			[0, art.sky[0]],
			[0.36, art.sky[0]],
			[0.56, art.sky[1]],
			[0.86, art.sky[2]],
			[1, art.sky[2]]
		]);
		return (
			`${defs}<rect width="${w}" height="${full}" fill="url(#${name})"/><g transform="translate(0 ${n(down)})">` +
			art.back +
			art.land +
			art.mark +
			way(road, art.road, u) +
			(art.after ?? '') +
			(art.gate ? art.gate : group(end[0], end[1], 0.7 * u, L.flag(art.flag[0], art.flag[1], 46))) +
			art.fore +
			'</g>'
		);
	};
	/** A rider in the colors of the shade, for a year ago. */
	const blendHex = (a, b, share) =>
		`#${[1, 3, 5]
			.map((i) =>
				Math.round(
					parseInt(a.slice(i, i + 2), 16) * (1 - share) + parseInt(b.slice(i, i + 2), 16) * share
				)
					.toString(16)
					.padStart(2, '0')
			)
			.join('')}`;
	/** The colors of a person, mixed with one other color: somebody in the shade. */
	const tint = (who, color, share) =>
		Object.fromEntries(
			Object.entries(F.WHO[who]).map(([key, v]) => [
				key,
				/^#[0-9a-f]{6}$/i.test(v) ? blendHex(v, color, share) : v
			])
		);
	F.WHO.shade = tint('man', '#4c2238', 0.74);
	/** The land under a line, down to `floor`. */
	const land = (y, w, floor, color) => fill(L.under(y, -10, w + 10, floor), color);

	/* ---- the numbers: the road is the crest between the shadow side and the sunny side ---- */
	/**
	 * `road` is the crest as { x, y, w } from the top down; `rows` are the numbers from the top down:
	 * the height `y` of each, and in x the end of its label (`left`), the start of the number of today
	 * (`right`) and the end of the number of a year ago (`then`).
	 */
	const numbers = ({ w, h, road, rows, run = false }) => {
		const u = w > 500 ? 1.7 : 1;
		const half = road.length;
		const [x0, y0] = [road[0].x, road[0].y];
		/** The place on the crest at one height. */
		const at = (y) => road.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a));
		const shade = D.id('shade');
		/** The far edge of the sunny side; the dark side keeps the edge of the app. */
		const rim = L.waves(6, [
			[3.4 * u, 34 * u],
			[1.6 * u, 13 * u]
		]);
		/** The top of the sunny side at x. */
		const sunny = (x) => y0 - (17 * u * (x - x0)) / (w - x0) + (x > x0 + 6 * u ? rim(x) : 0);
		/** A side ridge that runs down from the crest: a lit back and a shaded flank. */
		const rib = (y, dir, drop, thick, light, dark) => {
			const p = at(y);
			const long = dir > 0 ? w - p.x + 20 : p.x + 20;
			const [px, py] = [p.x + dir * p.w * 0.6, p.y];
			/** A place on the side ridge: `a` of its length, `b` of the way down. */
			const q = (a, b, extra = 0) => `${n(px + dir * long * a)} ${n(py + drop * b + extra)}`;
			return (
				fill(
					`M${q(0, 0)}C${q(0.22, 0.02)} ${q(0.5, 0.3)} ${q(1, 1)}V${n(py + drop + thick * 2.6)}C${q(0.6, 0.62, thick * 1.9)} ${q(0.3, 0.3, thick * 1.3)} ${q(0, 0, thick)}z`,
					dark
				) +
				fill(
					`M${q(0, 0)}C${q(0.22, 0.02)} ${q(0.5, 0.3)} ${q(1, 1)}V${n(py + drop + thick * 0.9)}C${q(0.62, 0.52, thick * 0.6)} ${q(0.32, 0.2, thick * 0.4)} ${q(0, 0)}z`,
					light
				)
			);
		};
		/** A few side ridges under each other. */
		const ribs = (dir, count, light, dark) =>
			range(count, (i) => {
				const y = y0 + ((i + 0.35) / count) * (h - y0) * 0.98;
				const near = (y - y0) / (h - y0);
				return rib(y, dir, (34 + 56 * near) * u, (9 + 20 * near) * u, light, dark);
			}).join('');
		const roll = D.dice(11);
		/** Whether a thing of size r keeps clear of the crest. */
		const free = (x, y, r) => road.every((p) => (p.x - x) ** 2 + (p.y - y) ** 2 > (r + p.w) ** 2);
		/** Pines on the dark side, between the numbers and the road. */
		const wood = range(90, () => {
			const y = y0 + 6 * u + roll() ** 0.8 * (h - y0);
			return [roll() * at(y).x, y, (8 + (24 * (y - y0)) / (h - y0)) * u * (0.8 + roll() * 0.4)];
		})
			.filter(
				([x, y, s]) =>
					free(x, y, s * 0.3 + 3 * u) &&
					free(x, y - s * 0.6, s * 0.2 + 3 * u) &&
					rows.every((r) => Math.abs(y - s * 0.45 - r.y) > 11 * u + s * 0.4 || x > r.then + 10 * u)
			)
			.sort((a, b) => a[1] - b[1]);
		/** One thing to see on the sunny side beside every number. */
		const mid = (i, share = 0.5) => rows[i].left + (rows[i].right - rows[i].left) * share;
		/** Cypresses; each [x, y, height]. */
		const cypress = (list) =>
			fill(
				list
					.map(([x, y, s]) => F.leaf([x, y], [x, y - s * 0.5], [x + s * 0.02, y - s], s * 0.15))
					.join(''),
				'#7a5a2c'
			) +
			fill(
				list
					.map(([x, y, s]) =>
						F.leaf(
							[x - s * 0.05, y - s * 0.06],
							[x - s * 0.06, y - s * 0.5],
							[x + s * 0.01, y - s * 0.94],
							s * 0.075
						)
					)
					.join(''),
				'#a07a38'
			);
		/** Olive trees; each [x, y, height]. */
		const olive = (list) =>
			list
				.map(([x, y, s]) =>
					group(x, y, s / 26, trees([[0, 0, 26]], '#8a7434', '#ad9445', '#7a3f2c'))
				)
				.join('');
		/** A field of stubble that lies on the slope. */
		const wheat = (x, y, wide, rowsCount, s) =>
			`<g transform="rotate(8 ${n(x + wide / 2)} ${n(y)})">${fill(`M${n(x)} ${n(y)}q${n(wide * 0.5)} ${n(-7 * s)} ${n(wide)} ${n(-1 * s)}l${n(9 * s)} ${n(rowsCount * 4.4 * s)}q${n(-wide * 0.55)} ${n(-6 * s)} ${n(-wide - 20 * s)} ${n(2 * s)}z`, '#ffc56f')}${line(range(rowsCount * 2, (i) => `M${n(x - (i * 10 * s) / (rowsCount * 2))} ${n(y + (i + 0.6) * 2.2 * s)}q${n(wide * 0.5)} ${n(-7 * s)} ${n(wide + (i * 14 * s) / (rowsCount * 2))} ${n(-0.6 * s)}`).join(''), '#e8964a', 0.9 * s)}</g>`;
		const c = u;
		/* Beside each number; a runner has six numbers instead of seven. */
		const things = [
			// A farm between cypresses, far away.
			() =>
				wheat(mid(0, 0.08), rows[0].y + 4 * c, 40 * c, 3, 0.8 * c) +
				cypress([
					[mid(0, 0.5), rows[0].y + 4 * c, 18 * c],
					[mid(0, 0.56), rows[0].y + 5 * c, 22 * c],
					[mid(0, 0.86), rows[0].y + 8 * c, 15 * c]
				]) +
				group(
					mid(0, 0.69),
					rows[0].y + 7 * c,
					0.54 * c,
					P.mas('#fff0d6', '#f2c79a', '#c9503c', '#7a5a2c')
				),
			() =>
				olive([
					[mid(1, 0.16), rows[1].y + 2 * c, 18 * c],
					[mid(1, 0.32), rows[1].y + 5 * c, 22 * c]
				]) +
				group(mid(1, 0.6), rows[1].y + 8 * c, 0.56 * c, P.cow('#8a4632')) +
				group(mid(1, 0.82), rows[1].y + 13 * c, 0.64 * c, P.cow('#5b2f3a')),
			// Hay, sheep, and trees that get bigger.
			() =>
				wheat(mid(2, 0.3), rows[2].y + 2 * c, 62 * c, 4, 1 * c) +
				group(mid(2, 0.46), rows[2].y + 12 * c, 0.78 * c, P.bale('#ffd98c', '#f0ae55', '#c47a35')) +
				group(mid(2, 0.72), rows[2].y + 17 * c, 0.86 * c, P.bale('#ffd98c', '#f0ae55', '#c47a35')),
			() =>
				cypress([
					[mid(3, 0.12), rows[3].y + 8 * c, 32 * c],
					[mid(3, 0.2), rows[3].y + 11 * c, 38 * c]
				]) +
				group(mid(3, 0.56), rows[3].y + 14 * c, 0.95 * c, L.sheep('#fff6e6', '#5b2f3a')) +
				group(mid(3, 0.78), rows[3].y + 18 * c, 1.05 * c, L.sheep('#fff6e6', '#5b2f3a')),
			() => olive([[Math.min(mid(4, 0.86), rows[4].right - 18 * c), rows[4].y + 14 * c, 36 * c]]),
			() => wheat(mid(5, 0.08), rows[5].y - 4 * c, 96 * c, 5, 1.3 * c),
			() =>
				olive([[mid(6, 0.3), rows[6].y + 10 * c, 54 * c]]) +
				grass(
					range(18, (i) => [
						mid(6, 0) + (i * 7.4 + ((i * 5) % 4)) * c,
						h - ((i * 7) % 9) * c,
						(8 + ((i * 3) % 6)) * c
					]),
					'#d27a41'
				) +
				P.poppies(
					range(9, (i) => [
						mid(6, 0.45) + i * 8 * c,
						h - (4 + ((i * 7) % 12)) * c,
						(7 + (i % 3)) * c
					])
				)
		]
			.slice(0, rows.length)
			.map((draw) => draw())
			.join('');
		const [rideNow, rideThen] = [w * 0.845, w * (w > 500 ? 0.41 : 0.16)];
		const dark = L.waves(3, [[1.2 * u, 40 * u]]);
		/* The dark side ends where the app lets it end. */
		const back = (x) => {
			const t = P.clamp((x0 - x) / x0, 0, 1);
			return (
				y0 -
				20 * u * (3 * t * (1 - t) ** 2 * 1.3 + 3 * t * t * (1 - t) * 0.95 + t ** 3) +
				dark(x) * t
			);
		};
		return (
			`<defs><clipPath id="${shade}">${fill(poly([[-10, h + 10], ...range(41, (i) => [(x0 * i) / 40, back((x0 * i) / 40)]), ...road.map((p) => [p.x, p.y]), [road[half - 1].x, h + 10]]), '#000')}</clipPath></defs>` +
			L.sky(w, y0 + 6 * u, '#ffc673', '#ffd490', '#ffe9c2') +
			L.sun(rideNow + 13 * u, y0 - 62 * u, 27 * u, '#fff6dc', '#fff3cf') +
			cloud(w * 0.76, y0 - 126 * u, 0.7 * u, '#fff0d2', '#ffdba6') +
			birds(
				[
					[w * 0.72, y0 - 92 * u],
					[w * 0.755, y0 - 98 * u],
					[w * 0.76, y0 - 88 * u]
				],
				'#b0603f',
				0.8 * u
			) +
			`<g transform="translate(${n(2 * (x0 + 56 * u))} 0) scale(-1 1)">${L.peak({ x: x0 + 56 * u, y: y0 - 76 * u, base: y0 + 6 * u, left: 98 * u, right: 92 * u, seed: 8, tones: ['#f8b981', '#efa572', '#d98a72', '#c77768'], snow: ['#fff8ea', '#f2cdb6'], cap: 0.36 })}</g>` +
			`<g transform="translate(${n(2 * w)} 0) scale(-1 1)">${L.peak({ x: w + 6 * u, y: y0 - 52 * u, base: y0 + 6 * u, left: 92 * u, right: 88 * u, seed: 3, tones: ['#fac18b', '#f2af7c', '#e2977a', '#d3866f'], snow: ['#fff8ea', '#f2cdb6'], cap: 0.3 })}</g>` +
			fill(
				L.under((x) => sunny(x) - 7 * u + L.waves(17, [[3 * u, 26 * u]])(x), -10, w + 10, h),
				'#f9bd84'
			) +
			fill(L.under(sunny, -10, w + 10, h + 10, 4 * u), '#f29b61') +
			`<g transform="translate(${n(rideNow - 49.5 * 0.4 * u)} ${n(sunny(rideNow) + 0.6 * u - 34 * 0.4 * u)}) scale(${0.4 * u})">${me(run, 'steady', 'man', { water: 0.7 })}</g>` +
			ribs(1, 6, '#f7ad74', '#e98a50') +
			things +
			`<g clip-path="url(#${shade})"><rect x="-10" y="${n(y0 - 40 * u)}" width="${w + 20}" height="${n(h)}" fill="#4c2238"/>${ribs(-1, 6, '#5f2e46', '#3c192b')}${pines(wood, '#331324', '#46203a')}</g>` +
			`<g transform="translate(${n(rideThen - 49.5 * 0.2 * u)} ${n(back(rideThen) + 0.5 * u - 34 * 0.2 * u)}) scale(${0.2 * u})">${me(run, 'steady', 'shade', { water: 0.3 })}</g>` +
			way(road, { top: '#ffeccf', low: '#d98d63', edge: '#8a3a3c', dash: '#e2a97e' }, 0.9 * u)
		);
	};

	/* ---- the power: today's line is the crest of the mountain, last year's lies below it ---- */
	/**
	 * `now` and `then` are the two lines as points [x, y], from the shortest to the longest time;
	 * `foot` is where the ground with the times starts, and `words` are the boxes { x, y, w, h } that
	 * clouds stay away from.
	 */
	const power = ({ w, h, now, then, foot, words = [], run = false }) => {
		const u = w > 500 ? 1.7 : 1;
		const [x0, x1] = [now[0][0], now[now.length - 1][0]];
		/** The land goes on where the lines stop: down behind the start, flat after the end. */
		const on = (list) => {
			const y = L.heightOf(list);
			return (x) =>
				x < x0
					? list[0][1] + (x0 - x) * 0.5
					: x > x1
						? list[list.length - 1][1] + (x - x1) * 0.12
						: y(x);
		};
		const [low, top] = [on(then), on(now)];
		const body = L.under(low, -10, w + 10, h + 10, 2 * u);
		const roll = D.dice(23);
		const [rock, rockDefs] = L.shadeDown([
			[0, '#d6705c'],
			[0.45, '#b9535a'],
			[1, '#7f3553']
		]);
		/** Ridges that run down from the crest, with a lit and a shaded side. */
		const flank = (x, long, lean, wide) => {
			const y = low(x);
			const d = foot - y;
			/** A place on the flank: `a` of its width, `b` of the way down. */
			const p = (a, b) => `${n(x + a * wide + lean * b * d)} ${n(y + b * d * long)}`;
			return (
				fill(
					`M${p(0, 0)}C${p(0.5, 0.25)} ${p(0.3, 0.55)} ${p(1.1, 1)}L${p(-0.1, 1)}C${p(-0.2, 0.6)} ${p(0.15, 0.35)} ${p(0, 0)}z`,
					'#8f3f56',
					'opacity=".75"'
				) +
				fill(
					`M${p(0, 0)}C${p(0.15, 0.35)} ${p(-0.2, 0.6)} ${p(-0.1, 1)}L${p(-0.75, 1)}C${p(-0.6, 0.66)} ${p(-0.2, 0.4)} ${p(0, 0)}z`,
					'#e58a68',
					'opacity=".55"'
				)
			);
		};
		const flanks = [0.02, 0.1, 0.19, 0.29, 0.4, 0.5]
			.map((s, i) => flank(x0 + (x1 - x0) * s, 1.04, 0.14 + 0.07 * (i % 3), (30 + (i % 3) * 9) * u))
			.join('');
		const boulders = fill(
			range(34, () => {
				const x = roll() * w;
				const y = low(x) + (8 + roll() * 60) * u;
				const s = (1.6 + roll() * 2.6) * u;
				return y < foot - 40 * u
					? `M${n(x)} ${n(y)}l${n(s)} ${n(-s * 0.8)}l${n(s * 1.6)} ${n(s * 0.3)}l${n(s * 0.8)} ${n(s * 0.9)}l${n(-s * 2.2)} ${n(s * 0.5)}z`
					: '';
			}).join(''),
			'#f2a27f',
			'opacity=".7"'
		);
		/** A row of trees across the picture. */
		const forest = (y, count, size, seed) => {
			const dice = D.dice(seed);
			return range(count, (i) => [
				((i + 0.2 + dice() * 0.6) * w) / count,
				y + dice() * 6 * u,
				size * (0.75 + dice() * 0.6) * u
			]);
		};
		/** Trees on the slope itself, small near the crest. */
		const slope = range(46, () => {
			const x = roll() * w;
			const share = 0.35 + roll() * 0.6;
			const y = low(x) + (foot - low(x)) * share;
			return [x, y, (8 + 15 * share) * u];
		})
			.filter(([x, y, s]) => y - s > low(x) + 10 * u)
			.sort((a, b) => a[1] - b[1]);
		const k = 0.36 * u;
		const at = w * 0.3;
		const crest = `M${now.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
		const below = `M${then.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
		const far = L.waves(9, [
			[5 * u, 52 * u],
			[2 * u, 21 * u]
		]);
		const valley = Math.min(foot - 60 * u, low(x1) - 4 * u);
		/* What floats in the air stays away from the words. */
		const air = (x, y, r, art) =>
			words.some((b) => x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h)
				? ''
				: art;
		return (
			rockDefs +
			L.sky(w, valley + 20 * u, '#ffc673', '#ffd592', '#ffeccb') +
			L.sun(w * 0.8, h * (w > 500 ? 0.27 : 0.36), 25 * u, '#fff6dc', '#fff3cf') +
			air(w * 0.52, h * 0.3, 18 * u, cloud(w * 0.52, h * 0.3, 0.85 * u, '#fff0d2', '#ffdba6')) +
			cloud(w * 0.86, h * (w > 500 ? 0.38 : 0.52), 0.7 * u, '#fff0d2', '#ffdba6') +
			birds(
				[
					[w * 0.6, h * 0.4],
					[w * 0.64, h * 0.385],
					[w * 0.645, h * 0.41]
				],
				'#b0603f',
				0.8 * u
			) +
			air(
				w * 0.62,
				h * (w > 500 ? 0.4 : 0.16),
				20 * u,
				group(w * 0.62, h * (w > 500 ? 0.44 : 0.2), 0.62 * u, P.hotAir())
			) +
			[
				[0.56, 92, 0.24, 4],
				[0.98, 118, 0.3, 12],
				[0.76, 74, 0.2, 7]
			]
				.map(
					([x, up, s, seed]) =>
						`<g transform="translate(${n(2 * w * x)} 0) scale(-1 1)">${L.peak({ x: w * x, y: valley - up * u, base: valley + 24 * u, left: w * s, right: w * s, seed, tones: ['#fac18b', '#f2af7c', '#e59b7c', '#d78c74'], snow: ['#fff8ea', '#f4d3bb'], cap: 0.32 })}</g>`
				)
				.join('') +
			fill(
				L.under((x) => valley + 2 * u + far(x), -10, w + 10, h),
				'#ee9c6f'
			) +
			pines(forest(valley + 10 * u, 34, 12, 5), '#d57f5f', '#e08d68') +
			// What you gained, as a strip of sunny grass over last year's mountain.
			fill(L.under(top, -10, w + 10, h + 10, 2 * u), '#ffb54d') +
			fill(body, `url(#${rock})`) +
			flanks +
			boulders +
			pines(slope, '#5f2747', '#86405a') +
			line(below, '#3a1f0b', 2.6 * u, 'opacity=".9"') +
			line(crest, '#3a1f0b', 6.4 * u) +
			line(crest, '#fff3dc', 3.8 * u) +
			line(crest, '#e2a97e', 0.7 * u, `stroke-dasharray="${n(4 * u)} ${n(5 * u)}"`) +
			`<g transform="${onSlope(run, (x) => top(x) - 2.4 * u, at, k)}">${me(run, 'steady', 'man', { water: 0.7 })}</g>` +
			pines(forest(foot + 3 * u, 30, 24, 14), '#4c2238', '#642f49') +
			`<rect x="-2" y="${n(foot)}" width="${w + 4}" height="${n(h - foot + 4)}" fill="#4c2238"/>` +
			grass(
				range(Math.ceil(w / (9 * u)), (i) => [i * 9 * u, foot + 1.5 * u, (5 + ((i * 7) % 5)) * u]),
				'#4c2238'
			)
		);
	};

	/* ---- the bottles: large is fit, full is fresh ---- */
	/**
	 * `pair` is the bottle of a year ago and the one of today, as the app places them: the corner x and
	 * y, the size `k` (1 is 120 by 240 pixels) and the height `level` of the water in those units.
	 * `behind` draws another view behind the wall, for a sport with its own.
	 */
	const bottles = ({ w, h, pair, run = false, behind = null }) => {
		const u = w > 500 ? 1.7 : 1;
		/** One drinking bottle in the 120 by 240 units of the app. */
		const flask = ({ x, y, k, level }, seed) => {
			const [clip, glass, drink, cap] = ['clip', 'glass', 'drink', 'cap'].map((name) => D.id(name));
			const body =
				'M22 62C22 50 30 47 34 42H86C90 47 98 50 98 62V108C98 114 91 117 91 123C91 129 98 132 98 138V214C98 226 92 232 82 232H38C28 232 22 226 22 214V138C22 132 29 129 29 123C29 117 22 114 22 108z';
			const water = level - 3;
			const roll = D.dice(seed);
			const drops = range(15, () => [30 + roll() * 60, 60 + roll() * 160, 0.9 + roll() * 1.3]);
			const bubbles = range(9, () => [
				34 + roll() * 52,
				water + 12 + roll() * Math.max(8, 214 - water),
				1 + roll() * 1.8
			]);
			/** Marks without numbers: the height of the water says how fresh, not how many litres. */
			const mark = (yy, long) =>
				line(`M${long ? 79 : 84} ${yy}H92`, '#14384a', 2.2, 'opacity=".55"');
			return (
				`<defs><clipPath id="${clip}"><path d="${body}"/></clipPath>` +
				`<linearGradient id="${glass}"><stop offset="0" stop-color="#cfe4d6"/><stop offset=".2" stop-color="#f6fcf4"/><stop offset=".62" stop-color="#eaf5ea"/><stop offset="1" stop-color="#b9d3c4"/></linearGradient>` +
				`<linearGradient id="${drink}"><stop offset="0" stop-color="#1767c0"/><stop offset=".2" stop-color="#3b9cf2"/><stop offset=".6" stop-color="#1f7fe0"/><stop offset="1" stop-color="#0f55a8"/></linearGradient>` +
				`<linearGradient id="${cap}"><stop offset="0" stop-color="#1c4152"/><stop offset=".22" stop-color="#3c6a7c"/><stop offset=".55" stop-color="#1c4152"/><stop offset="1" stop-color="#0c2733"/></linearGradient></defs>` +
				`<g transform="translate(${n(x)} ${n(y)}) scale(${Math.round(k * 1000) / 1000})">` +
				// The shadow on the wall, with light that falls through the water.
				`<path d="M40 233C80 240 140 243 186 238C196 236 190 231 176 230L86 228z" fill="#2c3a2c" opacity=".3"/>` +
				`<path d="M84 233C110 238 138 238 158 235C146 232 120 230 92 230z" fill="#6cb8f5" opacity=".6"/>` +
				`<path d="${body}" fill="url(#${glass})" opacity=".93"/>` +
				`<g clip-path="url(#${clip})">` +
				// The water: a surface you see from above, foam on the edge and bubbles below.
				`<rect x="16" y="${n(water)}" width="88" height="${n(236 - water)}" fill="url(#${drink})"/>` +
				`<path d="M22 ${n(water)}C34 ${n(water - 8)} 86 ${n(water - 8)} 98 ${n(water)}C86 ${n(water + 8)} 34 ${n(water + 8)} 22 ${n(water)}z" fill="#8fcbfb"/>` +
				line(`M22 ${n(water)}C34 ${n(water + 8)} 86 ${n(water + 8)} 98 ${n(water)}`, '#d8efff', 2) +
				`<path d="M40 ${n(water + 14)}C38 ${n(water + 40)} 44 200 40 226H52C56 200 50 ${n(water + 40)} 54 ${n(water + 14)}z" fill="#7cc1fa" opacity=".32"/>` +
				bubbles.map(([a, b, r]) => F.ring([a, b], r, 0.7, '#cfeaff', 'opacity=".8"')).join('') +
				`<path d="M22 214C24 226 34 229 60 229C86 229 96 226 98 214V236H22z" fill="#0a3f80" opacity=".45"/>` +
				// The soft side of the bottle, in the shade.
				`<path d="M84 40H110V240H78C88 200 90 90 84 40z" fill="#0f3a3a" opacity=".14"/>` +
				// The grip in the middle.
				[113, 120, 127, 134]
					.map(
						(yy) =>
							line(
								`M24 ${yy}C40 ${yy + 5} 80 ${yy + 5} 96 ${yy}`,
								'#14384a',
								1.6,
								'opacity=".22"'
							) +
							line(
								`M24 ${yy + 2}C40 ${yy + 7} 80 ${yy + 7} 96 ${yy + 2}`,
								'#ffffff',
								1.4,
								'opacity=".55"'
							)
					)
					.join('') +
				`</g>` +
				// The print: the mountains and the sign of the app.
				`<g clip-path="url(#${clip})"><path d="M22 58C40 64 80 64 98 58V66C80 72 40 72 22 66z" fill="#f0533f"/><path d="M22 69C40 75 80 75 98 69V72C80 78 40 78 22 72z" fill="#ffc83d"/></g>` +
				line('M42 84L50 102L60 88L70 102L78 84', '#14384a', 5.4, 'stroke-linejoin="round"') +
				mark(151, true) +
				mark(165) +
				mark(179, true) +
				mark(193) +
				mark(207, true) +
				drops
					.map(
						([a, b, r]) =>
							F.dot([a, b], r, '#ffffff', 'opacity=".75"') +
							F.dot([a + r * 0.3, b + r * 0.4], r * 0.55, '#5f9cc4', 'opacity=".5"')
					)
					.join('') +
				// Light on the left and a thin edge on the right.
				line('M31 60V103M31 146V208', '#ffffff', 6, 'opacity=".9"') +
				line('M40 62V84M40 150V172', '#ffffff', 2.4, 'opacity=".7"') +
				line('M94.500 66V104M94.500 142V210', '#ffffff', 1.6, 'opacity=".55"') +
				`<path d="${body}" fill="none" stroke="#14384a" stroke-width="1.8" opacity=".35"/>` +
				// The cap with its ribs, and the valve you pull open.
				`<path d="M50 14C48 14 46.500 15 46 17L43 27H77L74 17C73.500 15 72 14 70 14z" fill="#2c5566"/><path d="M50 15.500C49 18 48.500 22 48 26" stroke="#7ea6b5" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M66 14H70C72 14 73.500 15 74 17L77 27H69z" fill="#0c2733" opacity=".5"/>` +
				`<path d="M53 14V8.500C52 8 51.500 7 51.500 5.500C51.500 3 53 1.500 55 1.500H65C67 1.500 68.500 3 68.500 5.500C68.500 7 68 8 67 8.500V14z" fill="#ffc83d"/><path d="M64 14V8.500C65 7 65 4 63.500 1.500H65C67 1.500 68.500 3 68.500 5.500C68.500 7 68 8 67 8.500V14z" fill="#dd9a1a"/><path d="M54.500 4.500H60" stroke="#fff3c4" stroke-width="1.800" stroke-linecap="round"/>` +
				`<path d="M29 43V32C29 28.500 31.500 26 35 26H85C88.500 26 91 28.500 91 32V43z" fill="url(#${cap})"/>` +
				line(
					range(14, (i) => `M${n(33.5 + i * 4.1)} 30V40`).join(''),
					'#0c2733',
					1.5,
					'opacity=".55"'
				) +
				line(
					range(5, (i) => `M${n(35.5 + i * 4.1)} 30V40`).join(''),
					'#7ea6b5',
					1,
					'opacity=".7"'
				) +
				`<path d="M28 41H92V44C92 45 91 46 90 46H30C29 46 28 45 28 44z" fill="#0c2733"/><path d="M31 42.500H58" stroke="#5f8b9b" stroke-width="1.200" stroke-linecap="round"/>` +
				`</g>`
			);
		};
		const wall = pair[0].y + 226 * pair[0].k;
		const ground = h * (w > 500 ? 0.37 : 0.475);
		const [hill, near] = [
			L.waves(5, [
				[6 * u, 58 * u],
				[3 * u, 23 * u]
			]),
			L.waves(15, [
				[5 * u, 74 * u],
				[2 * u, 29 * u]
			])
		];
		/** The road comes down from the pass, through the woods, to the wall. */
		const bends = [
			[0.7, 0],
			[0.66, 0.06],
			[0.52, 0.13],
			[0.5, 0.21],
			[0.62, 0.3],
			[0.64, 0.42],
			[0.5, 0.58],
			[0.4, 0.78],
			[0.45, 1.05]
		].map(([a, b]) => [w * a, ground - 6 * u + b * (wall - ground + 10 * u)]);
		const road = L.way(bends, 80).map((p, i) => ({ ...p, w: (2 + 34 * (i / 79) ** 1.7) * u }));
		/** Whether a thing of size r keeps clear of the road. */
		const free = (x, y, r) =>
			road.every((p) => Math.abs(p.x - x) > r + p.w * 1.05 || Math.abs(p.y - y) > r * 0.5 + 6 * u);
		const roll = D.dice(31);
		/** Trees over a strip of the land, larger when they are near. */
		const wood = (count, y0, y1, size) =>
			range(count, () => {
				const y = y0 + roll() * (y1 - y0);
				return [roll() * w, y, size * (0.7 + (0.9 * (y - y0)) / (y1 - y0) + roll() * 0.35) * u];
			})
				.filter(([x, y, s]) => free(x, y, s * 0.3 + 4 * u))
				.sort((a, b) => a[1] - b[1]);
		/** Stones of the wall, row by row. */
		const stones = (() => {
			let art = '';
			const tones = ['#d8d3bd', '#c9c4ac', '#e3dfcb', '#bfbaa2', '#d0c8ae'];
			const top = wall + 11 * u;
			range(Math.ceil((h - top) / (17 * u)) + 1, (r) => {
				let x = -(r % 2) * 18 * u - 6 * u;
				while (x < w + 10) {
					const wide = (24 + roll() * 26) * u;
					const y = top + r * 17 * u;
					art +=
						`<rect x="${n(x + 1 * u)}" y="${n(y + 1 * u)}" width="${n(wide - 2 * u)}" height="${n(15 * u)}" rx="${n(4.5 * u)}" fill="${tones[Math.floor(roll() * tones.length)]}"/>` +
						line(
							`M${n(x + 6 * u)} ${n(y + 3.4 * u)}h${n(wide * 0.45)}`,
							'#f5f1e0',
							1.4 * u,
							'opacity=".7"'
						);
					x += wide;
				}
			});
			return art;
		})();
		/** A daisy in the grass. */
		const daisy = (x, y, s) =>
			line(
				`M${n(x)} ${n(y)}q${n(-1.5 * s)} ${n(-6 * s)} ${n(0.6 * s)} ${n(-12 * s)}`,
				'#3c7a3c',
				1.2 * s
			) +
			fill(
				range(8, (i) => {
					const [a, b] = [Math.cos(i * 0.785) * 3.4 * s, Math.sin(i * 0.785) * 2.7 * s];
					return circle(x + 0.6 * s + a, y - 12.5 * s + b, 1.5 * s);
				}).join(''),
				'#ffffff'
			) +
			F.dot([x + 0.6 * s, y - 12.5 * s], 1.9 * s, '#ffc83d');
		const rider = road[Math.round(79 * (w > 500 ? 0.33 : 0.46))];
		/** The sky, the mountains and the meadows; `free` keeps the tufts off the road or the river. */
		const country = (free) =>
			L.sky(w, ground, '#cfe77a', '#def09c', '#f4f9d3') +
			L.sun(w * 0.9, ground - 96 * u, 19 * u, '#fffde8', '#fffbd0') +
			cloud(w * 0.68, ground - 150 * u, 0.8 * u, '#f4fbd2', '#d9eda0') +
			cloud(
				w * (w > 500 ? 0.47 : 0.62),
				ground - (w > 500 ? 62 : 118) * u,
				0.62 * u,
				'#f4fbd2',
				'#d9eda0'
			) +
			birds(
				[
					[w * 0.62, ground - 100 * u],
					[w * 0.655, ground - 106 * u],
					[w * 0.66, ground - 96 * u]
				],
				'#6b9a5e',
				0.8 * u
			) +
			L.peak({
				x: w * 0.98,
				y: ground - 78 * u,
				base: ground + 12 * u,
				left: 96 * u,
				right: 90 * u,
				seed: 6,
				tones: ['#b9dd8e', '#a9d183', '#8fc07c', '#80b273'],
				snow: ['#fbffe9', '#d9eeb9'],
				cap: 0.34
			}) +
			L.peak({
				x: w * 0.68,
				y: ground - 92 * u,
				base: ground + 12 * u,
				left: 104 * u,
				right: 110 * u,
				seed: 19,
				tones: ['#b3da89', '#a3cd7e', '#89bb77', '#7aad6e'],
				snow: ['#fbffe9', '#d9eeb9'],
				cap: 0.36
			}) +
			land(
				(x) => ground - 12 * u + hill(x) + (x < w * 0.5 ? (w * 0.5 - x) * 0.02 : 0),
				w,
				h,
				'#a5d078'
			) +
			pines(
				range(Math.ceil(w / (11 * u)), (i) => {
					const x = (i + 0.3 + ((i * 7) % 5) * 0.1) * 11 * u;
					return x < w * 0.46
						? [x, ground - 1 * u + hill(x), (9 + ((i * 11) % 4)) * u]
						: [x, ground - 6 * u + hill(x), (13 + ((i * 11) % 8)) * u];
				}),
				'#7dbb6a',
				'#93cb79'
			) +
			land((x) => ground + 5 * u + near(x), w, h, '#83c065') +
			L.tufts(
				() => ground + 14 * u,
				0,
				w,
				wall - ground - 20 * u,
				70,
				4,
				'#a3d67d',
				0.9 * u,
				(x, y) => free(x, y, 6 * u)
			);
		/** The road with its rider, a chalet and cows. */
		const pass = () =>
			country(free) +
			fill(
				L.ribbon(
					road.map((p) => ({ ...p, y: p.y + 2 * u })),
					1.14,
					0.55
				),
				'#5f9c55'
			) +
			fill(L.ribbon(road, 1.06, 0.55), '#f3f6e6') +
			fill(L.ribbon(road, 0.97, 0.55), '#8b9ba1') +
			fill(L.dashes(road, 4), '#f3f6e6') +
			group(
				w * 0.13,
				ground + 24 * u,
				0.62 * u,
				L.chalet('#c07a4a', '#6b3a2f', '#f3ecd6', '#ffe9a6')
			) +
			[
				[0.26, 40, 0.5],
				[0.34, 47, 0.56],
				[0.2, 60, 0.6]
			]
				.map(([x, y, s], i) =>
					group(w * x, ground + y * u, s * u, P.cow(['#4a3a34', '#8a5a3c', '#4a3a34'][i]))
				)
				.join('') +
			pines(wood(46, ground + 14 * u, wall - 6 * u, 27), '#2f7a50', '#4d9b62') +
			group(
				rider.x - 0.3 * 40 * u,
				rider.y + 1 * u - 34 * 0.27 * u,
				0.27 * u,
				me(run, 'easy', 'man', { water: 0.6 })
			);
		return (
			(behind ? behind({ w, h, u, ground, wall, land: country }) : pass()) +
			// The wall you put them on.
			`<rect x="-2" y="${n(wall - 3 * u)}" width="${w + 4}" height="${n(h - wall + 6 * u)}" fill="#8f8b74"/>` +
			stones +
			`<rect x="-2" y="${n(wall - 3 * u)}" width="${w + 4}" height="${n(13 * u)}" rx="${n(3 * u)}" fill="#efebd9"/><rect x="-2" y="${n(wall + 7 * u)}" width="${w + 4}" height="${n(4 * u)}" fill="#b5b099"/>` +
			line(
				range(
					Math.ceil(w / (62 * u)) + 1,
					(i) => `M${n((i * 62 + 30) * u)} ${n(wall - 2 * u)}l${n(-4 * u)} ${n(11 * u)}`
				).join(''),
				'#c4bfa7',
				1.4 * u
			) +
			grass(
				[
					[0.02, 15],
					[0.06, 11],
					[0.43, 13],
					[0.47, 9],
					[0.93, 14],
					[0.97, 18]
				].map(([x, s]) => [w * x, wall + 1 * u, s * u]),
				'#3f8f4f'
			) +
			daisy(w * 0.445, wall + 1 * u, 1.2 * u) +
			daisy(w * 0.03, wall + 1 * u, 1.4 * u) +
			daisy(w * 0.955, wall + 1 * u, 1.3 * u) +
			flask(pair[0], 7) +
			flask(pair[1], 12)
		);
	};
	return { place, numbers, power, bottles, strip };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now) return;
	const { range } = P;
	const run = Boolean(A.one('input[name="time-sport"][value="run"]')?.checked);
	/** The middle and half the width of a road that is drawn as a closed shape. */
	const middle = (list) =>
		range(list.length / 2, (i) => {
			const [a, b] = [list[i], list[list.length - 1 - i]];
			return {
				x: (a[0] + b[0]) / 2,
				y: (a[1] + b[1]) / 2,
				w: Math.hypot(a[0] - b[0], a[1] - b[1]) / 2
			};
		});
	const size = (svg) => svg.getAttribute('viewBox').split(' ').slice(2).map(Number);

	const picture = A.one('.road svg');
	if (picture) {
		const [w, h] = size(picture);
		const g = A.one('g[transform^="translate(0"]', picture);
		const id = A.one('path', picture)
			.getAttribute('fill')
			.match(/--poster-(\w+)-/)[1];
		const road = middle(
			A.points(
				A.all('path', g)
					.filter(
						(p) => /-road\)/.test(p.getAttribute('fill') ?? '') && p.getAttribute('d').length > 900
					)
					.pop()
					.getAttribute('d')
			)
		);
		const face = A.all('path', g).find(
			(p) => /-face\)/.test(p.getAttribute('fill') ?? '') && p.getAttribute('d').length > 700
		);
		let mount = null;
		if (face) {
			const list = A.points(face.getAttribute('d'));
			const peak = list.reduce((a, b) => (b[1] < a[1] ? b : a));
			mount = {
				x: peak[0],
				top: peak[1],
				base: list[0][1],
				half: (list[list.length - 1][0] - list[0][0]) / 2
			};
		}
		const place = A.water ? WATERTIME.place : TIME.place;
		const name = A.water ? WATERTIME.RACES[A.water][Number(A.page.slice(-1)) - 1][0] : id;
		const top = Number(g.getAttribute('transform').match(/translate\(0[ ,]([\d.]+)/)[1]);
		const badges = A.all('.badge', g)
			.map((b) => b.outerHTML)
			.join('');
		A.replace(
			picture,
			w,
			h,
			`${place(name, { w, h, top, u: w > 500 ? 1.89 : 1, road, mount })}<g transform="translate(0 ${top})">${badges}</g>`
		);
	}
	/* The little pictures in the list on a wide screen: a piece of the same landscapes. */
	for (const [i, old] of A.all('.spots svg.thumb').entries()) {
		if (A.water) {
			const [w, h] = size(old);
			A.replace(old, w, h, WATERTIME.thumb(WATERTIME.RACES[A.water][i][0], w, h), {
				slice: 'xMidYMid slice'
			});
			continue;
		}
		const id = old.innerHTML.match(/--poster-(\w+?)-/)?.[1];
		if (!WORLDS[id]) continue;
		const img = Object.assign(new Image(), {
			src: `thumbs/${id}.webp`,
			alt: '',
			className: old.getAttribute('class')
		});
		old.replaceWith(img);
	}

	const numbers = A.one('.numbers > svg');
	if (numbers) {
		const [w, h] = size(numbers);
		const crest = A.points(
			A.all('path', numbers)
				.filter((p) => p.getAttribute('fill') === 'var(--time-road)')
				.pop()
				.getAttribute('d')
		).map(([x, y]) => [w - x, y]);
		const rows = A.all('.pull li').map((li) => {
			const [pill, now, then] = ['b', '.now', '.then'].map((s) => A.box(A.one(s, li), numbers));
			return { y: pill.y + pill.h / 2, left: pill.x + pill.w, right: now.x, then: then.x + then.w };
		});
		const f = { w, h, road: middle(crest), rows, run };
		A.replace(numbers, w, h, A.water ? WATERTIME.numbers(A.water, f) : TIME.numbers(f));
	}

	const power = A.one('.power svg.scene');
	if (power) {
		const [w, h] = size(power);
		const [then, now] = ['then', 'now'].map((s) =>
			A.points(A.one(`path.line.${s}`, power).getAttribute('d'))
		);
		const foot = Number(A.one('rect[height]:not([height="' + h + '"])', power).getAttribute('y'));
		const words = A.all('.says > *').map((el) => A.box(el, power));
		const old = (selector) =>
			A.all(selector, power)
				.map((el) => el.outerHTML)
				.join('');
		const f = { w, h, now, then, foot, words, run };
		A.replace(
			power,
			w,
			h,
			(A.water ? WATERTIME.power(A.water, f) : TIME.power(f)) +
				old('path[stroke="var(--time-ink)"]:not(.line):not(g path)') +
				old('circle') +
				old('text')
		);
	}

	const bottles = A.one('.bottles svg');
	if (bottles) {
		const [w, h] = size(bottles);
		const pair = A.all('g[transform]', bottles)
			.filter((g) => A.one('clipPath', g))
			.map((g) => {
				const [x, y, k] = g
					.getAttribute('transform')
					.match(/-?[\d.]+(?:e-?\d+)?/g)
					.map(Number);
				const level = A.one('path.level', g)
					.getAttribute('d')
					.match(/^M10 ([\d.]+)/)[1];
				return { x, y, k, level: Number(level) };
			});
		A.replace(
			bottles,
			w,
			h,
			TIME.bottles({ w, h, pair, run, behind: A.water && WATERTIME.land[A.water] })
		);
	}
})();
