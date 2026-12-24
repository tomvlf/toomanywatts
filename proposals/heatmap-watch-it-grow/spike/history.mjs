// SPDX-License-Identifier: Apache-2.0
// Realistic GPS tracks from the prototype's roads: 1 Hz fixes, drifting error, known truth.
import fs from 'node:fs';
import vm from 'node:vm';
const c = {};
vm.createContext(c);
vm.runInContext(
	fs.readFileSync(new URL('../../../docs/prototypes/heatmap/data.js', import.meta.url), 'utf8'),
	c
);
const H = c.HEAT;
export const roads = H.roads.map((f) => {
	const p = [];
	let x = 0,
		y = 0;
	for (let i = 0; i < f.length; i += 2) {
		x += f[i];
		y += f[i + 1];
		p.push([x / 1e5, y / 1e5]);
	}
	return p;
});
const M = (Math.PI / 180) * 6371008.8;
export const dist = (a, b) =>
	Math.hypot((a[0] - b[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180), a[1] - b[1]) * M;
export const roadKm = roads.map((l) => {
	let s = 0;
	for (let i = 1; i < l.length; i++) s += dist(l[i - 1], l[i]);
	return s / 1000;
});
let seed = 7;
const rnd = () => {
	seed = (seed * 1664525 + 1013904223) >>> 0;
	return seed / 2 ** 32;
};
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
/** drift: slowly wandering error with this standard deviation in metres */
function track(ids, step, sd) {
	const segs = [];
	let cur = null,
		end = null;
	for (const id of ids) {
		let l = roads[id];
		const near = (p) => end && dist(p, end) < 2;
		if (end && !near(l[0]) && near(l[l.length - 1])) l = [...l].reverse();
		if (!cur || !near(l[0])) {
			cur = [];
			segs.push(cur);
			cur.push(l[0]);
		}
		for (let i = 1; i < l.length; i++) cur.push(l[i]);
		end = l[l.length - 1];
	}
	let ex = gauss() * sd,
		ey = gauss() * sd;
	const a = 0.98,
		b = Math.sqrt(1 - a * a);
	return segs
		.map((s) => {
			const out = [];
			let left = 0;
			for (let i = 1; i < s.length; i++) {
				const d = dist(s[i - 1], s[i]);
				let at = left;
				while (at < d) {
					const t = at / d;
					ex = a * ex + b * gauss() * sd;
					ey = a * ey + b * gauss() * sd;
					const lat = s[i - 1][1] + (s[i][1] - s[i - 1][1]) * t + ey / M;
					const lng =
						s[i - 1][0] + (s[i][0] - s[i - 1][0]) * t + ex / M / Math.cos((lat * Math.PI) / 180);
					out.push(lat, lng);
					at += step;
				}
				left = at - d;
			}
			return Float64Array.from(out);
		})
		.filter((s) => s.length >= 4);
}
export function history(copies, sd) {
	const acts = [];
	for (let k = 0; k < copies; k++)
		for (const r of H.rides) {
			const day = Date.parse(r[0]) - k * 3 * 365.25 * 864e5;
			acts.push({ day, sport: r[1], ids: r[5], segments: track(r[5], r[1] === 'run' ? 3 : 7, sd) });
		}
	acts.sort((a, b) => a.day - b.day);
	const d0 = new Date(acts[0].day);
	const zero = d0.getUTCFullYear() * 12 + d0.getUTCMonth();
	for (const a of acts) {
		const d = new Date(a.day);
		a.month = d.getUTCFullYear() * 12 + d.getUTCMonth() - zero;
	}
	return { acts, zero, months: acts.at(-1).month + 1 };
}
export function truth(h) {
	const had = new Set(),
		g = Array(h.months).fill(0);
	for (const a of h.acts)
		for (const id of a.ids)
			if (!had.has(id)) {
				had.add(id);
				g[a.month] += roadKm[id];
			}
	return g;
}
