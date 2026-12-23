// SPDX-License-Identifier: Apache-2.0
// Shared hand-coded SVG illustration primitives for the athlete prototypes, ported from the
// reference craft (docs/prototypes/coach-wizard/worlds.js + scenes.js). Flat layered
// landscapes, deterministic variation, motifs that can stand on a data curve.
window.W = (() => {
	const f = (n) => n.toFixed(1);
	const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
	const c = (x, y, r, fill) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/>`;
	const r = (x, y, w, h, fill, rx = 0) =>
		`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}"/>`;
	const row = (n, fn) => Array.from({ length: Math.ceil(n) }, (_, i) => fn(i)).join('');
	/** A steady spread of values in 0..1, so a landscape looks the same on every draw. */
	const mix = (i, k = 53) => ((i * k + 17) % 97) / 97;
	/** Sine hill across the full width; o: {w, h, u}. */
	const hill = (o, y, amp, wave, off, fill) =>
		p(
			`M0 ${o.h}${row(o.w / 12 + 2, (i) => {
				const x = i * 12;
				const t = Math.sin(x / (wave * o.u) + off) + 0.35 * Math.sin(x / (wave * 0.47 * o.u) + off * 2);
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
	const cloud = (x, y, u, fill) =>
		p(
			`M${f(x)} ${f(y)}h${70 * u}a${18 * u} ${18 * u} 0 0 0 0 ${-36 * u} ${26 * u} ${26 * u} 0 0 0 ${-50 * u} ${-6 * u} ${22 * u} ${22 * u} 0 0 0 ${-20 * u} ${42 * u}z`,
			fill
		);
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
	const flag = (x, y, pole, cloth) =>
		`<path d="M${f(x)} ${f(y)}v-46" stroke="${pole}" stroke-width="3.5" stroke-linecap="round"/><path d="M${f(x)} ${f(y - 46)}h-32l8 10-8 10h32z" fill="${cloth}"/>`;
	/** Canvas-measured label pill; clamps itself inside [16, w-16]. */
	const makePill = () => {
		const pen = document.createElement('canvas').getContext('2d');
		return (x, y, text, w, ink = '#17212b') => {
			pen.font = `600 15px ${getComputedStyle(document.body).fontFamily}`;
			const size = pen.measureText(text).width + 24;
			const left = Math.min(w - size - 16, Math.max(16, x - size / 2));
			return `<rect x="${f(left)}" y="${f(y)}" width="${f(size)}" height="30" rx="15" fill="#fff"/><text x="${f(left + size / 2)}" y="${f(y + 20)}" text-anchor="middle" fill="${ink}" font-weight="600" font-size="15">${text}</text>`;
		};
	};
	return { f, p, c, r, row, mix, hill, pine, poplar, cloud, summit, flag, makePill };
})();
