// SPDX-License-Identifier: Apache-2.0
// Photographs every state of the prototype without the strip above it or its stand-in navigation,
// as the reference for the app, and writes the numbers behind each picture to states.json.
// Usage: node proposals/ride-record-cockpit/shots.mjs <folder> [part of a name]
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [out, only = ''] = process.argv.slice(2);
if (!out) {
	console.error('Usage: node proposals/ride-record-cockpit/shots.mjs <folder> [part of a name]');
	process.exit(2);
}
mkdirSync(out, { recursive: true });
const page7 = new URL('../../docs/prototypes/ride/index.html', import.meta.url).href;
/** What the page itself gets. The app must be photographed with the same room. */
const VIEWS = {
	phone: [390, 844],
	small: [360, 640],
	landscape: [844, 390],
	desktop: [1392, 850]
};
/** name: [screen, legs, what the rider does] */
const STATES = {
	start: ['start'],
	sensors: ['start', 0, ['setup']],
	on: ['workout', 0],
	under: ['workout', -1],
	over: ['workout', 1],
	skipped: ['workout', 0, ['skip']],
	'heart-lost': ['workout', 0, [], true],
	paused: ['workout', 0, ['pause']],
	discard: ['workout', 0, ['pause', 'ask']],
	climb: ['climb', 0],
	outside: ['outside', 0],
	finish: ['done', 0]
};

/** Runs in the prototype: ride forty seconds with these legs, act, then let time stand still. */
const hold = ([legs, steps, lost]) => {
	R.legs = legs;
	R.noHr = lost;
	const riding = /workout|climb|outside/.test(location.hash);
	if (riding) for (let i = 0; i < 160; i++) R.run(0.25);
	for (const step of steps) K.act(step);
	R.warp = 0;
	return riding ? { ...K.values(), feel: R.v.feel, off: R.v.off, at: R.s.x } : null;
};

const browser = await chromium.launch();
const numbers = {};
try {
	const jobs = Object.entries(VIEWS).flatMap(([view, size]) =>
		Object.entries(STATES).map(([state, how]) => ({ view, size, state, how }))
	);
	const todo = jobs.filter(({ view, state }) => `${state}-${view}`.includes(only));
	const context = await browser.newContext({ deviceScaleFactor: 2 });
	// The strip above the prototype and the stand-in navigation are not part of the design.
	await context.addInitScript(() =>
		addEventListener('DOMContentLoaded', () => {
			const style = document.createElement('style');
			style.textContent = ':root { --bar: 0px } #bar, .nav { display: none !important }';
			document.head.append(style);
		})
	);
	const work = async () => {
		const page = await context.newPage();
		for (let job = todo.shift(); job; job = todo.shift()) {
			const { view, size, state, how } = job;
			const [screen, legs = 0, steps = [], lost = false] = how;
			await page.setViewportSize({ width: size[0], height: size[1] });
			await page.goto('about:blank');
			await page.goto(`${page7}#record--${screen}`);
			await page.evaluate(() => document.fonts.ready);
			numbers[state] = await page.evaluate(hold, [legs, steps, lost]);
			await page.waitForTimeout(1500);
			await page.screenshot({ path: join(out, `${state}-${view}.png`) });
		}
	};
	await Promise.all([work(), work(), work()]);
} finally {
	await browser.close();
}
writeFileSync(join(out, 'states.json'), JSON.stringify(numbers, null, '\t') + '\n');
console.log(`Pictures and states.json are in ${out}`);
