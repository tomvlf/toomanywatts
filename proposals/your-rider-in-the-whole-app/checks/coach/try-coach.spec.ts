// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { SEASON, installCoachClock, seedCoachSeason } from './fixtures/coach-season';
const OUT = process.env.OUT!;
test.use({ timezoneId: 'UTC' });
for (const [size, width, height] of [['phone', 390, 844], ['small', 360, 640], ['desk', 1392, 850]] as const)
	test(`coach ${size}`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(String(e)));
		await page.setViewportSize({ width, height });
		await installCoachClock(page, '2027-02-04');
		await seedCoachSeason(page);
		await expect(page.locator('.rider svg')).toBeVisible({ timeout: 30_000 });
		await page.waitForTimeout(2600);
		await page.screenshot({ path: `${OUT}/coach-${size}.png` });
		await page.getByRole('group', { name: /Your season as a road/ }).focus();
		for (let i = 0; i < 5; i++) { await page.keyboard.press('ArrowUp'); await page.waitForTimeout(450); }
		await page.waitForTimeout(700);
		await page.screenshot({ path: `${OUT}/coach-${size}-later.png` });
		console.log(size, 'errors', errors);
	});
void SEASON;
