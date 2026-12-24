// SPDX-License-Identifier: Apache-2.0
// Draws the whole catalog (2,178 climbs) with the drawing rules of the plan, section 6.3, and
// measures each layer with the processor slowed down 6 times. Proof that the rules stay readable
// and under 50 ms per task; not code to copy into the app.
// Usage: node proposals/climbs-map-and-list/density.mjs [picture folder]
import { chromium } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const data = new URL('src/lib/contexts/analysis/data/climbs/', root);
const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const all = readdirSync(data)
	.filter((name) => /^[a-z]{2}\.json$/.test(name))
	.flatMap((name) => JSON.parse(readFileSync(new URL(name, data), 'utf8')));

/** Keep the points that lie more than `tol` metres off the line (Douglas-Peucker). */
function thin(points, tol) {
	const k = Math.cos((points[0].lat * Math.PI) / 180);
	const flat = points.map((p) => [p.lng * k * 111320, p.lat * 111320]);
	const keep = new Set([0, flat.length - 1]);
	const stack = [[0, flat.length - 1]];
	while (stack.length) {
		const [a, b] = stack.pop();
		const [dx, dy] = [flat[b][0] - flat[a][0], flat[b][1] - flat[a][1]];
		const long = dx * dx + dy * dy || 1e-9;
		let [most, at] = [tol, -1];
		for (let i = a + 1; i < b; i++) {
			const [x, y] = [flat[i][0] - flat[a][0], flat[i][1] - flat[a][1]];
			const t = Math.max(0, Math.min(1, (x * dx + y * dy) / long));
			const off = Math.hypot(x - t * dx, y - t * dy);
			if (off > most) [most, at] = [off, i];
		}
		if (at > 0) {
			keep.add(at);
			stack.push([a, at], [at, b]);
		}
	}
	return [...keep].sort((a, b) => a - b).map((i) => [points[i].lng, points[i].lat]);
}
// Stand-in for a rider's history: a few well-known climbs count as ridden.
const RIDDEN =
	/cauberg|keutenberg|eyserbosweg|kwaremont|paterberg|koppenberg|redoute|stockeu|alpe-dhuez|b-doin|ballon|galibier/;
const climbs = all.map((c) => ({
	name: c.name,
	ridden: RIDDEN.test(c.id),
	gain: c.published?.gainM ?? c.lengthM * 0.05,
	road: thin(c.checkpoints, 20)
}));

