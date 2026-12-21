// SPDX-License-Identifier: Apache-2.0
// Screenshots of the implemented workout cockpit (WorkoutCockpit) on the preview build,
// in the default sage scheme and in slate, plus the More controls disclosure and a
// free-ride cockpit (top row must still be there without a workout).
// Usage: node probe-cockpit.mjs   (preview server on http://localhost:4173)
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

async function startWorkout() {
	await page.goto('/workouts/cadence');
	await page.getByRole('button', { name: 'Open ride' }).click();
	await page.getByRole('heading', { name: 'Ride cockpit' }).waitFor();
	await page.getByText('More options').click();
	await page.getByLabel('FTP (W)').fill('200');
	await page.getByRole('radio', { name: 'Simulator' }).click();
	await page.getByRole('button', { name: /Start/ }).click();
	await page.getByRole('region', { name: 'Workout' }).waitFor();
	await page.waitForTimeout(2500);
	await page.evaluate(() => window.scrollTo(0, 0));
	await page.waitForTimeout(150);
}

// Sage (the app default): cockpit as it opens, then with More controls open.
await startWorkout();
await page.screenshot({ path: `${out}impl-workout-sage.png` });
await page.screenshot({ path: `${out}impl-workout-sage-full.png`, fullPage: true });
await page.getByText('More controls').click();
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}impl-workout-sage-controls.png`, fullPage: true });

// Slate (dark): same cockpit under the dark scheme.
await page.evaluate(() => (document.documentElement.dataset.colorScheme = 'slate'));
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}impl-workout-slate-full.png`, fullPage: true });

// Free ride: the top row (state, tags, App, Devices) must still be there.
await page.goto('/player');
await page.getByRole('radio', { name: 'Simulator' }).click();
await page.getByRole('button', { name: /Start/ }).click();
await page.getByRole('region', { name: 'Live ride' }).waitFor();
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: `${out}impl-free-ride-sage.png`, fullPage: true });

await browser.close();
console.log('done');
