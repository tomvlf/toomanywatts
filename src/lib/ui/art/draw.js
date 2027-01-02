// SPDX-License-Identifier: Apache-2.0
// Drawings shared by home prototypes 11 to 15: the rider and the runner from the Athlete page, seen
// from the side. They are built from joints, so one drawing takes every pose. Units are centimetres
// of a real bike: the hubs lie on y = 0, the ground on y = 34, the rear hub on x = 0.
// Copied from docs/prototypes/home/drawings.js by proposals/your-rider-in-the-whole-app/port.mjs.
export const D = (() => {
	/** Rounds to one decimal, so the drawings stay short. */
	const n = (v) => Math.round(v * 10) / 10;
	/** A point as text, for a path. */
	const at = (p) => `${n(p[0])} ${n(p[1])}`;
	/** Two points added together. */
	const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
	/** The way from b to a. */
	const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
	/** A point k times as far from the middle. */
	const mul = (a, k) => [a[0] * k, a[1] * k];
	/** How long a line from the middle to a point is. */
	const long = (a) => Math.hypot(a[0], a[1]);
	/** The same direction, exactly one long. */
	const unit = (a) => mul(a, 1 / (long(a) || 1));
	/** The direction at a right angle to this one. */
	const side = (a) => [a[1], -a[0]];
	/** A point between a and b: 0 is a, 1 is b. */
	const mix = (a, b, t) => add(a, mul(sub(b, a), t));
	/** Degrees in the measure the computer counts with. */
	const rad = (deg) => (deg * Math.PI) / 180;
	/** Turns a point around the middle, in degrees. */
	const turn = ([x, y], deg) => {
		const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
		return [x * c - y * s, x * s + y * c];
	};
	/** A smooth closed shape through points. */
	const blob = (points) => {
		const k = points.length;
		let d = `M${at(points[0])}`;
		for (let i = 0; i < k; i++) {
			const [a, b, c, e] = [-1, 0, 1, 2].map((j) => points[(i + j + k) % k]);
			d += `C${at(add(b, mul(sub(c, a), 1 / 6)))} ${at(sub(c, mul(sub(e, b), 1 / 6)))} ${at(c)}`;
		}
		return `${d}z`;
	};
	/** A limb from a to b: round ends, each side with its own swell (muscle). */
	const limb = (a, b, ra, rb, up = 0, down = 0, where = 0.35) => {
		const way = sub(b, a);
		const s = unit(side(way));
		/** A point of the limb: `t` of the way along it, `out` beside its middle. */
		const p = (t, out) => add(add(a, mul(way, t)), mul(s, out));
		/** How thick the limb is at `t` of the way. */
		const wide = (t) => ra + (rb - ra) * t;
		return `M${at(p(0, ra))}C${at(p(where * 0.6, wide(where) + up))} ${at(p(where + 0.3, wide(where + 0.3) + up * 0.7))} ${at(p(1, rb))}A${n(rb)} ${n(rb)} 0 0 1 ${at(p(1, -rb))}C${at(p(where + 0.3, -wide(where + 0.3) - down * 0.7))} ${at(p(where * 0.6, -wide(where) - down))} ${at(p(0, -ra))}A${n(ra)} ${n(ra)} 0 0 1 ${at(p(0, ra))}z`;
	};
	/** The joint between two bones, bending to one side. */
	const bend = (a, b, one, two, way = 1) => {
		const gap = Math.min(long(sub(b, a)), one + two - 0.01);
		const u = unit(sub(b, a));
		const x = (gap * gap + one * one - two * two) / (2 * gap);
		const y = Math.sqrt(Math.max(0, one * one - x * x));
		return add(add(a, mul(u, x)), mul(side(u), y * way));
	};
	/** A filled shape. */
	const fill = (d, color, more = '') => `<path d="${d}" fill="${color}" ${more}/>`;
	/** A stroke along a line, with round ends unless `more` asks for others. */
	const line = (d, color, w, more = '') =>
		`<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}"${more.includes('stroke-linecap') ? '' : ' stroke-linecap="round"'} stroke-linejoin="round" ${more}/>`;
	let made = 0;
	/** A name for a clip or a gradient that no other drawing on the page has. */
	const id = (name) => `${name}${++made}`;
	/** The same scattered numbers every time, from 0 to 1. */
	const dice = (seed) => () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	return {
		dice,
		n,
		at,
		add,
		sub,
		mul,
		unit,
		side,
		mix,
		turn,
		blob,
		limb,
		bend,
		fill,
		line,
		id
	};
})();
