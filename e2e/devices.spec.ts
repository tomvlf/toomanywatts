import { test, expect } from '@playwright/test';
test('connect the simulator, set ERG 200 W and see the stream', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/settings');
	await page.getByLabel('Device type').selectOption('simulator');
	await page.getByRole('button', { name: 'Connect' }).click();
	const card = page.getByRole('article', { name: 'Simulated trainer' });
	await expect(card.getByRole('status')).toHaveText('Connected');
	await expect(card.locator('[data-metric="hr"]')).not.toHaveText('--');
	await page.getByLabel('Target').fill('200');
	await page.getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByText('Sent 200 W.')).toBeVisible();
	await expect(card.locator('[data-metric="power"]')).toHaveText('200 W', { timeout: 3000 });
	await page.getByRole('button', { name: 'Disconnect' }).click();
	await expect(card).toBeHidden();
	await expect(page.getByRole('heading', { name: 'Known devices' })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});
