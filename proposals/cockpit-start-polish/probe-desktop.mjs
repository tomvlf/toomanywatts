// SPDX-License-Identifier: Apache-2.0
// Desktop-width captures of the ride cockpit (workout + free ride).
// Usage: node probe-desktop.mjs [phase]   (dev server on https://localhost:5174)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const phase = process.argv[2] ?? 'check';
const base = 'https://localhost:5174';
const out = fileURLToPath(new URL('./screenshots/', import.meta.url));

const browser = await chromium.launch();
const context = await browser.newContext({
	baseURL: base,
	ignoreHTTPSErrors: true,
	viewport: { width: 1280, height: 900 },
	deviceScaleFactor: 1
});
const page = await context.newPage();
page.on('pageerror', (error) => console.log('PAGEERROR', error.message));
page.on('console', (msg) => {
	if (msg.type() === 'error') console.log('CONSOLE', msg.text());
});

// Workout cockpit, desktop.
await page.goto('/workouts/cadence');
await page.getByRole('button', { name: 'Open ride' }).click();
await page.getByText('More options').click();
await page.getByLabel('FTP (W)').fill('200');
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Workout' }).waitFor();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}${phase}-workout-desktop.png`, fullPage: true });

// Workout cockpit, phone.
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}${phase}-workout-mobile.png`, fullPage: true });

// Free-ride cockpit, desktop.
await page.setViewportSize({ width: 1280, height: 900 });
await page.goto('/player');
await page.getByRole('heading', { name: 'Ride cockpit' }).waitFor();
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Live ride' }).waitFor();
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}${phase}-free-desktop.png`, fullPage: true });

await browser.close();
console.log('done');
