// SPDX-License-Identifier: Apache-2.0
// Photographs prototype 2 in every state the page must match, on three screens.
// Usage: node proposals/climbs-map-and-list/shots.mjs <out folder>
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: node proposals/climbs-map-and-list/shots.mjs <out folder>');
mkdirSync(out, { recursive: true });
const proto = new URL('../../docs/prototypes/climbs/2-map-and-list.html', import.meta.url).href;
const SCREENS = [
	['phone', 390, 844],
	['small', 360, 640],
	['desktop', 1360, 850]
];
let count = 0;
const browser = await chromium.launch();
await Promise.all(
	SCREENS.map(async ([screen, width, height]) => {
		const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
		const shot = async (name) => {
			await page.waitForTimeout(120);
			await page.screenshot({ path: join(out, `${screen}-${name}.png`) });
			count++;
		};
		await page.goto(proto);
		await shot('home');
		await page.click('[data-place="alps"]');
		await shot('alps');
		await page.click('[data-place=""]');
		await shot('everywhere');
		if (screen !== 'desktop') {
			await page.click('.panel header .round');
			await shot('list-tall');
			await page.click('.panel header .round');
		}
		await page.click('[data-place="limburg"]');
		await page.locator('.panel [data-climb]').first().click();
		await shot('climb');
		await page.click('dialog [data-close]');
		await page.locator('.panel [data-climb]', { hasText: 'Climb 14' }).click();
		await shot('climb-unnamed');
		await page.click('dialog [data-close]');
		await page.click('[data-search]');
		await shot('all');
		await page.fill('dialog input[type="search"]', 'ventoux');
		await shot('search');
		await page.goto(`${proto}?state=few`);
		await shot('few-rides');
		await page.goto(`${proto}?state=new`);
		await shot('no-rides');
	})
);
await browser.close();
console.log(`${count} pictures in ${out}`);
