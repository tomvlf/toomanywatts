// SPDX-License-Identifier: Apache-2.0
/* The four roads of Time and legs, in the flat style of the coach's posters: a flat road, a single
   track through a forest, a steady climb and a wall. The colours are the posters' own. */
globalThis.SCENES = (() => {
	const n = (v) => String(Math.round(v * 10) / 10);
	const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
	const circle = (x, y, r, fill) =>
		`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
	const times = (count, make) =>
		Array.from({ length: Math.ceil(count) }, (_, i) => make(i)).join('');
	/** A steady spread of values in 0..1, so a scene looks the same on every draw. */
	const mix = (i, k = 53) => ((i * k + 17) % 97) / 97;

	const pine = (x, y, h, fill) =>
		path(
			`M${n(x)} ${n(y - h)}l${n(h * 0.2)} ${n(h * 0.4)}h${n(-h * 0.09)}l${n(h * 0.17)} ${n(h * 0.32)}h${n(-h * 0.1)}l${n(h * 0.13)} ${n(h * 0.3)}h${n(-h * 0.62)}l${n(h * 0.13)} ${n(-h * 0.3)}h${n(-h * 0.1)}l${n(h * 0.17)} ${n(-h * 0.32)}h${n(-h * 0.09)}z`,
			fill
		);
	const poplar = (x, y, h, fill) =>
		`<ellipse cx="${n(x)}" cy="${n(y - h / 2)}" rx="${n(h * 0.13)}" ry="${n(h / 2)}" fill="${fill}"/>`;
	const cloud = (x, y, u, fill) =>
		path(
			`M${n(x)} ${n(y)}h${n(70 * u)}a${n(18 * u)} ${n(18 * u)} 0 0 0 0 ${n(-36 * u)} ${n(26 * u)} ${n(26 * u)} 0 0 0 ${n(-50 * u)} ${n(-6 * u)} ${n(22 * u)} ${n(22 * u)} 0 0 0 ${n(-20 * u)} ${n(42 * u)}z`,
			fill
		);
	/** One rolling line of hills across the whole width. */
	const hill = (v, y, amp, wave, off, fill) =>
		path(
			`M0 ${n(v.h)}${times(v.w / 12 + 2, (i) => {
				const x = i * 12;
				const swell =
					Math.sin(x / (wave * v.u) + off) + 0.35 * Math.sin(x / (wave * 0.47 * v.u) + off * 2);
				return `L${x} ${n(y - amp * v.u * (0.5 + 0.4 * swell))}`;
			})}V${n(v.h)}z`,
			fill
		);
	/** A rock peak: lit side, shaded side and a snowcap that follows its ridges. */
	const peak = (x, y, left, right, base, lit, shade, snow) => {
		const at = (side, share) => `${n(x + side * share)} ${n(y + (base - y) * share)}`;
		return (
			path(`M${at(-left, 1)}L${at(0, 0)}L${at(right, 1)}z`, lit) +
			path(
				`M${at(0, 0)}L${at(right, 1)}H${n(x - left * 0.12)}L${n(x + right * 0.1)} ${n(y + (base - y) * 0.6)}L${n(x - left * 0.06)} ${n(y + (base - y) * 0.34)}z`,
				shade
			) +
			path(
				`M${at(0, 0)}L${at(-left, 0.24)}L${n(x - left * 0.1)} ${n(y + (base - y) * 0.18)}L${n(x - left * 0.02)} ${n(y + (base - y) * 0.3)}L${n(x + right * 0.08)} ${n(y + (base - y) * 0.19)}L${at(right, 0.27)}z`,
				snow
			)
		);
	};

	/**
	 * v is the drawing at one size: w, h, u (scale of the motifs), far (the horizon), y(share) the road.
	 * road is the shape of the road: 0 is the foot of the scene, 1 the highest it goes.
	 */
	const SCENES = {
		easy: {
			sky: '#8fd0ee',
			ink: '#0c2a3a',
			ground: ['#f2c744', '#dba92c', '#2f6b4a'],
			way: { color: '#39414b', width: 13, dashes: '#ffffff' },
			reach: 0.3,
			road: () => 0.5,
			back: (v) =>
				circle(v.w * 0.83, v.far - 48 * v.u, 27 * v.u, '#fff8d6') +
				cloud(v.w * 0.52, v.far - 40 * v.u, 0.62 * v.u, '#e6f6fd') +
				(v.far > 280 ? cloud(v.w * 0.14, v.far - 12 * v.u, 0.8 * v.u, '#e6f6fd') : '') +
				hill(v, v.low - 44 * v.u, 14, 150, 0.6, '#8bb84f') +
				hill(v, v.low - 33 * v.u, 10, 110, 3, '#5f9a4a'),
			stand: (v) =>
				[0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.98]
					.map((at, i) => poplar(v.w * at, v.y(at) - 3, (42 + i * 6) * v.u, '#2f6b4a'))
					.join('')
		},
		steady: {
			sky: '#d7e6a5',
			ink: '#1d3312',
			ground: ['#3c6e43', '#2a5636', '#1b3d2a'],
			way: { color: '#f3e3b2', width: 6 },
			reach: 0.62,
			road: (t) => 0.42 + 0.2 * Math.sin(t * 13 + 0.6) + 0.1 * Math.sin(t * 27 + 1) + 0.16 * t,
			back: (v) =>
				times(v.w / (24 * v.u) + 1, (i) =>
					pine(
						i * 24 * v.u,
						v.far + (22 + mix(i) * 12) * v.u,
						(44 + mix(i, 31) * 34 + (i * 24 * v.u > v.w * 0.52 ? 34 : 0)) * v.u,
						'#b7d28c'
					)
				) +
				`<rect y="${n(v.far + 14 * v.u)}" width="${n(v.w)}" height="${n(v.h)}" fill="#b7d28c"/>` +
				times(v.w / (34 * v.u) + 1, (i) =>
					pine(
						(i * 34 + 12) * v.u,
						v.far + (52 + mix(i, 29) * 14) * v.u,
						(54 + mix(i, 41) * 30 + ((i * 34 + 12) * v.u > v.w * 0.55 ? 38 : 0)) * v.u,
						'#7fab66'
					)
				) +
				`<rect y="${n(v.far + 44 * v.u)}" width="${n(v.w)}" height="${n(v.h)}" fill="#7fab66"/>`,
			stand: (v) =>
				[0.03, 0.12, 0.2, 0.33, 0.41, 0.55, 0.61, 0.72, 0.79, 0.9, 0.97]
					.map((at, i) =>
						pine(
							v.w * at,
							v.y(at) + 3,
							(46 + mix(i, 37) * 34 + (at > 0.5 ? 26 : 0)) * v.u,
							i % 2 ? '#5c8f55' : '#3c6e43'
						)
					)
					.join(''),
			front: (v) =>
				[0.075, 0.27, 0.48, 0.665, 0.85]
					.map((at, i) =>
						pine(
							v.w * at,
							v.y(at) + (30 + mix(i) * 10) * v.u,
							(50 + mix(i, 23) * 16) * v.u,
							'#1b3d2a'
						)
					)
					.join('')
		},
		hard: {
			sky: '#ffd08a',
			ink: '#3a1f0b',
			ground: ['#c65f45', '#8a3b41', '#4c2238'],
			way: { color: '#ffe9c9', width: 7 },
			reach: 1,
			flag: '#d8321f',
			road: (t) => 0.04 + 0.9 * (t * t * (3 - 2 * t) * 0.55 + t * 0.45) + 0.025 * Math.sin(t * 17),
			back: (v) =>
				circle(v.w * 0.74, v.far - 34 * v.u, 52 * v.u, '#fff1d0') +
				hill(v, v.far + 30 * v.u, 66, 120, 4.6, '#f0955c') +
				hill(v, v.far + 62 * v.u, 46, 90, 1.2, '#dd7a50')
		},
		out: {
			sky: '#ff8a6b',
			ink: '#2d0b05',
			ground: ['#8f2412', '#5b140a', '#360a06'],
			way: { color: '#ffe27a', width: 7 },
			reach: 1.75,
			flag: '#ffe27a',
			road: (t) => {
				const at = [
					[0, 0.02],
					[0.2, 0.05],
					[0.36, 0.13],
					[0.46, 0.16],
					[0.58, 0.38],
					[0.65, 0.42],
					[0.77, 0.78],
					[0.82, 0.81],
					[0.91, 1],
					[1, 1]
				];
				const i = Math.max(
					1,
					at.findIndex(([x]) => x >= t)
				);
				const [[x0, y0], [x1, y1]] = [at[i - 1], at[i]];
				return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
			},
			back: (v) =>
				peak(
					v.w * 0.17,
					v.far + 14 * v.u,
					120 * v.u,
					120 * v.u,
					v.low + 20,
					'#f4603f',
					'#e5512f',
					'#ffe3d6'
				) +
				peak(
					v.w * 0.7,
					v.far - 92 * v.u,
					170 * v.u,
					170 * v.u,
					v.low + 20,
					'#e5512f',
					'#c93f22',
					'#ffffff'
				) +
				peak(
					v.w * 0.46,
					v.far - 18 * v.u,
					125 * v.u,
					125 * v.u,
					v.low + 20,
					'#d8482a',
					'#b93519',
					'#ffffff'
				)
		}
	};

	const POINTS = 120;
	const profile = (id) =>
		Array.from({ length: POINTS + 1 }, (_, i) => SCENES[id].road(i / POINTS) * SCENES[id].reach);
	const soften = (list, reach) =>
		list.map((_, i) => {
			const part = list.slice(Math.max(0, i - reach), i + reach + 1);
			return part.reduce((sum, value) => sum + value, 0) / part.length;
		});

	/** Where everything lies: box is { w, h, pad, low (foot of the road), rise (px for 1), foot }. */
	const place = (heights, { w, pad, low, rise, foot, top = -Infinity }) => {
		const x = (share) => pad + share * (w - pad * 2);
		// The highest road still ends below what stands at the top of the page.
		const scale = Math.min(rise, (low - top) / Math.max(...heights));
		const ys = heights.map((value) => low - value * scale);
		const y = (share) => {
			const at = Math.min(1, Math.max(0, share)) * POINTS;
			const i = Math.min(POINTS - 1, Math.floor(at));
			return ys[i] + (ys[i + 1] - ys[i]) * (at - i);
		};
		const line = (list) => list.map((value, i) => `L${n(x(i / POINTS))} ${n(value)}`).join('');
		const middle = soften(ys, 6).map((value, i) =>
			Math.max(ys[i] + 12, value + (foot - value) * 0.5)
		);
		const land = (list, bottom) =>
			`M-9 ${n(bottom)}V${n(list[0])}${line(list)}L${n(w + 9)} ${n(list.at(-1))}V${n(bottom)}z`;
		return {
			x,
			y,
			land: [land(ys, foot + 400), land(middle, foot + 400)],
			way: `M-9 ${n(ys[0])}${line(ys)}L${n(w + 9)} ${n(ys.at(-1))}`
		};
	};

	const flag = (x, y, u, color, pole) =>
		path(
			`M${n(x)} ${n(y)}v${n(-58 * u)}`,
			'none',
			` stroke="${pole}" stroke-width="${n(3.5 * u)}" stroke-linecap="round"`
		) +
		path(
			`M${n(x)} ${n(y - 58 * u)}h${n(-26 * u)}l${n(7 * u)} ${n(8 * u)} ${n(-7 * u)} ${n(8 * u)}h${n(26 * u)}z`,
			color
		);

	/** The scenery behind the road; it does not change while the time does. */
	const back = (id, box) => {
		const scene = SCENES[id];
		return `<rect width="${n(box.w)}" height="${n(box.h)}" fill="${scene.sky}"/>${scene.back(box)}`;
	};
	/** What stands on the road's land, behind it. */
	const stand = (id, box, at) =>
		SCENES[id].stand?.({
			...box,
			y: (share) => at.y((share * box.w - box.pad) / (box.w - box.pad * 2))
		}) ?? '';
	const front = (id, box, at) =>
		SCENES[id].front?.({
			...box,
			y: (share) => at.y((share * box.w - box.pad) / (box.w - box.pad * 2))
		}) ?? '';
	/** The land and its road. `done` 0..1 is how far along it you ride; the rest is still to come. */
	const land = (id, box, at) => {
		const { ground, way, flag: color, ink } = SCENES[id];
		const stroke = (more) => `fill="none" stroke-linejoin="round" stroke-linecap="round" ${more}`;
		const width = way.width * (box.thin ?? 1);
		return (
			`<path d="${at.land[0]}" fill="${ground[0]}"/><path d="${at.land[1]}" fill="${ground[1]}"/>` +
			`<rect x="-9" y="${n(box.foot)}" width="${n(box.w + 18)}" height="${n(box.h)}" fill="${ground[2]}"/>` +
			(color && !box.thin ? flag(at.x(1) - 2, at.y(1), box.u, color, ink) : '') +
			`<path class="way" d="${at.way}" ${stroke(`stroke="${way.color}" stroke-width="${width}"`)}/>` +
			(way.dashes
				? `<path d="${at.way}" ${stroke(`stroke="${way.dashes}" stroke-width="${width / 5}" stroke-dasharray="${width * 0.8} ${width}"`)}/>`
				: '')
		);
	};
	/** The same place as a small picture, for its button. */
	const small = (id, w, h) => {
		const box = {
			w,
			h,
			u: 0.42,
			far: h * 0.42,
			pad: 0,
			low: h * 0.62,
			rise: h * (id === 'out' ? 0.34 : 0.4),
			foot: h * 0.62,
			thin: 0.55
		};
		const at = place(profile(id), box);
		return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${back(id, box)}${stand(id, box, at)}${land(id, box, at)}</svg>`;
	};
	return { SCENES, profile, place, back, stand, front, land, small };
})();
