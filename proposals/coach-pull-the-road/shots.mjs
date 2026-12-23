// SPDX-License-Identifier: Apache-2.0
// Photographs every state of the prototype without its stand-in navigation, as the reference for
// the app, and writes its sample season as data. Name the app's own pictures the same way.
// Usage: node proposals/coach-pull-the-road/shots.mjs <folder>
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) {
	console.error('Usage: node proposals/coach-pull-the-road/shots.mjs <folder>');
	process.exit(2);
}
mkdirSync(out, { recursive: true });
const page11 = new URL('../../docs/prototypes/coach-page/11-pull-the-road.html', import.meta.url)
	.href;
/** What the page itself gets: 390 x 780, 360 x 576 and 1152 x 850. */
const VIEWS = {
	phone: { width: 390, height: 844, clip: { x: 0, y: 0, width: 390, height: 780 } },
	small: { width: 360, height: 640, clip: { x: 0, y: 0, width: 360, height: 576 } },
	desktop: { width: 1360, height: 850, clip: { x: 208, y: 0, width: 1152, height: 850 } }
};
const press = (key, times) => async (page) => {
	await page.locator('#pull').focus();
	for (let i = 0; i < times; i++) await page.keyboard.press(key);
};
const tap = (page, selector) => page.locator(selector).filter({ visible: true }).first().click();
const popup = async (page, wide) => !wide && (await tap(page, '#up'));
const feel = async (page, wide) => {
	await popup(page, wide);
	await tap(page, '[data-do="feel"]');
	for (const [key, answer] of Object.entries({ sleep: 2, fatigue: 3, stress: 2, soreness: 6 }))
		await tap(page, `label:has([name="${key}"][value="${answer}"])`);
};
/** name: [address, steps, only on] */
const STATES = {
	ride: [''],
	done: ['?state=done'],
	rest: ['?state=rest'],
	held: ['?state=held'],
	dark: ['?theme=dark'],
	century: ['?goal=century'],
	'holiday-rides': ['?goal=holiday-rides'],
	'mountain-stage-5': ['?goal=mountain-stage-5'],
	week6: ['', press('ArrowDown', 1)],
	week9: ['', press('ArrowUp', 2)],
	week1: ['', press('ArrowDown', 6)],
	goal: ['', press('ArrowUp', 11)],
	'popup-now': ['', popup, 'phones'],
	'popup-held': ['?state=held', popup, 'phones'],
	'popup-end': [
		'',
		async (page) => {
			await popup(page);
			await page.locator('dialog').evaluate((box) => box.scrollTo(0, box.scrollHeight));
		},
		'phones'
	],
	'popup-goal': [
		'',
		async (page) => {
			await press('ArrowUp', 11)(page);
			await popup(page);
		},
		'phones'
	],
	feel: ['', feel],
	note: [
		'',
		async (page, wide) => {
			await feel(page, wide);
			await tap(page, '.sheet form .go');
			if (!wide) await page.keyboard.press('Escape');
		}
	],
	why: [
		'',
		async (page, wide) => {
			await popup(page, wide);
			await tap(page, '[data-do="why"]');
		}
	],
	plan: ['', (page) => tap(page, '#plan')]
};

const browser = await chromium.launch();
const jobs = Object.entries(VIEWS).flatMap(([view, box]) =>
	Object.entries(STATES)
		.filter(([, state]) => state[2] !== 'phones' || view !== 'desktop')
		.map(([name, state]) => ({ view, box, name, state }))
);
const count = jobs.length;
let season = null;
await Promise.all(
	Array.from({ length: 6 }, async () => {
		for (let job; (job = jobs.shift());) {
			const { view, box, name, state } = job;
			const context = await browser.newContext({
				viewport: { width: box.width, height: box.height },
				reducedMotion: 'reduce',
				colorScheme: 'light'
			});
			const page = await context.newPage();
			page.setDefaultTimeout(5000);
			await page.goto(page11 + state[0]);
			await state[1]?.(page, view === 'desktop');
			await page.mouse.move(0, 0);
			await page.waitForTimeout(200);
			await page.screenshot({ path: join(out, `${view}-${name}.png`), clip: box.clip });
			if (name === 'ride' && view === 'phone')
				season = await page.evaluate(() => ({ today: Coach.today, weeks: Coach.weeks }));
			await context.close();
		}
	})
);
await browser.close();
writeFileSync(join(out, 'season.json'), `${JSON.stringify(season, null, '\t')}\n`);
console.log(`${count} pictures and season.json in ${out}`);
