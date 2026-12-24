// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Open the sheet, choose the simulator and an FTP, and start the named record. */
async function start(page: Page, name: RegExp) {
	await page.locator('.setup').click();
	await page.getByLabel('Simulator').check();
	await page.getByLabel('FTP (W)').fill('250');
	await page.getByRole('button', { name: 'Close' }).click();
	await page.getByRole('button', { name }).first().click();
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
}

async function finish(page: Page) {
	await page.getByRole('button', { name: 'Pause', exact: true }).click();
	await page.getByRole('button', { name: 'Finish', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Save ride' })).toBeVisible();
}

test('an interval ridden twice gets two rows on the finish screen', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Open ride' }).click();
	await start(page, /^Start (?!Free|Outside)/);

	const title = page.locator('.record h2');
	const skip = page.getByRole('button', { name: 'Skip' });
	await expect(async () => {
		await skip.click();
		await expect(title).toHaveText(/^Interval 1 of/, { timeout: 1500 });
	}).toPass();
	await page.waitForTimeout(2500);
	await skip.click();
	await page.waitForTimeout(1500);
	await page.getByRole('button', { name: 'Back' }).click();
	await expect(title).toHaveText(/^Interval 1 of/);
	await page.waitForTimeout(2500);
	await finish(page);

	// Interval 1 twice and interval 2 once, all cut short.
	await expect(page.getByText('Unfinished')).toHaveCount(3);
	await expect(page.locator('.f-art canvas')).toBeVisible();
	expect(errors).toEqual([]);
});

test('the record stands beside the figures on a wide screen and fills it', async ({ page }) => {
	await page.setViewportSize({ width: 1392, height: 850 });
	await page.goto('/player');
	await start(page, /^Start Free/);
	const ride = (await page.locator('.record').boundingBox())!;
	const disc = (await page.locator('.record canvas').boundingBox())!;
	const time = (await page.locator('.record .big').boundingBox())!;
	expect(ride.width).toBeGreaterThan(1380);
	expect(time.x).toBeGreaterThan(disc.x + disc.width / 2);

	await page.waitForTimeout(2500);
	await finish(page);
	// Every ride keeps its record on the finish screen, not only a workout.
	await expect(page.locator('.f-art canvas')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Free ride' })).toBeVisible();
	await expect(page.getByText('Load', { exact: true })).toBeVisible();
});

test('the intensity slider shows the chosen percentage at once', async ({ page }) => {
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.getByRole('button', { name: 'Open ride' }).click();
	await start(page, /^Start (?!Free|Outside)/);
	const slider = page.getByRole('slider', { name: 'Intensity' });
	await expect(slider).toHaveValue('100');
	await slider.press('ArrowRight');
	await expect(page.locator('.vol output')).toHaveText('101%');
	await expect(slider).toHaveValue('101');
});
