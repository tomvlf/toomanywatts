// SPDX-License-Identifier: Apache-2.0
// Checks new-road.mjs against known answers: the prototype rider on real roads, with GPS error added.
// Run: node proposals/heatmap-watch-it-grow/spike/truth.mjs
import { history, truth } from './history.mjs';
import { newRoad } from './new-road.mjs';
for (const sd of [0, 3, 5, 8, 12]) {
	const h = history(1, sd);
	const t = truth(h);
	const s = performance.now();
	const r = newRoad(h.acts, h.months);
	const ms = performance.now() - s;
	const sum = (a) => a.reduce((x, y) => x + y, 0);
	const err = t.map((v, i) => r.gain[i] - v);
	const zero = t.map((v, i) => [v, r.gain[i]]).filter(([v]) => v < 0.5);
	console.log(
		`error ${sd} m: truth ${sum(t).toFixed(0)} km, found ${sum(r.gain).toFixed(0)} km (${((100 * sum(r.gain)) / sum(t) - 100).toFixed(1)}%), worst month off ${Math.max(...err.map(Math.abs)).toFixed(1)} km, mean ${(sum(err.map(Math.abs)) / err.length).toFixed(1)} km; months without new road: ${zero.length}, found there max ${Math.max(0, ...zero.map((z) => z[1])).toFixed(1)}; ${h.acts.length} acts ${h.months} months ${h.acts.reduce((n, a) => n + a.segments.reduce((m, s) => m + s.length / 2, 0), 0)} fixes, segs ${h.acts.reduce((n, a) => n + a.segments.length, 0)}; ${ms.toFixed(0)} ms; bitmap ${(r.bytes / 1e3).toFixed(0)} kB`
	);
	if (sd === 3) console.log(t.map((v, i) => `${v.toFixed(0)}/${r.gain[i].toFixed(0)}`).join(' '));
}
