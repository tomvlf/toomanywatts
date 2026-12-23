// SPDX-License-Identifier: Apache-2.0
// The posters of scenes.js as wide landscapes for prototype 11. Each world draws its own backdrop
// at any size; the rider's season is the front hill, coloured in the same poster's ground tones.
window.WORLDS = (() => {
	const f = (n) => n.toFixed(1);
	const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
	const c = (x, y, r, fill) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/>`;
	const r = (x, y, w, h, fill, rx = 0) =>
		`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}"/>`;
	const row = (n, fn) => Array.from({ length: Math.ceil(n) }, (_, i) => fn(i)).join('');
	/** A steady spread of values in 0..1, so a landscape looks the same on every draw. */
	const mix = (i, k = 53) => ((i * k + 17) % 97) / 97;
	const hill = (o, y, amp, wave, off, fill) =>
		p(
			`M0 ${o.h}${row(o.w / 12 + 2, (i) => {
				const x = i * 12;
				const t =
					Math.sin(x / (wave * o.u) + off) + 0.35 * Math.sin(x / (wave * 0.47 * o.u) + off * 2);
				return `L${x} ${f(y - amp * o.u * (0.5 + 0.4 * t))}`;
			})}V${o.h}z`,
			fill
		);
	const pine = (x, y, h, fill) =>
		p(
			`M${f(x)} ${f(y - h)}l${f(h * 0.2)} ${f(h * 0.4)}h${f(-h * 0.09)}l${f(h * 0.17)} ${f(h * 0.32)}h${f(-h * 0.1)}l${f(h * 0.13)} ${f(h * 0.3)}h${f(-h * 0.62)}l${f(h * 0.13)} ${f(-h * 0.3)}h${f(-h * 0.1)}l${f(h * 0.17)} ${f(-h * 0.32)}h${f(-h * 0.09)}z`,
			fill
		);
	const poplar = (x, y, h, fill) =>
		`<ellipse cx="${f(x)}" cy="${f(y - h / 2 + 4)}" rx="${f(h * 0.13)}" ry="${f(h / 2)}" fill="${fill}"/>`;
	/** A summit with a snowcap that follows its two slopes. */
	const summit = (x, y, half, base, fill, snow) => {
		const k = (base - y) / half,
			s = Math.min(half * 0.3, 34);
		return (
			p(`M${f(x - half)} ${f(base)}L${f(x)} ${f(y)}L${f(x + half)} ${f(base)}z`, fill) +
			(snow
				? p(
						`M${f(x)} ${f(y)}L${f(x - s)} ${f(y + s * k)}l${f(s * 0.55)} ${f(-s * 0.3)} ${f(s * 0.4)} ${f(s * 0.5)} ${f(s * 0.45)} ${f(-s * 0.55)}L${f(x + s)} ${f(y + s * k)}z`,
						snow
					)
				: '')
		);
	};
	const cloud = (x, y, u, fill) =>
		p(
			`M${f(x)} ${f(y)}h${70 * u}a${18 * u} ${18 * u} 0 0 0 0 ${-36 * u} ${26 * u} ${26 * u} 0 0 0 ${-50 * u} ${-6 * u} ${22 * u} ${22 * u} 0 0 0 ${-20 * u} ${42 * u}z`,
			fill
		);
	const parasol = (x, y, u, fill) =>
		`<g transform="translate(${f(x)} ${f(y)}) rotate(-10) scale(${u})">${r(-2, -58, 4, 62, '#7a2c3e')}${p('M-34 -54a34 30 0 0 1 68 0z', fill)}${p('M-12 -54a12 30 0 0 1 24 0z', '#fff')}</g>`;
	const flag = (x, y, pole, cloth) =>
		`<path d="M${f(x)} ${f(y)}v-46" stroke="${pole}" stroke-width="3.500" stroke-linecap="round"/><path d="M${f(x)} ${f(y - 46)}h-32l8 10-8 10h32z" fill="${cloth}"/>`;
	const gate = (x, y) =>
		r(x - 58, y - 52, 6, 56, '#f0533f') +
		r(x - 6, y - 52, 6, 56, '#f0533f') +
		r(x - 58, y - 56, 58, 19, '#f0533f', 2) +
		row(7, (i) => r(x - 53.5 + i * 7, y - (i % 2 ? 46.5 : 51.5), 7, 5, '#fff'));

	// o: w, h, u (scale of motifs), far (horizon), y(share) (the season's height at 0..1 of the width)
	// and free(share) (false behind the hours label, where nothing should stand)
	return {
		'gran-fondo': {
			ground: ['#c65f45', '#8a3b41', '#4c2238'],
			line: '#ffe9c9',
			finish: (x, y) => flag(x, y, '#4c2238', '#d8321f'),
			back: (o) =>
				c(o.w * 0.72, o.far - 62 * o.u, 60 * o.u, '#fff1d0') +
				hill(o, o.far + 26 * o.u, 74, 120, 4.3, '#f0955c') +
				hill(o, o.far + 74 * o.u, 60, 90, 1.2, '#dd7a50')
		},
		century: {
			ground: ['#f2c744', '#dba92c', '#2f6b4a'],
			line: '#39414b',
			dashes: '#fff',
			finish: (x, y) => flag(x, y, '#0c2a3a', '#e8483f'),
			back: (o) =>
				c(o.w * 0.24, o.far - 62 * o.u, 30 * o.u, '#fff8d6') +
				row(o.w / 420, (i) =>
					cloud(o.w * 0.56 + i * 330 * o.u, o.far - (50 + mix(i) * 40) * o.u, o.u, '#e6f6fd')
				) +
				hill(o, o.far + 34 * o.u, 40, 110, 0.6, '#8bb84f') +
				hill(o, o.far + 62 * o.u, 34, 80, 3, '#5f9a4a'),
			stand: (o) =>
				[0.05, 0.095, 0.14, 0.185, 0.4, 0.445, 0.49, 0.72, 0.765]
					.map((at, i) =>
						!o.free(at)
							? ''
							: poplar(
									o.w * at,
									o.y(at),
									(78 - [0, 12, 24, 36, 4, 16, 28, 0, 14][i]) * o.u,
									'#2f6b4a'
								)
					)
					.join('')
		},
		'holiday-rides': {
			ground: ['#f7dcae', '#e39a7c', '#7a2c3e'],
			line: '#ffffff',
			finish: (x, y) => flag(x, y, '#7a2c3e', '#e8483f'),
			back: (o) => {
				const x = o.w * 0.56,
					sea = o.far - 30 * o.u;
				return (
					c(x, sea - 14 * o.u, 66 * o.u, '#ffe27a') +
					p(
						`M0 ${f(sea)}l${40 * o.u} ${-26 * o.u} ${34 * o.u} ${14 * o.u} ${30 * o.u} ${-10 * o.u} ${26 * o.u} ${22 * o.u}z`,
						'#176b80'
					) +
					r(0, sea, o.w, o.h, '#1f8fa8') +
					row(9, (i) =>
						r(
							x - (58 - i * 5) * o.u,
							sea + (10 + i * 17) * o.u,
							(116 - i * 10) * o.u,
							6 * o.u,
							'#ffe27a',
							3
						)
					)
				);
			},
			stand: (o) =>
				o.w > 700
					? parasol(o.w * 0.43, o.y(0.43), o.u, '#e8483f') +
						parasol(o.w * 0.66, o.y(0.66), o.u, '#1f8fa8')
					: parasol(o.w * 0.24, o.y(0.24), o.u, '#e8483f')
		},
		'mountain-stage-5': {
			ground: ['#234a86', '#1b3a6d', '#142e58'],
			line: '#ffd34d',
			finish: (x, y) => flag(x, y, '#ffffff', '#ff6b4a'),
			back: (o) =>
				row(o.w / (118 * o.u) + 1, (i) =>
					summit(
						(i * 118 + 24) * o.u,
						o.far - (30 + mix(i, 41) * 84) * o.u,
						(104 + mix(i) * 40) * o.u,
						o.far + 130 * o.u,
						i % 2 ? '#7fa3d8' : '#6f97cf',
						'#fff'
					)
				) +
				p(`M0 ${f(o.far + 110 * o.u)}H${o.w}V${o.h}H0z`, '#4470b0') +
				row(o.w / (150 * o.u) + 1, (i) =>
					summit(
						(i * 150 - 10) * o.u,
						o.far + (18 + mix(i, 29) * 44) * o.u,
						130 * o.u,
						o.far + 130 * o.u,
						'#4470b0'
					)
				)
		},
		'half-marathon': {
			ground: ['#1b7466', '#0f5a52', '#0b443e'],
			line: '#ff8f66',
			finish: (x, y) => flag(x, y, '#0d3a33', '#f0633f'),
			back: (o) => {
				const deck = o.far + 8 * o.u,
					arch = 104 * o.u;
				return (
					c(o.w * 0.34, o.far - 80 * o.u, 32 * o.u, '#fff') +
					row(o.w / (46 * o.u) + 1, (i) =>
						r(
							(i * 46 - 8) * o.u,
							o.far - (18 + mix(i) * 84) * o.u,
							40 * o.u,
							240 * o.u,
							i % 2 ? '#5fb09a' : '#7cc3ae'
						)
					) +
					r(0, deck, o.w, o.h, '#3d9481') +
					row(
						o.w / arch + 1,
						(i) =>
							`<path d="M${f(i * arch - 30 * o.u)} ${f(deck)}a${f(arch / 2)} ${f(48 * o.u)} 0 0 1 ${f(arch)} 0" fill="none" stroke="#f4f1e4" stroke-width="${f(9 * o.u)}"/>` +
							r(i * arch - 36 * o.u, deck - 6 * o.u, 12 * o.u, 60 * o.u, '#f4f1e4')
					) +
					r(0, deck - 5 * o.u, o.w, 12 * o.u, '#f4f1e4')
				);
			}
		},
		marathon: {
			ground: ['#46319d', '#2c1c63', '#1e1249'],
			line: '#efeafd',
			finish: gate,
			back: (o) =>
				c(o.w * 0.3, o.far - 66 * o.u, 36 * o.u, '#fbb13c') +
				row(o.w / (52 * o.u) + 1, (i) =>
					r(
						(i * 52 - 10) * o.u,
						o.far - (20 + mix(i, 71) * 104) * o.u,
						46 * o.u,
						o.h,
						i % 2 ? '#9a8ae0' : '#b8acef'
					)
				) +
				row(o.w / (70 * o.u) + 1, (i) => {
					const y = o.far + (62 - mix(i, 47) * 62) * o.u;
					return (
						r((i * 70 - 14) * o.u, y, 60 * o.u, o.h, '#6a56c8') +
						row(9, (k) =>
							mix(i * 9 + k, 61) > 0.42
								? r(
										(i * 70 - 4 + (k % 3) * 15) * o.u,
										y + (12 + Math.floor(k / 3) * 22) * o.u,
										8 * o.u,
										11 * o.u,
										'#fbd48c'
									)
								: ''
						)
					);
				})
		},
		'trail-stage-5': {
			ground: ['#3c6e43', '#2a5636', '#1b3d2a'],
			line: '#f3e3b2',
			finish: (x, y) => flag(x, y, '#1d3312', '#e8553a'),
			back: (o) =>
				row(o.w / (150 * o.u) + 1, (i) =>
					summit(
						(i * 150 + 70) * o.u,
						o.far - (24 + mix(i, 41) * 60) * o.u,
						150 * o.u,
						o.far + 100 * o.u,
						i % 2 ? '#b7d28c' : '#a8c77c'
					)
				) +
				r(0, o.far + 64 * o.u, o.w, o.h, '#7fab66') +
				row(o.w / (42 * o.u) + 1, (i) =>
					pine((i * 42 + 8) * o.u, o.far + (72 + mix(i, 31) * 20) * o.u, 84 * o.u, '#7fab66')
				) +
				r(0, o.far + 112 * o.u, o.w, o.h, '#5c8f55') +
				row(o.w / (56 * o.u) + 1, (i) =>
					pine((i * 56 - 8) * o.u, o.far + (120 + mix(i, 29) * 18) * o.u, 104 * o.u, '#5c8f55')
				),
			stand: (o) =>
				[0.03, 0.12, 0.2, 0.43, 0.5, 0.7]
					.map((at, i) =>
						!o.free(at) ? '' : pine(o.w * at, o.y(at) + 8, (100 - ((i * 37) % 50)) * o.u, '#1f4a30')
					)
					.join('')
		},
		fitness: {
			ground: ['#c93f22', '#8f2412', '#5b140a'],
			line: '#ffffff',
			lanes: '#ffffff',
			finish: (x, y) => flag(x, y, '#2d0b05', '#ffe27a'),
			back: (o) =>
				[
					[1, '#f4603f'],
					[0.84, '#ff9c84'],
					[0.825, '#e5512f'],
					[0.66, '#ff9c84'],
					[0.645, '#d8482a']
				]
					.map(
						([k, fill]) =>
							`<ellipse cx="${f(o.w * 0.6)}" cy="${f(o.h)}" rx="${f(o.w * 0.8 * k)}" ry="${f((o.h - o.far + 96 * o.u) * k)}" fill="${fill}"/>`
					)
					.join('') + c(o.w * 0.14, o.far - 66 * o.u, 22 * o.u, '#ffe27a')
		}
	};
})();
