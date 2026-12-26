// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { recordings, seedAthlete, thresholds, TODAY } from '../../e2e/fixtures/athlete-year';
import { installCoachClock, seedCoachSeason } from '../../e2e/fixtures/coach-season';
import { closeOptions, openOptions } from '../../e2e/ride';
import { seedRides } from './roads';

/** The app's own screens with the sample riders of the end-to-end tests: nobody's real data. */
const out = fileURLToPath(new URL('../../test-results/welcome-raw/', import.meta.url));
const SIZES = {
	phone: { width: 390, height: 800, deviceScaleFactor: 2 },
	desk: { width: 1280, height: 800, deviceScaleFactor: 1.5 }
} as const;
type Size = keyof typeof SIZES;

async function open(browser: Browser, size: Size) {
	const { deviceScaleFactor, ...viewport } = SIZES[size];
	const page = await browser.newPage({
		viewport,
		deviceScaleFactor,
		reducedMotion: 'reduce',
		colorScheme: 'light'
	});
	// The test server's certificate does not allow a service worker; the page would say so.
	await page.addInitScript(() =>
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: null })
		})
	);
	return page;
}
async function shoot(page: Page, name: string, wait = 1500) {
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await page.waitForTimeout(wait);
	await page.screenshot({ path: `${out}${name}.png`, animations: 'disabled' });
}
async function visit(page: Page, path: string, name: string, wait?: number) {
	await page.goto(path);
	await expect(page.locator('main h1').first()).toBeAttached({ timeout: 30_000 });
	await page.waitForLoadState('networkidle');
	await shoot(page, name, wait);
}

for (const size of Object.keys(SIZES) as Size[]) {
	test(`${size} season`, async ({ browser }) => {
		const page = await open(browser, size);
		await installCoachClock(page, '2027-02-04');
		await seedCoachSeason(page);
		await visit(page, '/', `home-${size}`);
		await visit(page, '/coach', `coach-${size}`);
		await visit(page, '/calendar', `calendar-${size}`);
		await visit(page, '/library', `library-${size}`);
	});
	test(`${size} roads`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		await page.goto('/climbs');
		await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible({ timeout: 30_000 });
		await seedRides(page, TODAY);
		await page.reload();
		const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
		await expect(rows.filter({ hasText: 'Oude Kwaremont' })).toBeAttached({ timeout: 60_000 });
		// Wait until the last ride is searched: the list then stops growing.
		let before = -1;
		await expect(async () => {
			const now = await rows.count();
			const same = now === before;
			before = now;
			expect(same).toBe(true);
		}).toPass({ intervals: [3000], timeout: 60_000 });
		await shoot(page, `climbs-${size}`, 2000);
		await rows.filter({ hasText: 'Oude Kwaremont' }).click();
		await expect(page.getByRole('dialog').getByRole('listitem').first()).toBeVisible();
		await shoot(page, `climb-${size}`, 1500);
		await page.goto('/heatmap');
		await expect(page.getByText(/km of roads/)).toBeVisible({ timeout: 60_000 });
		await shoot(page, `heatmap-${size}`, 3000);
	});
	test(`${size} year`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
		await page.goto('/time-machine');
		await page.waitForLoadState('networkidle');
		await seedAthlete(page, { recordings: recordings(), thresholds: thresholds() });
		await visit(page, '/athlete', `athlete-${size}`);
		await visit(page, '/time-machine', `time-${size}`);
		for (const tab of ['Climbs', 'How long', 'Bottles']) {
			await page.getByRole('tab', { name: tab }).click();
			await shoot(page, `time-${tab.toLowerCase().replace(' ', '-')}-${size}`);
		}
	});
	test(`${size} ride`, async ({ browser }) => {
		const page = await open(browser, size);
		await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
		await page.getByRole('button', { name: 'Start', exact: true }).click();
		await openOptions(page);
		await page.getByRole('checkbox', { name: 'Simulator' }).check();
		await page.getByLabel('FTP (W)').fill('250');
		await closeOptions(page);
		await page
			.getByRole('button', { name: /^Start (?!Free|Outside)/ })
			.first()
			.click();
		await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
		const skip = page.getByRole('button', { name: 'Skip' });
		await expect(async () => {
			await skip.click();
			await expect(page.locator('.record h2')).toHaveText(/^Interval 2 of/, { timeout: 1200 });
		}).toPass();
		await shoot(page, `ride-${size}`, 25_000);
	});
}

test('share', async ({ browser }) => {
	const page = await browser.newPage({
		viewport: { width: 1200, height: 630 },
		reducedMotion: 'reduce'
	});
	await page.goto('/welcome.html');
	await page.waitForLoadState('networkidle');
	await page.screenshot({
		path: fileURLToPath(new URL('../../static/welcome-assets/share.jpg', import.meta.url)),
		quality: 82
	});
});
