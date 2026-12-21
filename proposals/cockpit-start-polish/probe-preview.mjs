// SPDX-License-Identifier: Apache-2.0
// Proof of the workout cockpit flow on the production preview build.
// Usage: node probe-preview.mjs   (preview server on http://localhost:4173)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const base = 'http://localhost:4173';
const out = fileURLToPath(new URL('./screenshots/', import.meta.url));

const browser = await chromium.launch();
const context = await browser.newContext({
	baseURL: base,
	viewport: { width: 390, height: 844 },
	deviceScaleFactor: 2
});
const page = await context.newPage();
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));

// Arrive via the workout's Open ride button: the workout travels in navigation state.
await page.goto('/workouts/cadence');
await page.getByRole('button', { name: 'Open ride' }).click();
await page.getByRole('heading', { name: 'Ride cockpit' }).waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}preview-start-with-workout.png`, fullPage: true });

// Set FTP and simulate, then start.
await page.getByText('More options').click();
await page.getByLabel('FTP (W)').fill('200');
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Workout' }).waitFor();
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(150);
await page.screenshot({ path: `${out}preview-workout-top.png` });
await page.screenshot({ path: `${out}preview-workout-full.png`, fullPage: true });

// Desktop too.
await page.setViewportSize({ width: 1280, height: 900 });
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}preview-workout-desktop.png`, fullPage: true });

await browser.close();
console.log('done');
