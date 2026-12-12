import { test, expect } from '@playwright/test';
test('browse and reopen a saved workout on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/');
	await page.getByRole('link', { name: 'Browse workouts' }).click();
	await page.getByRole('link', { name: /Tempo repeats/ }).click();
	await expect(page.getByText('Run / 35 min')).toBeVisible();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Tempo repeats' })).toBeVisible();
	await expect(page.getByRole('listitem')).toHaveCount(5);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
