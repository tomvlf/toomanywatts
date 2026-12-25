// SPDX-License-Identifier: Apache-2.0
// Photographs prototype 11 in every state the page must match, on three screens.
// Usage: node proposals/activities-blocks-and-rail/shots.mjs <out folder>
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out)
	throw new Error('Usage: node proposals/activities-blocks-and-rail/shots.mjs <out folder>');
mkdirSync(out, { recursive: true });
const proto = new URL('../../docs/prototypes/activities/11-blocks-and-rail.html', import.meta.url)
	.href;
const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1360, 850],
	['wide', 1720, 950]
];
let count = 0;
const browser = await chromium.launch();
await Promise.all(
	SCREENS.map(async ([screen, width, height]) => {
		const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
		page.setDefaultTimeout(4000);
		const shot = async (name) => {
			await page.waitForTimeout(150);
			await page.screenshot({ path: join(out, `${screen}-${name}.png`) });
			count++;
		};
		await page.goto(proto);
		await shot('week');
		await page.mouse.move(width * 0.6, height * 0.7);
		await page.mouse.wheel(0, 700);
		await shot('week-scrolled');
		await page.click('[data-unit="month"]');
		await shot('month-scrolled');
		await page.click('[data-today]');
		await shot('month');
		await page.click('[data-unit="year"]');
		await shot('year');
		await page.click('[data-col="5"]');
		await shot('june-from-year');
		const rail = await page.locator('.rail').boundingBox();
		await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * 0.4);
		await page.mouse.down();
		await page.mouse.move(rail.x + rail.width / 2, rail.y + rail.height * 0.6);
		await shot('rail-drag');
		await page.mouse.up();
		await page.goto(proto);
		await page.click('[data-sport="ride"]');
		await shot('rides-hidden');
		await page.click('[data-search]');
		await page.fill('dialog input[type="search"]', 'june gravel');
		await shot('search');
		await page.goto(`${proto}?state=quiet`);
		await shot('empty-week');
		await page.goto(`${proto}?state=new`);
		await shot('no-activities');
	})
);
await browser.close();
console.log(`${count} pictures in ${out}`);
