// SPDX-License-Identifier: Apache-2.0
// Screenshots of mockup-workout.html in two schemes (token-driven proof).
// Usage: node probe-mockup.mjs
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('./screenshots/', import.meta.url));
const page_url = (scheme, controls = false) =>
	new URL(
		`mockup-workout.html?scheme=${scheme}${controls ? '&controls=open' : ''}`,
		import.meta.url
	).href;

const browser = await chromium.launch();

for (const scheme of ['slate', 'sage']) {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 2
	});
	const page = await context.newPage();
	await page.goto(page_url(scheme));
	await page.waitForTimeout(300);
	await page.screenshot({ path: `${out}mockup-workout-${scheme}.png`, fullPage: true });
	await page.goto(page_url(scheme, true));
	await page.waitForTimeout(300);
	await page.screenshot({
		path: `${out}mockup-workout-${scheme}-controls.png`,
		fullPage: true
	});
	await context.close();
	console.log('captured', scheme);
}

const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
await page.goto(page_url('slate'));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}mockup-workout-slate-desktop.png`, fullPage: true });
await context.close();

await browser.close();
console.log('done');
