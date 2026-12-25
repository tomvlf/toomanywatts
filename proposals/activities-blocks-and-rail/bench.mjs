// SPDX-License-Identifier: Apache-2.0
/**
 * Times the drawing this plan proposes on a phone screen with the CPU slowed down 6 times:
 * blocks on one canvas, and list rows only for the months near the screen. Proof, not code to
 * copy. Run from the repository root: node proposals/activities-blocks-and-rail/bench.mjs [activities]
 */
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from '@playwright/test';

const plain = (path) =>
	stripTypeScriptTypes(readFileSync(path, 'utf8'))
		.replace(/import[\s\S]*?from '[^']+';/g, '')
		.replace(/^export /gm, '');
const code =
	plain('src/lib/contexts/analysis/domain/activity-calendar.ts') +
	plain('proposals/activities-blocks-and-rail/activity-periods.ts').replace(
		'const DAY_MS = 86_400_000;',
		''
	);

/** Runs in the page. */
function setup(total) {
	/* global periodAt, layoutBlocks, monthBoxes, itemAt, railMonths, railMarks, hereSpan, addDays */
	const TODAY = '2026-12-24';
	const items = Array.from({ length: total }, (_, i) => ({
		id: `a${i}`,
		sport: i % 3 ? 'ride' : 'run',
		day: addDays(TODAY, -Math.floor((i * 365) / 340)),
		minutes: 30 + ((i * 37) % 200),
		simulated: false
	}));
	const sizes = { heading: 48, row: 60 };
	document.body.innerHTML =
		'<canvas></canvas><div class="scroll"><div class="log"></div></div><div class="rail"></div>';
	const [canvas, scroll, log, rail] = ['canvas', '.scroll', '.log', '.rail'].map((s) =>
		document.querySelector(s)
	);
	const times = {};
	const time = (name, work) => {
		const start = performance.now();
		const result = work();
		(times[name] ??= []).push(performance.now() - start);
		return result;
	};
	const [w, h] = [350, 228];
	canvas.width = w * devicePixelRatio;
	canvas.height = h * devicePixelRatio;
	const pen = canvas.getContext('2d');
	pen.scale(devicePixelRatio, devicePixelRatio);
	let shown = [];
	const paint = (blocks, was, t) => {
		pen.clearRect(0, 0, w, h);
		const old = new Map(was.map((b) => [b.id, b]));
		for (const [sport, color] of [
			['ride', '#c97600'],
			['run', '#ec3f76']
		]) {
			pen.fillStyle = color;
			pen.beginPath();
			for (const b of blocks) {
				if (b.sport !== sport) continue;
				const a = old.get(b.id) ?? b;
				const mix = (key) => a[key] + (b[key] - a[key]) * t;
				const height = mix('height') * h;
				pen.roundRect(
					mix('left') * w,
					h - mix('bottom') * h - height,
					mix('width') * w,
					Math.max(1, height - 1),
					2
				);
			}
			pen.fill();
		}
	};
	const boxes = time('months', () => monthBoxes(items, sizes));
	const months = railMonths(items, TODAY);
	time('rail', () => {
		const minutes = new Map();
		for (const item of items) {
			const key = `${item.day.slice(0, 7)}-01`;
			minutes.set(key, (minutes.get(key) ?? 0) + item.minutes);
		}
		rail.innerHTML = railMarks(months, minutes, 330)
			.map((m) =>
				m.year
					? `<em style="top:${m.at * 100}%">${m.year}</em>`
					: `<i style="top:${m.at * 100}%;width:${m.length * 30}px"></i>`
			)
			.join('');
	});
	time('list', () => {
		log.innerHTML = boxes
			.map((b) => `<section style="height:${b.height}px"><h2>${b.month}</h2><ul></ul></section>`)
			.join('');
	});
	const sections = [...log.children];
	const filled = new Set();
	const row = (i) =>
		`<li><a href="#${i.id}"><span class="d"><b>${+i.day.slice(8)}</b><small>Thu</small></span><span class="ic"><svg viewBox="0 0 24 24" width="22" height="22"><path d="M2 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM15 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0z"/></svg></span><span class="n"><b>Long way home ${i.id}</b><small>${i.minutes}m</small></span><span class="v">42 km</span></a></li>`;
	/** At most one month per frame, the nearest first, so a jump never fills several at once. */
	let waiting = false;
	const fill = () =>
		time('rows', () => {
			const middle = scroll.scrollTop + scroll.clientHeight / 2;
			const away = (b) => Math.max(b.top - middle, middle - b.top - b.height, 0);
			const reach = scroll.clientHeight / 2 + 600;
			for (const i of filled)
				if (away(boxes[i]) >= reach) {
					filled.delete(i);
					sections[i].lastChild.innerHTML = '';
				}
			const empty = boxes.map((_, i) => i).filter((i) => away(boxes[i]) < reach && !filled.has(i));
			if (!empty.length) return;
			const i = empty.reduce((best, at) => (away(boxes[at]) < away(boxes[best]) ? at : best));
			const b = boxes[i];
			filled.add(i);
			sections[i].lastChild.innerHTML = items
				.slice(b.first, b.first + b.count)
				.map(row)
				.join('');
			if (empty.length > 1 && !waiting) {
				waiting = true;
				requestAnimationFrame(() => {
					waiting = false;
					fill();
				});
			}
		});
	fill();
	const show = async (unit, day) => {
		const next = time('layout', () => layoutBlocks(items, periodAt(unit, day)));
		const start = performance.now();
		for (let t = 0; t < 1;) {
			await new Promise(requestAnimationFrame);
			t = Math.min(1, (performance.now() - start) / 400);
			time('frame', () => paint(next, shown, t));
		}
		shown = next;
	};
	let last = '';
	scroll.addEventListener('scroll', () =>
		time('scroll', () => {
			fill();
			const day = items[itemAt(boxes, sizes, scroll.scrollTop)].day;
			const period = periodAt('year', day);
			hereSpan(period, day, day);
			if (period.from !== last) {
				last = period.from;
				paint(layoutBlocks(items, period), [], 1);
			}
		})
	);
	Object.assign(window, { items, boxes, sizes, months, scroll, show, times });
	return { months: months.length, nodes: document.querySelectorAll('*').length };
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await page.setContent(
	`<style>body{margin:0;font:16px system-ui}canvas{width:350px;height:228px}.scroll{height:500px;overflow:auto;position:relative}section{contain:strict}h2{margin:0;height:48px}ul{margin:0;padding:0;list-style:none}a{display:grid;grid-template-columns:2.4rem 40px 1fr auto;gap:.7rem;height:60px;align-items:center}small{display:block}.rail{position:fixed;right:0;top:300px;height:330px;width:58px}.rail *{position:absolute;height:3px}</style><body></body>`
);
await page.addScriptTag({ content: code });
await page.evaluate(() => {
	window.long = [];
	new PerformanceObserver((list) =>
		window.long.push(...list.getEntries().map((e) => e.duration))
	).observe({ type: 'longtask' });
});
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
const total = Number(process.argv[2] ?? 5000);
const report = async (name, work) => {
	await page.evaluate(() => {
		window.long.length = 0;
		for (const key of Object.keys(window.times ?? {})) delete window.times[key];
	});
	const extra = await work();
	await page.waitForTimeout(300);
	const { long, times } = await page.evaluate(() => ({ long: window.long, times: window.times }));
	const worst = Object.entries(times)
		.map(([key, all]) => `${key} ${Math.max(...all).toFixed(1)}`)
		.join(', ');
	console.log(
		`${name}: longest task ${long.length ? Math.max(...long).toFixed(0) : 'under 50'} ms; ${worst}`,
		extra ?? ''
	);
};
console.log(`${total} activities, 390 x 844 at 3x, CPU 6x slower. Worst times in ms.`);
await report('open', () => page.evaluate(`(${setup})(${total})`));
await report('week', () => page.evaluate(() => window.show('week', '2026-12-24')));
await report('month', () => page.evaluate(() => window.show('month', '2026-12-24')));
await report('year', () => page.evaluate(() => window.show('year', '2026-12-24')));
await report('scroll', () =>
	page.evaluate(async () => {
		for (let i = 0; i < 60; i++) {
			window.scroll.scrollTop += 90;
			await new Promise(requestAnimationFrame);
		}
	})
);
await report('rail drag', () =>
	page.evaluate(async () => {
		const { months, boxes, sizes, items } = window;
		for (let i = 0; i < 60; i++) {
			const month = months[Math.floor((i / 60) * months.length)];
			window.scroll.scrollTop = window.offsetOf(boxes, sizes, items, `${month.slice(0, 7)}-28`);
			await new Promise(requestAnimationFrame);
		}
	})
);
await browser.close();
