// SPDX-License-Identifier: Apache-2.0
// Pictures of a preview, for looking at it.
// Usage: node shots.mjs <page folder> <folder for the pictures> [goal:place[:man|woman[:sport]] ...]
import { chromium } from '@playwright/test';
const [folder, out, ...list] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('ERROR', e.stack));
await page.goto(new URL(`../${folder}/index.html`, import.meta.url).href);
await page.waitForSelector('#goals button[aria-pressed=true]');
for (const item of list) {
	const [goal, at, who = 'man', sport] = item.split(':');
	await page.click(`[data-who=${who}]`);
	await page.click(`[data-id=${goal}]`);
	if (sport) await page.click(`[data-sport=${sport}]`);
	await page.evaluate((at) => {
		const pull = document.querySelector('.pull');
		const long = pull.scrollHeight - pull.clientHeight;
		// `at` is the share of the way that is done: 0 is the first week, 1 the finish.
		if (at !== 'now') pull.scrollTo({ top: long * (1 - at), behavior: 'instant' });
		return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
	}, at);
	await page.screenshot({ path: `${out}/${item.replaceAll(':', '-')}.png` });
}
await browser.close();
