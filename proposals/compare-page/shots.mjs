// SPDX-License-Identifier: Apache-2.0
// Photographs the Compare prototype in every state the app must match, on three screens.
// Usage: node proposals/compare-page/shots.mjs <out folder>
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: node proposals/compare-page/shots.mjs <out folder>');
mkdirSync(out, { recursive: true });
const page11 = new URL('../../docs/prototypes/athlete/11-compare.html', import.meta.url).href;
const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1360, 850]
];
const SPORTS = [
	['ride', 5],
	['run', 4]
];
let count = 0;
const browser = await chromium.launch();
await Promise.all(
	SCREENS.map(async ([screen, width, height]) => {
		const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
		page.on('pageerror', (error) => {
			throw error;
		});
		const shot = async (name) => {
			await page.waitForTimeout(80);
			await page.screenshot({ path: join(out, `${screen}-${name}.png`) });
			count++;
		};
		for (const [sport, places] of SPORTS) {
			await page.goto(`${page11}?sport=${sport}`);
			await shot(`${sport}-numbers`);
			await page.click('[data-what="real"]');
			for (let i = 0; i < places; i++) {
				await page.click(`[data-n="${i}"]`);
				await shot(`${sport}-place-${i + 1}`);
			}
			await page.click('[data-what="howLong"]');
			await shot(`${sport}-how-long`);
			await page.click('.quick button:last-child');
			await shot(`${sport}-how-long-month-ago`);
		}
		await page.goto(`${page11}?state=new`);
		await shot('empty');
	})
);
await browser.close();
console.log(`${count} pictures in ${out}`);
