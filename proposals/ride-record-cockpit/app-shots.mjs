// SPDX-License-Identifier: Apache-2.0
// Owner-checkpoint pictures for the ride-record-cockpit proposal (phase 5): an unplanned free
// ride, a free run and an outside ride on the record, at phone size. The prototype never drew
// these, so the owner judges them here before the start shelf is built (phase 6).
//
// SUPERSEDED: this script still drives the phase-5 start form ("More options", "Start ride",
// "Start with GPS"), which the record's start shelf and options sheet replaced. The checkpoint
// pictures it took live in checkpoint/; start-shots.mjs and the e2e/ride.ts helpers drive the
// current UI. Kept for history; the owner decides whether this folder stays (plan section 14).
//
// Shoots the production preview, not the dev server: dev cannot register its service worker
// (dev-sw.js 404s) and the shell's "Offline support unavailable" banner would sit in every
// picture. Usage:
//   npm run build
//   npx vite preview --port 5197 &
//   node proposals/ride-record-cockpit/app-shots.mjs http://localhost:5197 proposals/ride-record-cockpit/checkpoint
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const [base, out] = process.argv.slice(2);
if (!base || !out) {
	console.error('Usage: node proposals/ride-record-cockpit/app-shots.mjs <baseURL> <outFolder>');
	process.exit(2);
}
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();

/** A fresh phone-sized page on the start screen. */
async function fresh(extra = {}) {
	const context = await browser.newContext({
		viewport: { width: 390, height: 844 },
		deviceScaleFactor: 2,
		ignoreHTTPSErrors: true,
		...extra
	});
	const page = await context.newPage();
	await page.goto(`${base}/player`);
	await page.getByRole('heading', { name: 'Ride cockpit' }).waitFor();
	return { context, page };
}

// 1. An unplanned free ride with virtual gears, a minute and a half in: one full minute cut
// into the disc plus the minute being ridden, the gear buttons and a real distance.
{
	const { context, page } = await fresh();
	await page.getByText('More options').click();
	await page.getByLabel('FTP (W)').fill('250');
	await page.getByLabel('Virtual shifting').check();
	await page.getByLabel('Body weight (kg)').fill('75');
	await page.getByRole('radio', { name: 'Simulator' }).click();
	await page.getByRole('button', { name: 'Start ride' }).click();
	await page.getByRole('heading', { name: 'Free ride' }).waitFor();
	await page.waitForTimeout(70000);
	await page.screenshot({ path: `${out}/free-ride.png` });
	console.log('free-ride note:', await page.locator('.note').textContent());
	await context.close();
}

// 2. A free run, a minute and a half in: the pace in the label, spm, the ridden minutes.
{
	const { context, page } = await fresh();
	await page.getByRole('radio', { name: 'Run' }).click();
	await page.getByText('More options').click();
	await page.getByLabel('Threshold pace (m:ss/km)').fill('5:00');
	await page.getByRole('radio', { name: 'Simulator' }).click();
	await page.getByRole('button', { name: 'Start ride' }).click();
	await page.getByRole('heading', { name: 'Free run' }).waitFor();
	await page.waitForTimeout(70000);
	await page.screenshot({ path: `${out}/free-run.png` });
	console.log('free-run note:', await page.locator('.note').textContent());
	await context.close();
}

// 3. An outside ride along a line, so the track in the label has a direction. Headless
// Chromium reports a transient POSITION_UNAVAILABLE (empty message) on every simulated move
// before delivering the fix; the session latches the first error into its note, as today's
// cockpit does on main too. The note in the picture is that pre-existing latching, not a
// defect of the record screen.
{
	const { context, page } = await fresh({
		permissions: ['geolocation'],
		geolocation: { latitude: 51.1, longitude: 3.7 }
	});
	await page.getByRole('radio', { name: 'Outdoor GPS' }).click();
	await page.getByRole('button', { name: 'Start with GPS' }).click();
	for (let i = 1; i <= 30; i++) {
		await context.setGeolocation({
			latitude: 51.1 + i * 0.0001,
			longitude: 3.7 + i * 0.00005
		});
		await page.waitForTimeout(1000);
	}
	await page.getByRole('heading', { name: 'Outside' }).waitFor();
	await page.screenshot({ path: `${out}/outside.png` });
	console.log('outside note:', await page.locator('.note').textContent());
	await context.close();
}

await browser.close();
console.log('pictures written to', out);
