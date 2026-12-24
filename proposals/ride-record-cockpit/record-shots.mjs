// SPDX-License-Identifier: Apache-2.0
// App-side pictures of the record for the section-12 comparison with the prototype references
// (/tmp/record-shots, shots.mjs): the riding screen, the pause panel and the finish screen at
// phone size, with the texts behind each picture logged. The app's workout is the library's
// sweet-spot session, not the prototype's PYRAMID, so the numbers differ; this is a look at the
// layout, not the 1 px measurement. Usage:
//   npm run build
//   npx vite preview --port 5197 &
//   node proposals/ride-record-cockpit/record-shots.mjs http://localhost:5197 proposals/ride-record-cockpit/record
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const [base, out] = process.argv.slice(2);
if (!base || !out) {
	console.error('Usage: node record-shots.mjs <baseURL> <outFolder>');
	process.exit(2);
}
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
	viewport: { width: 390, height: 844 },
	deviceScaleFactor: 2,
	ignoreHTTPSErrors: true
});
const page = await context.newPage();

await page.goto(`${base}/workout/library:sweet_spot_3x12min-3min_90pct_60min`);
await page.getByRole('button', { name: 'Open ride' }).click();
await page.getByRole('button', { name: /Sensors and options/ }).click();
await page.getByRole('checkbox', { name: 'Simulator' }).check();
await page.getByLabel('FTP (W)').fill('250');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: /^Start (?!Free|Outside)/ }).first().click();
const ride = page.getByRole('region', { name: 'Live ride' });
await ride.waitFor();
await page.waitForTimeout(4000);

const texts = async () => ({
	title: await ride.locator('h2').first().textContent(),
	sub: await ride.locator('h2 + p').first().textContent(),
	big: await ride.locator('p.big').first().textContent(),
	note: await ride.locator('p.note').first().textContent().catch(() => null)
});

await page.locator('.record').screenshot({ path: `${out}/on-phone.png` });
console.log('on:', JSON.stringify(await texts()));

await page.getByRole('button', { name: 'Pause', exact: true }).click();
await page.getByRole('region', { name: 'Ride paused' }).waitFor();
await page.screenshot({ path: `${out}/paused-phone.png` });
console.log('paused:', JSON.stringify(await texts()));

await page.getByRole('button', { name: 'Finish', exact: true }).click();
await page.getByRole('button', { name: 'Save ride' }).waitFor();
await page.screenshot({ path: `${out}/finish-phone.png` });
console.log('finish saved');

await browser.close();
