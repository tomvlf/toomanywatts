// SPDX-License-Identifier: Apache-2.0
// The Athlete page: you on the scale, in a room with a round window. Your numbers stay where they
// are: the heart on your chest, the power at your legs, the weight at the scale. The bottle on the
// floor holds your form, as on Home, and the needle of the scale moves with your weight.
globalThis.ATHLETE = (() => {
	const { fill, line, n, at } = D;
	const { range, cloud, birds, pines, group, poly, box } = P;
	/** The colors of the room: violet for the woman, sea green for the man. */
	const ROOM = {
		woman: {
			wall: '#dcd5f8',
			panel: '#d0c7f5',
			frame: '#fbf9ff',
			rim: '#a99ae6',
			sky: ['#b5a6f0', '#d9d0fb', '#f7f3ff'],
			cloud: '#efeaff',
			sun: '#fffaf0',
			back: ['#c3b7f1', '#b7a9ec', '#a899e4', '#9b8bdc'],
			snow: ['#fdfcff', '#e2dbfb'],
			hill: '#9c8be2',
			hill2: '#8573d3',
			near: '#6f5cc2',
			tree: ['#5c48ae', '#7461c6'],
			road: '#f4f0ff',
			low: '#b9abea',
			floor: '#b8acef',
			plank: '#aea1ea',
			gap: '#9d8fe0',
			skirt: '#f3f0ff',
			skirtLow: '#c5baf2',
			rug: ['#8d7bd9', '#f3f0ff'],
			ink: '#24164f',
			edge: '#4d3a9e',
			mat: '#372370'
		},
		man: {
			wall: '#d3ebe7',
			panel: '#c5e3de',
			frame: '#fafffd',
			rim: '#86bfb8',
			sky: ['#9bd6d6', '#cdeeea', '#f4fbf6'],
			cloud: '#eefaf6',
			sun: '#fffbe9',
			back: ['#b2d9d3', '#a4cfc9', '#8fc1ba', '#82b6af'],
			snow: ['#fbfffd', '#d5ece7'],
			hill: '#7fbdb3',
			hill2: '#66a99f',
			near: '#4d9389',
			tree: ['#3a7c74', '#4f958b'],
			road: '#eef9f5',
			low: '#a5d0c9',
			floor: '#99cbc5',
			plank: '#8fc4bd',
			gap: '#7fb6af',
			skirt: '#eff8f6',
			skirtLow: '#b4d8d3',
			rug: ['#5ba59d', '#eff8f6'],
			ink: '#0d3338',
			edge: '#2f6a70',
			mat: '#1a4a50'
		}
	};
	/**
	 * You in your room. `w` and `h` are the picture in pixels, `floor` the height where you stand and
	 * `pane` the round window as { x, y, r }. `who` is man or woman, `run` changes the clothes, `kg`
	 * moves the needle of the scale (null leaves it in the middle) and `full` is the water in the
	 * bottle, from 0 to 1. `labels` are the boxes { x, y, w, h } of heart rate (hr), power or pace
	 * (main) and weight (kg); a dotted line runs to each. `you`, `behind` and `outside` put another
	 * person in the room, something behind them and another view behind the window.
	 */
	const room = ({
		w,
		h,
		floor,
		pane,
		who = 'man',
		run = false,
		kg = null,
		full,
		labels,
		you,
		behind,
		outside
	}) => {
		const C = ROOM[who];
		const { x: cx, y: cy, r: cr } = pane;
		// The same breakpoint as figureBox in body-layout.ts: the drawn figure and the label
		// mapping must agree on when the picture is wide. Between 500 and 700 the room used the
		// wide scale while the labels still mapped the picture as narrow, which drew the figure
		// too tall for its floor and cut off its head.
		const wide = w > 700;
		/** Pixels per centimetre, and where you stand. */
		const k = wide ? 3.2 : 1.93;
		const x = wide ? cx : cx + 14;
		const r = cr - (wide ? 6 : 4);

		/* ---- what you see through the window ---- */
		const view = () => {
			const name = D.id('window');
			const s = r / 190;
			const g = cy + r * 0.38;
			const [far, mid, near] = [
				L.waves(4, [
					[7 * s, 60 * s],
					[3 * s, 23 * s]
				]),
				L.waves(12, [
					[9 * s, 70 * s],
					[3 * s, 27 * s]
				]),
				L.waves(21, [
					[7 * s, 82 * s],
					[3 * s, 33 * s]
				])
			];
			/** The land under a line, inside the window. */
			const land = (y, color) => fill(L.under(y, cx - r - 10, cx + r + 10, cy + r + 10), color);
			/* The road climbs to the pass on the right, in bends that get smaller. */
			const turns = [
				[0.98, 0.74],
				[0.5, 0.6],
				[0.2, 0.47],
				[0.36, 0.36],
				[0.74, 0.29],
				[0.86, 0.21],
				[0.62, 0.14],
				[0.4, 0.08],
				[0.45, 0.02],
				[0.6, -0.04]
			].map(([a, b]) => [cx + a * r, g + b * r * 0.92]);
			const road = L.way(turns, 64).map((p, i) => ({
				...p,
				w: (13 * (1 - i / 63) ** 1.5 + 1.8) * s
			}));
			/** Trees over a strip of the hills outside. */
			const wood = (count, y, low, seed, size) => {
				const roll = D.dice(seed);
				return range(count, () => {
					const px = cx - r + roll() * 2 * r;
					return [px, y(px) + (6 + roll() * low) * s, (size + roll() * size * 0.7) * s];
				})
					.filter(([px, py]) =>
						road.every((p) => Math.abs(p.x - px) > p.w + 9 * s || Math.abs(p.y - py) > 13 * s)
					)
					.sort((a, b) => a[1] - b[1]);
			};
			const [y1, y2, y3] = [
				(p) => g - 24 * s + far(p),
				(p) => g + 14 * s + mid(p),
				(p) => g + 74 * s + near(p)
			];
			return (
				`<clipPath id="${name}"><circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}"/></clipPath><g clip-path="url(#${name})">` +
				`<g transform="translate(${n(cx - r)} ${n(cy - r)})">${L.sky(2 * r, 1.45 * r, ...C.sky)}</g>` +
				L.sun(cx + r * 0.52, cy - r * 0.44, 27 * s, C.sun, C.sun) +
				cloud(cx + r * 0.2, cy - r * 0.6, 0.9 * s, C.cloud) +
				cloud(cx + r * 0.62, cy - r * 0.14, 0.8 * s, C.cloud) +
				cloud(cx - r * 0.86, cy - r * 0.02, 0.8 * s, C.cloud) +
				birds(
					[
						[cx + r * 0.36, cy - r * 0.3],
						[cx + r * 0.42, cy - r * 0.34],
						[cx + r * 0.43, cy - r * 0.27]
					],
					C.hill2,
					s
				) +
				L.peak({
					x: cx - r * 0.62,
					y: cy + r * 0.02,
					base: g + 20 * s,
					left: r * 0.6,
					right: r * 0.55,
					seed: 5,
					tones: C.back,
					snow: C.snow,
					cap: 0.34
				}) +
				L.peak({
					x: cx + r * 0.7,
					y: cy - r * 0.08,
					base: g + 20 * s,
					left: r * 0.62,
					right: r * 0.6,
					seed: 12,
					tones: C.back,
					snow: C.snow,
					cap: 0.34
				}) +
				land(y1, C.hill) +
				pines(wood(26, y1, 22, 8, 13), C.hill2, C.hill2) +
				land(y2, C.hill2) +
				pines(wood(30, y2, 50, 17, 17), C.near, C.hill2) +
				land(y3, C.near) +
				fill(
					L.ribbon(
						road.map((p) => ({ ...p, y: p.y + 2.4 * s })),
						1.16,
						0.5
					),
					C.low
				) +
				fill(L.ribbon(road, 1, 0.5), C.road) +
				pines(wood(22, y3, 34, 27, 26), ...C.tree) +
				`</g>`
			);
		};
		/** The frame: a wide ring, lit from the left, with a shadow on the glass. */
		const frame = () => {
			const t = wide ? 13 : 8;
			return (
				F.ring([cx, cy], r + t * 0.5 + (wide ? 3 : 2), t + (wide ? 6 : 4), C.rim, 'opacity=".45"') +
				F.ring([cx, cy], r, t, C.frame) +
				F.ring([cx, cy], r - t * 0.5, wide ? 2.4 : 1.6, C.rim)
			);
		};
		/** Boards on the wall, a skirting board and a floor that runs towards you. */
		const inside = () => {
			const gap = wide ? 46 : 26;
			const high = wide ? 19 : 11;
			const deep = h - floor;
			const boards = range(Math.ceil(w / gap) + 8, (i) => {
				const at0 = cx + (i - Math.ceil(w / gap / 2) - 3.5) * gap;
				/** Where a board begins at the wall. */
				const far = (v) => cx + (v - cx) * 1;
				/** Where the same board ends, close to you. */
				const close = (v) => cx + (v - cx) * (1 + (deep / h) * 3.4);
				return [at0, far(at0), close(at0), far(at0 + gap), close(at0 + gap), i];
			});
			return (
				`<rect x="-2" y="-2" width="${w + 4}" height="${n(floor + 4)}" fill="${C.wall}"/>` +
				line(
					range(
						Math.ceil(w / (gap * 1.5)) + 1,
						(i) => `M${n((i + 0.4) * gap * 1.5)} 0V${n(floor)}`
					).join(''),
					C.panel,
					1.2
				) +
				fill(box(-2, floor, w + 4, deep + 4), C.floor) +
				fill(
					boards
						.filter((b) => b[5] % 2)
						.map(([, a, b, c, d]) =>
							poly([
								[a, floor],
								[c, floor],
								[d, h + 2],
								[b, h + 2]
							])
						)
						.join(''),
					C.plank
				) +
				line(
					boards
						.map(([, a, b, , , i]) => {
							const t = (((i * 37) % 10) / 10) * 0.7 + 0.12;
							const y = floor + deep * t;
							const e = boards[(i + 1) % boards.length];
							/** A place on the side of a board, between the wall and you. */
							const mix = (p, q) => p + (q - p) * t;
							return `M${n(a)} ${n(floor)}L${n(b)} ${n(h)}${e && e[1] > a ? `M${n(mix(a, b))} ${n(y)}H${n(mix(e[1], e[2]))}` : ''}`;
						})
						.join(''),
					C.gap,
					wide ? 1.4 : 0.9
				) +
				fill(box(-2, floor - high, w + 4, high), C.skirt) +
				fill(box(-2, floor - high * 0.3, w + 4, high * 0.3), C.skirtLow) +
				line(`M-2 ${n(floor - high)}H${w + 4}`, '#fff', wide ? 1.6 : 1)
			);
		};

		/* ---- the labels and their lines ---- */
		const spot = (a, b) => [x + a * k, floor + b * k];
		/** A dotted line from a part of you to the nearest edge of its label. */
		const lead = ([px, py], b) => {
			const [ex, ey] = [
				P.clamp(px, b.x + 14, b.x + b.w - 14),
				P.clamp(py, b.y + 14, b.y + b.h - 14)
			];
			const inX = px > b.x && px < b.x + b.w;
			const to = inX ? [ex, py < b.y ? b.y : b.y + b.h] : [px < b.x ? b.x : b.x + b.w, ey];
			return (
				line(
					`M${at([px, py])}L${at(to)}`,
					C.ink,
					wide ? 2.4 : 2,
					`stroke-dasharray="${wide ? '1 7' : '1 6'}"`
				) +
				F.dot([px, py], wide ? 6 : 4.2, '#fff') +
				F.dot([px, py], wide ? 3.4 : 2.4, C.ink)
			);
		};
		const thigh = run ? [-11, -58] : [-11, -54];
		const s = wide ? 3 : 1.72;
		const [catX, bottleX] = wide ? [96, 168] : [52, 104];
		return (
			inside() +
			(outside ? outside({ cx, cy, r, C }) : view()) +
			frame() +
			// The rug, the scale and you.
			`<ellipse cx="${n(x)}" cy="${n(floor + 11 * k)}" rx="${n((wide ? 62 : 58) * k)}" ry="${n(8.4 * k)}" fill="${C.rug[0]}"/>` +
			`<ellipse cx="${n(x)}" cy="${n(floor + 11 * k)}" rx="${n((wide ? 58 : 54) * k)}" ry="${n(7.2 * k)}" fill="none" stroke="${C.rug[1]}" stroke-width="${n(0.9 * k)}"/>` +
			`<ellipse cx="${n(x + 3 * k)}" cy="${n(floor + 13.5 * k)}" rx="${n(38 * k)}" ry="${n(3.2 * k)}" fill="${C.ink}" opacity=".28"/>` +
			(behind ? group(x, floor + 0.6 * k, k, behind) : '') +
			group(
				x,
				floor,
				k,
				B.scale(kg === null ? 0 : P.clamp((kg - 72) * 1.2 + 5, -70, 70), {
					body: C.ink,
					edge: C.edge,
					mat: C.mat,
					wide: 32
				})
			) +
			`<ellipse cx="${n(x - 9.5 * k)}" cy="${n(floor)}" rx="${n(8 * k)}" ry="${n(1.6 * k)}" fill="#000" opacity=".3"/><ellipse cx="${n(x + 11 * k)}" cy="${n(floor)}" rx="${n(8 * k)}" ry="${n(1.6 * k)}" fill="#000" opacity=".3"/>` +
			group(x, floor + 0.6 * k, k, you ?? B.front(who, { run })) +
			group(x + 8.4 * k, floor - 127 * k, k * 1.02, B.heart()) +
			// The cat, and the bottle with your form.
			`<ellipse cx="${n(catX - 2 * s)}" cy="${n(floor + 12 * k)}" rx="${n(16 * s)}" ry="${n(2.2 * s)}" fill="${C.ink}" opacity=".2"/>` +
			group(catX, floor + 11.4 * k, s, B.catSits()) +
			`<ellipse cx="${n(bottleX + 2 * s)}" cy="${n(floor + 14.6 * k)}" rx="${n(7 * s)}" ry="${n(1.6 * s)}" fill="${C.ink}" opacity=".24"/>` +
			F.bottle([bottleX, floor + 14.6 * k], 0, full, F.WHO[who], s * 0.98) +
			lead(spot(8.4, -121.6), labels.hr) +
			lead(spot(...thigh), labels.main) +
			lead(spot(26, 3), labels.kg)
		);
	};
	return { room };
})();

