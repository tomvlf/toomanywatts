// SPDX-License-Identifier: Apache-2.0
// Before/after screenshots of the /player start form and ride cockpit.
// Usage: node probe.mjs before|after   (dev server on https://localhost:5174)
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const phase = process.argv[2] ?? 'before';
const base = 'https://localhost:5174';
const out = fileURLToPath(new URL('./screenshots/', import.meta.url));
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
	baseURL: base,
	ignoreHTTPSErrors: true,
	viewport: { width: 390, height: 844 },
	deviceScaleFactor: 2
});
const page = await context.newPage();
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));

const shot = (name, fullPage = false) =>
	page.screenshot({ path: `${out}${phase}-${name}.png`, fullPage });

// Viewport shots start at the top: the Start tap leaves the form's scroll position behind.
const shotTop = async (name) => {
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.waitForTimeout(150);
	await shot(name);
};

// 1. Start form, phone.
await page.goto('/player');
await page.getByRole('heading', { name: 'Ride cockpit' }).waitFor();
await page.waitForTimeout(600);
console.log('scheme:', await page.evaluate(() => document.documentElement.dataset.colorScheme));
await shot('start-mobile', true);

// 2. Start form with the options disclosure open.
await page.getByText('More options').click();
if (phase === 'before') await page.getByText('Thresholds', { exact: true }).click();
await page.waitForTimeout(300);
await shot('start-options-mobile', true);

// 3. Start form, desktop.
await page.setViewportSize({ width: 1280, height: 900 });
await page.waitForTimeout(300);
await shot('start-desktop', true);
await page.setViewportSize({ width: 390, height: 844 });

// 4. Free-ride cockpit on the simulator.
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Live ride' }).waitFor();
await page.waitForTimeout(2500);
await shotTop('cockpit-free-mobile');

// 5. Workout cockpit on the simulator (the seeded cadence workout).
await page.goto('/workouts/cadence');
await page.getByRole('button', { name: 'Open ride' }).click();
await page.getByText('More options').click();
if (phase === 'before') await page.getByText('Thresholds', { exact: true }).click();
await page.getByLabel('FTP (W)').fill('200');
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Workout' }).waitFor();
await page.waitForTimeout(2500);
await shotTop('cockpit-workout-mobile');

// 6. The same cockpit in a dark scheme (slate), set straight on the root attribute.
await page.evaluate(() => (document.documentElement.dataset.colorScheme = 'slate'));
await page.waitForTimeout(300);
await shotTop('cockpit-workout-slate');

await browser.close();
console.log('done', phase);
