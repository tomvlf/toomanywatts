// SPDX-License-Identifier: Apache-2.0
import { mkdir } from 'node:fs/promises';
import { expect, test, type Browser, type Page } from '@playwright/test';
import sharp from 'sharp';
import { recordings, seedAthlete, thresholds, TODAY } from '../../e2e/fixtures/athlete-year';
import { installCoachClock, seedCoachSeason } from '../../e2e/fixtures/coach-season';

const sizes = {
	phone: { width: 432, height: 768, deviceScaleFactor: 2.5 },
	'tablet-7': { width: 960, height: 540, deviceScaleFactor: 2 },
	'tablet-10': { width: 1200, height: 675, deviceScaleFactor: 1.6 },
	desktop: { width: 1440, height: 810, deviceScaleFactor: 4 / 3 }
} as const;

async function open(browser: Browser, size: (typeof sizes)[keyof typeof sizes]) {
	const { deviceScaleFactor, ...viewport } = size;
	const context = await browser.newContext({
		baseURL: 'https://localhost:5198',
		ignoreHTTPSErrors: true,
		timezoneId: 'UTC',
		locale: 'en-GB',
		viewport,
		deviceScaleFactor,
		reducedMotion: 'reduce',
		colorScheme: 'light'
	});
	const page = await context.newPage();
	await page.addInitScript(() =>
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: null })
		})
	);
	return { context, page };
}

async function capture(page: Page, folder: string, name: string) {
	await page.waitForLoadState('networkidle');
	await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
	await page.waitForTimeout(2000);
	const image = await page.screenshot({ animations: 'disabled' });
	await sharp(image).removeAlpha().png().toFile(`docs/play-store/${folder}/${name}.png`);
}

for (const [folder, size] of Object.entries(sizes)) {
	test(`${folder}: plans, workouts and running progress`, async ({ browser }) => {
		await mkdir(`docs/play-store/${folder}`, { recursive: true });
		const { context, page } = await open(browser, size);
		try {
			await installCoachClock(page, '2027-02-04');
			await seedCoachSeason(page);
			await expect(page.locator('.pull')).toBeVisible();
			await capture(page, folder, '03-coach');
			await page.goto('/calendar');
			await expect(page.locator('main h1').first()).toBeAttached();
			await capture(page, folder, '04-calendar');
			await page.goto('/library');
			await expect(page.locator('main h1').first()).toBeAttached();
			await capture(page, folder, '05-cycling-workouts');
			await page.getByRole('button', { name: 'Run', exact: true }).click();
			await expect(
				page.getByRole('region', { name: 'Workouts' }).getByRole('link').first()
			).toBeVisible();
			await capture(page, folder, '02-running-workouts');
		} finally {
			await context.close();
		}

		const running = await open(browser, size);
		try {
			await running.page.clock.setFixedTime(new Date(`${TODAY}T12:00:00Z`));
			await running.page.goto('/time-machine');
			await running.page.waitForLoadState('networkidle');
			await seedAthlete(running.page, { recordings: recordings(), thresholds: thresholds() });
			await running.page.reload();
			await running.page.getByRole('radio', { name: 'Run', exact: true }).check();
			await running.page.getByRole('tab', { name: 'Races', exact: true }).click();
			await expect(running.page.getByRole('tab', { name: 'Races' })).toHaveAttribute(
				'aria-selected',
				'true'
			);
			await capture(running.page, folder, '01-running-progress');
		} finally {
			await running.context.close();
		}
	});
}