/* ==== Only for the copied pages: reads the old drawing and puts the new one in its place. ==== */
(() => {
	if (A.now || !/^athlete/.test(A.page)) return;
	const old = A.one('.scene > svg');
	const [, , w, h] = old.getAttribute('viewBox').split(' ').map(Number);
	const floor = Number(A.one('rect[fill="var(--body-floor)"]', old).getAttribute('y'));
	const round = A.one('circle[fill="var(--body-far)"]', old);
	const [x, y, r] = ['cx', 'cy', 'r'].map((k) => Number(round.getAttribute(k)));
	const scene = A.one('.scene');
	const label = (field) => A.box(A.one(`.part[data-field="${field}"]`), scene);
	const kg = Number(
		A.one('.part[data-field="kg"] b')
			?.textContent.replace(',', '.')
			.match(/[\d.]+/)?.[0] ?? 0
	);
	/* The app tells the form in words; the bottle shows the same thing. */
	const words = `${A.one('.says h1')?.textContent ?? ''} ${A.one('.says .more')?.textContent ?? ''}`;
	const full = /fresh|ready|rested/i.test(words)
		? 0.92
		: /very tired|too much|rest/i.test(words)
			? 0.12
			: /tired/i.test(words)
				? 0.34
				: 0.62;
	const room = A.water ? (size) => FRONTS.room(A.water, size) : ATHLETE.room;
	A.replace(
		old,
		w,
		h,
		room({
			w,
			h,
			floor,
			pane: { x, y, r },
			who: /woman/.test(A.page) || A.one('.art')?.dataset.body === 'woman' ? 'woman' : 'man',
			run: /run/.test(A.page),
			kg,
			full,
			labels: { hr: label('hr'), main: label('main'), kg: label('kg') }
		})
	);
	if (w <= 500) A.css('.says .more{max-width:8.2rem!important}');
})();
