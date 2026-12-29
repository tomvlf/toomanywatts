// SPDX-License-Identifier: Apache-2.0
//
// Audit probe for proposals/no-scroll-screens: which screens scroll at phone sizes?
//
// To run, copy this file into e2e/ (the Playwright config only looks there) and run
//
//   E2E_PORT=5191 npm run test:e2e -- zz-audit.spec.ts
//
// It seeds the coach season of e2e/fixtures/coach-season.ts, hides the dev server's
// service-worker banner (a dev-only artifact no installed app shows), and logs one
// AUDIT line per route and viewport: how far the document and main scroll. Screenshots
// go to probe-shots/. Delete the copy when done; this file is the record.
import { test } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';

test.use({ timezoneId: 'UTC' });

const ROUTES = [
	'/coach',
	'/calendar',
	'/activities',
	'/athlete',
	'/time-machine',
	'/chat',
	'/library',
	'/player',
	'/settings',
	'/climbs',
	'/heatmap',
	'/progress',
	'/workouts',
	'/routes'
];

for (const vp of [
	{ width: 360, height: 640 },
	{ width: 390, height: 844 }
]) {
	for (const rem of [16, 20]) {
		test(`audit ${vp.width}x${vp.height} rem${rem}`, async ({ page }) => {
			await page.setViewportSize(vp);
			await installCoachClock(page, '2027-02-04');
			await seedCoachSeason(page);
			await page.evaluate((px) => {
				document.documentElement.style.fontSize = `${px}px`;
			}, rem);
			for (const route of ROUTES) {
				await page.goto(route);
				await page.waitForLoadState('load');
				// The dev server cannot register its service worker (self-signed certificate);
				// the banner that reports it takes room no installed app gives it.
				await page.addStyleTag({ content: 'main > p { display: none !important; }' });
				await page.waitForTimeout(1500);
				await page.evaluate((px) => {
					document.documentElement.style.fontSize = `${px}px`;
				}, rem);
				await page.waitForTimeout(300);
				const m = await page.evaluate(() => {
					const main = document.querySelector('main') as HTMLElement;
					const doc = document.scrollingElement as HTMLElement;
					return {
						docScroll: doc.scrollHeight - window.innerHeight,
						mainScroll: main ? main.scrollHeight - main.clientHeight : null,
						mainH: main?.clientHeight,
						bleed: main?.classList.contains('bleed')
					};
				});
				console.log(`AUDIT ${vp.width}x${vp.height} rem${rem} ${route} ` + JSON.stringify(m));
				await page.screenshot({
					path: `probe-shots/audit-${vp.width}x${vp.height}-rem${rem}-${route.slice(1) || 'home'}.png`
				});
			}
		});
	}
}