const VIEWS = {
	europe: [5, 47, 4000],
	alps: [6.6, 45, 40000],
	ardennes: [5.7, 50.4, 90000],
	limburg: [5.88, 50.84, 500000]
};
const SCREENS = { phone: [390, 844], desktop: [1360, 850] };
const browser = await chromium.launch();
for (const [screen, [w, h]] of Object.entries(SCREENS)) {
	const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
	await page.setContent(
		`<style>body{margin:0}canvas{position:absolute;width:${w}px;height:${h}px}</style><canvas width=${w * 2} height=${h * 2}></canvas><canvas width=${w * 2} height=${h * 2}></canvas>`
	);
	await page.addScriptTag({ path: fileURLToPath(new URL('docs/prototypes/climbs/data.js', root)) });
	const slow = await page.context().newCDPSession(page);
	await slow.send('Emulation.setCPUThrottlingRate', { rate: 6 });
	await page.evaluate(
		({ climbs, w, h }) => {
			const [under, over] = [...document.querySelectorAll('canvas')].map((c) => c.getContext('2d'));
			const px = (lng) => lng / 360 + 0.5;
			const py = (lat) =>
				0.5 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / (2 * Math.PI);
			const path = (lines, close, every = 1) => {
				const p = new Path2D();
				for (const line of lines) {
					if (every > 1 && line.length < 40) continue;
					line.forEach(([x, y], i) => i % every || p[i ? 'lineTo' : 'moveTo'](px(x), py(y)));
					if (close) p.closePath();
				}
				return p;
			};
			const [land, coarse, water] = [path(LAND, true), path(LAND, true, 3), path(WATER, false)];
			const roads = climbs
				.map((c) => {
					const q = c.road.map(([x, y]) => [px(x), py(y)]);
					const [xs, ys] = [q.map((p) => p[0]), q.map((p) => p[1])];
					return {
						...c,
						q,
						box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
					};
				})
				.sort((a, b) => b.ridden - a.ridden || b.gain - a.gain);
			const dot = (fill, edge) => {
				const c = new OffscreenCanvas(36, 36);
				const p = c.getContext('2d');
				p.scale(2, 2);
				p.arc(9, 9, 7, 0, 7);
				p.fillStyle = fill;
				p.fill();
				p.strokeStyle = edge;
				p.lineWidth = 2.5;
				p.stroke();
				return c;
			};
			const [mine, open] = [dot('#c22f4e', '#ffffff'), dot('#ffffff', '#5d7480')];
			globalThis.ground = (x, y, z) => {
				under.setTransform(2, 0, 0, 2, 0, 0);
				under.fillStyle = '#c5dfe6';
				under.fillRect(0, 0, w, h);
				under.setTransform(2 * z, 0, 0, 2 * z, 2 * (w / 2 - x * z), 2 * (h / 2 - y * z));
				const shape = z < 12000 ? coarse : land;
				under.fillStyle = '#f4f6ee';
				under.fill(shape);
				under.strokeStyle = '#b9c6bd';
				under.lineWidth = 1.2 / z;
				under.stroke(shape);
				if (z < 12000) return;
				under.strokeStyle = '#b4d5de';
				under.lineWidth = Math.min(5, Math.max(1, z / 30000)) / z;
				under.stroke(water);
			};
			globalThis.marks = (x, y, z) => {
				over.setTransform(2, 0, 0, 2, 0, 0);
				over.clearRect(0, 0, w, h);
				const sx = (v) => (v - x) * z + w / 2;
				const sy = (v) => (v - y) * z + h / 2;
				const near = roads.filter(
					(r) =>
						sx(r.box[2]) > -20 &&
						sx(r.box[0]) < w + 20 &&
						sy(r.box[3]) > -20 &&
						sy(r.box[1]) < h + 20
				);
				// A full dot claims a cell of 20 px around it; whatever finds its cell taken is a speck.
				const taken = new Set();
				const [full, specks] = [[], []];
				for (const r of near) {
					const [ex, ey] = [sx(r.q.at(-1)[0]), sy(r.q.at(-1)[1])];
					const [cx, cy] = [Math.floor(ex / 20), Math.floor(ey / 20)];
					let free = r.ridden || z >= 12000;
					for (let i = -1; free && !r.ridden && i < 2; i++)
						for (let j = -1; j < 2; j++) if (taken.has(`${cx + i},${cy + j}`)) free = false;
					if (free) taken.add(`${cx},${cy}`);
					(free ? full : specks).push([r, ex, ey]);
				}
				over.fillStyle = '#5d7480';
				over.beginPath();
				for (const [, ex, ey] of specks) over.rect(ex - 1.25, ey - 1.25, 2.5, 2.5);
				over.fill();
				over.lineCap = over.lineJoin = 'round';
				const lines = { mine: new Path2D(), open: new Path2D() };
				for (const [r, ex, ey] of full) {
					if (Math.hypot(ex - sx(r.q[0][0]), ey - sy(r.q[0][1])) < 14) continue;
					const p = r.ridden ? lines.mine : lines.open;
					// Steps under 3 px are invisible, and cost most of the time in the mountains.
					let [lx, ly] = [Infinity, Infinity];
					r.q.forEach(([a, b], i) => {
						const [X, Y] = [sx(a), sy(b)];
						if (i && i < r.q.length - 1 && Math.hypot(X - lx, Y - ly) < 3) return;
						p[i ? 'lineTo' : 'moveTo'](X, Y);
						[lx, ly] = [X, Y];
					});
				}
				for (const [p, color] of [
					[lines.open, '#5d7480'],
					[lines.mine, '#c22f4e']
				]) {
					over.strokeStyle = '#ffffff';
					over.lineWidth = 8;
					over.stroke(p);
					over.strokeStyle = color;
					over.lineWidth = 4;
					over.stroke(p);
				}
				for (const [r, ex, ey] of full.reverse())
					over.drawImage(r.ridden ? mine : open, ex - 9, ey - 9, 18, 18);
				return `${near.length} in view, ${full.length} dots`;
			};
			globalThis.time = async (name, lng, lat, z) => {
				const view = [px(lng), py(lat), z];
				const cost = { ground: [], marks: [] };
				let note;
				for (let i = 0; i < 7; i++)
					for (const [layer, pen] of [
						['ground', under],
						['marks', over]
					]) {
						await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
						const start = performance.now();
						const said = globalThis[layer](...view);
						pen.getImageData(0, 0, 1, 1); // waits until it is really drawn
						cost[layer].push(performance.now() - start);
						note = said ?? note;
					}
				const mid = (list) => Math.round(list.sort((a, b) => a - b)[3]);
				return `${name}: ground ${mid(cost.ground)} ms, climbs ${mid(cost.marks)} ms (${note})`;
			};
		},
		{ climbs, w, h }
	);
	for (const [name, view] of Object.entries(VIEWS)) {
		console.log(screen, await page.evaluate(([name, view]) => time(name, ...view), [name, view]));
		if (out) await page.screenshot({ path: join(out, `${screen}-${name}.png`) });
	}
	await page.close();
}
await browser.close();
