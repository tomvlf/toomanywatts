// SPDX-License-Identifier: Apache-2.0
// Reads frames of the road out of the prototype's own page and checks road.ts against them.
// Usage: node proposals/coach-pull-the-road/golden.mjs [--write]   (--write renews road.golden.json)
import { chromium } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { measureRoad, roadFrame } from './road.ts';

const page11 = new URL('../../docs/prototypes/coach-page/11-pull-the-road.html', import.meta.url);
const file = new URL('road.golden.json', import.meta.url);
const VIEWS = [
	[390, 844],
	[360, 640],
	[430, 932],
	[1360, 850]
];
const PLACES = [7, 1, 3.3, 6.4, 7.6, 8.25, 11, 14.9, 16.7, 17.4, 18];

const short = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
const round = (value) => Math.round(value * 1e4) / 1e4;

/** Runs in the prototype: put the bike somewhere, draw, and read back what is on the page. */
const read = (places) => {
	const px = (el) => el.style.transform.match(/-?[\d.]+/g).map(Number);
	return places.map((want) => {
		pull.scrollTo({ top: (GOAL - want) * size.step, behavior: 'instant' });
		draw();
		const land = [...document.querySelector('#land').children];
		const paths = land.filter((el) => el.tagName === 'path');
		// Only the ridden road has an outline, and it is missing once it is off the screen.
		const ridden = paths.find((el) => el.hasAttribute('stroke'));
		const hills = paths.slice(0, ridden ? -2 : -1);
		const flag = land.find((el) => el.tagName === 'g');
		return {
			at: place(),
			now: NOW,
			hills: hills.map((el) => [el.getAttribute('d'), el.getAttribute('fill')]),
			ridden: ridden?.getAttribute('d') ?? '',
			dots: paths.at(-1).getAttribute('d'),
			flag: flag
				.getAttribute('transform')
				.match(/-?[\d.]+(?:e-?\d+)?/g)
				.map(Number),
			beads: land
				.filter((el) => el.tagName === 'circle')
				.map((el) => ['cx', 'cy', 'r', 'stroke-width'].map((key) => +el.getAttribute(key))),
			stops: stops.flatMap((el, i) =>
				el.hidden
					? []
					: [
							[
								i,
								...px(el),
								parseFloat(el.style.getPropertyValue('--size')),
								+el.style.getPropertyValue('--s'),
								el.classList.contains('left'),
								el.classList.contains('here'),
								+el.lastChild.style.opacity
							]
						]
			),
			end: document.querySelector('#end').hidden ? null : px(document.querySelector('#end')),
			rider: px(document.querySelector('#rider')),
			far: px(document.querySelector('#far'))
		};
	});
};
const box = () => ({
	w: pull.clientWidth,
	h: pull.clientHeight,
	card: document.querySelector('#card').offsetHeight,
	head: document.querySelector('#head').offsetHeight,
	wide: wide(),
	minutes: C.weeks.map((item) => item.minutes)
});

/** One frame of road.ts in the same shape as `read` returns it. */
const mine = (size, season, at) => {
	const f = roadFrame(size, season, at);
	const one = (value) => +value.toFixed(1);
	return {
		hills: f.ridges.map((r) => [r.d, r.fill]),
		ridden: f.ridden,
		dots: f.dots,
		flag: [f.flag.x, f.flag.y - f.flag.lift, f.flag.scale, -f.flag.x, -f.flag.y],
		beads: f.beads.map((b) => [b.x, b.y, one(b.r), one(b.ring)]),
		stops: f.stops.map((s) => [
			s.index,
			one(s.x),
			one(s.y),
			s.size,
			s.scale,
			s.left,
			s.here,
			s.opacity
		]),
		end: f.end && [one(f.end.x), one(f.end.y)],
		rider: [one(f.rider.x), f.rider.y, one(f.rider.turn)],
		far: [one(f.far.x), one(f.far.y)]
	};
};
/** Long paths as a fingerprint, numbers to four decimals. */
const pack = (frame) => ({
	hills: `${frame.hills.length} ${short(JSON.stringify(frame.hills))}`,
	ridden: short(frame.ridden),
	dots: short(frame.dots),
	...Object.fromEntries(
		['flag', 'beads', 'stops', 'end', 'rider', 'far'].map((key) => [
			key,
			JSON.parse(JSON.stringify(frame[key]), (_, v) => (typeof v === 'number' ? round(v) : v))
		])
	)
});

const browser = await chromium.launch();
const cases = await Promise.all(
	['ride', 'rest'].flatMap((state) =>
		VIEWS.map(async ([width, height]) => {
			const context = await browser.newContext({ viewport: { width, height } });
			const page = await context.newPage();
			await page.goto(`${page11.href}?state=${state}`);
			// The opening ride has to be over: it moves the bike by itself.
			await page.waitForFunction('performance.now() > 1900 && run === 0');
			const { w, h, card, head, wide, minutes } = await page.evaluate(box);
			const frames = await page.evaluate(read, PLACES);
			await context.close();
			const size = measureRoad(w, h, card, head, wide);
			const season = { minutes, current: 6, now: frames[0].now, started: true };
			let off = 0;
			const packed = frames.map(({ at, now: _, ...frame }) => {
				const [want, have] = [pack(frame), pack(mine(size, season, at))];
				for (const key of Object.keys(want))
					if (JSON.stringify(want[key]) !== JSON.stringify(have[key])) {
						off++;
						console.log(`${state} ${width}x${height} at ${at} ${key}`);
						console.log('  prototype', JSON.stringify(want[key]).slice(0, 300));
						console.log('  road.ts  ', JSON.stringify(have[key]).slice(0, 300));
					}
				return { at, ...want };
			});
			return { off, state, box: { w, h, card, head, wide }, season, frames: packed };
		})
	)
);
await browser.close();
const off = cases.reduce((sum, item) => sum + item.off, 0);
const text = `${JSON.stringify(
	cases.map(({ off: _, ...item }) => item),
	null,
	'\t'
)}\n`;
if (process.argv.includes('--write')) writeFileSync(file, text);
else if (existsSync(file)) {
	const saved = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));
	console.log(`same as road.golden.json: ${saved === JSON.stringify(JSON.parse(text))}`);
}
console.log(`${cases.length * PLACES.length} frames, ${off} differences`);
process.exitCode = off ? 1 : 0;
