// SPDX-License-Identifier: Apache-2.0
// Owner-checkpoint pictures for the ride-record-cockpit proposal (phase 6): the start shelf and
// the sensors and options sheet, at the four rooms of the plan's section 12, against the
// prototype's `start` and `sensors` pictures (shots.mjs). Shoots the production preview, not the
// dev server: dev cannot register its service worker (dev-sw.js 404s) and the shell's "Offline
// support unavailable" banner would sit in every picture. Usage:
//   npm run build
//   npx vite preview --port 5197 &
//   node proposals/ride-record-cockpit/start-shots.mjs http://localhost:5197 proposals/ride-record-cockpit/start
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const [base, out] = process.argv.slice(2);
if (!base || !out) {
	console.error('Usage: node proposals/ride-record-cockpit/start-shots.mjs <baseURL> <outFolder>');
	process.exit(2);
}
mkdirSync(out, { recursive: true });

/** The same rooms shots.mjs gives the prototype. */
const VIEWS = {
	phone: [390, 844],
	small: [360, 640],
	landscape: [844, 390],
	desktop: [1392, 850]
};

const browser = await chromium.launch();
for (const [view, [width, height]] of Object.entries(VIEWS)) {
	const context = await browser.newContext({
		viewport: { width, height },
		deviceScaleFactor: 2,
		ignoreHTTPSErrors: true
	});
	const page = await context.newPage();
	await page.goto(`${base}/player`);
	// A fresh profile: no workouts, no courses, no plan — the free ride and outside records.
	await page.getByRole('button', { name: 'Start free ride' }).waitFor();
	await page.screenshot({ path: `${out}/start-${view}.png` });
	await page.getByRole('button', { name: 'No sensors' }).click();
	await page.getByRole('heading', { name: 'Sensors and options' }).waitFor();
	await page.screenshot({ path: `${out}/sensors-${view}.png` });
	await context.close();
}
await browser.close();
console.log('shot start and sensors at', Object.keys(VIEWS).join(', '));
