// SPDX-License-Identifier: Apache-2.0
// Re-shoots the welcome page's app screenshots from the production build (plan step 10). Run:
//   npm run build && npm run preview -- --port 4199 --strictPort
//   TMW_ORIGIN=http://localhost:4199 SHOOT_OUT=static/welcome-assets \
//     node scripts/one-at-a-time.mjs npx playwright test -c playwright.pwa.config.ts e2e-pwa/shoot-welcome.spec.ts
import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { seedCoachSeason } from '../e2e/fixtures/coach-season';
import { recordings, seedAthlete, thresholds, TODAY } from '../e2e/fixtures/athlete-year';

const OUT = process.env.SHOOT_OUT ?? 'static/welcome-assets';

/** Viewport screenshot straight to a WebP file, encoded by the browser (Page.captureScreenshot). */
async function shoot(page: Page, name: string) {
	await page.waitForTimeout(1800); // fonts, drawings, canvas
	const cdp = await page.context().newCDPSession(page);
	const { data } = await cdp.send('Page.captureScreenshot', { format: 'webp', quality: 85 });
	writeFileSync(`${OUT}/${name}.webp`, Buffer.from(data, 'base64'));
	console.log('shot', name);
}

/** Boots the app, then seeds a year of history and the coach season, with the clock at `day`. */
async function seeded(page: Page, day: string) {
	await page.clock.setFixedTime(new Date(`${day}T12:00:00Z`));
	await page.goto('/coach');
	await expect(
		page
			.getByRole('heading', { name: 'New plan' })
			.or(page.locator('.pull'))
			.first()
	).toBeVisible({ timeout: 120_000 });
	await seedAthlete(page, { recordings: recordings(), thresholds: thresholds() });
	await seedCoachSeason(page);
}

test('re-shoot the welcome screenshots', async ({ page }) => {
	test.setTimeout(300_000);
	// Home and Coach: the coach fixture's season, week 7, with a year of history behind it.
	await page.setViewportSize({ width: 640, height: 1313 });
	await seeded(page, '2027-02-04');
	await page.goto('/');
	await expect(page.locator('main')).toBeVisible();
	await shoot(page, 'home-phone');
	await page.goto('/coach');
	await expect(page.locator('.rider svg')).toBeVisible({ timeout: 60_000 });
	await shoot(page, 'coach-phone');
	await page.setViewportSize({ width: 1400, height: 1077 });
	await page.waitForTimeout(800);
	await shoot(page, 'coach-desk');
	// Athlete: the same season and history.
	await page.setViewportSize({ width: 640, height: 1313 });
	await page.goto('/athlete');
	await expect(page.locator('main')).toBeVisible();
	await shoot(page, 'athlete-phone');
	// Time machine: the year fixture at its own today, the four tabs at 600x769.
	await page.setViewportSize({ width: 600, height: 769 });
	await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
	for (const [hash, name] of [
		['', 'time-desk'],
		['#road', 'time-climbs-desk'],
		['#power', 'time-power-desk'],
		['#bottles', 'time-bottles-desk']
	] as const) {
		await page.goto(`/time-machine${hash}`);
		await expect(page.locator('h1')).toBeVisible({ timeout: 60_000 });
		await page.waitForTimeout(600);
		await shoot(page, name);
	}
});
