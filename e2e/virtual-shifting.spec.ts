// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('asks once for a body weight, then shifts a free ride on the simulator', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	const shifting = page.getByLabel('Virtual shifting');
	await shifting.check();
	// Nothing was ever weighed on this device, so the form asks before any device work.
	const weight = page.getByLabel('Body weight (kg)');
	await expect(weight).toBeVisible();
	await page.getByLabel('Sensor source').selectOption({ label: 'Simulator' });
	await page.getByRole('button', { name: 'Start session' }).click();
	await expect(
		page.getByText('Enter your body weight in kg to shift virtual gears, or turn shifting off.')
	).toBeVisible();

	await weight.fill('72');
	await page.getByRole('button', { name: 'Start session' }).click();
	// Shifting holds the trainer in ERG, so the manual target gives way.
	await expect(page.getByRole('button', { name: 'Discard session' })).toBeVisible();
	await expect(page.getByLabel('Control')).toHaveCount(0);
	await expect(page.getByText(/Recording without virtual shifting/)).toHaveCount(0);

	// The gear card starts in 12/24; buttons and arrow keys shift, and the target follows cadence.
	const gear = page.getByRole('region', { name: 'Gear' });
	await expect(gear.getByText('12/24')).toBeVisible();
	await expect(gear.getByText(/^Target \d+ W$/)).toBeVisible({ timeout: 10_000 });
	await gear.getByRole('button', { name: 'Shift up' }).click();
	await expect(gear.getByText('13/24')).toBeVisible();
	await page.locator('body').press('ArrowUp');
	await expect(gear.getByText('14/24')).toBeVisible();
	await page.locator('body').press('ArrowDown');
	await page.locator('body').press('ArrowDown');
	await expect(gear.getByText('12/24')).toBeVisible();
	const box = await gear.getByRole('button', { name: 'Shift up' }).boundingBox();
	expect(box?.height).toBeGreaterThanOrEqual(48);
	await page.getByRole('button', { name: 'Discard session' }).click();
	await page.getByRole('button', { name: 'Yes, discard' }).click();

	// The weight was saved as today's entry, so the form no longer asks.
	await page.goto('/player');
	await page.getByLabel('Virtual shifting').check();
	await expect(page.getByLabel('Body weight (kg)')).toHaveCount(0);
});

test('offers shifting only for a free indoor ride with ERG', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByLabel('Virtual shifting')).toBeVisible();
	await page.getByLabel('Sport').selectOption('run');
	await expect(page.getByLabel('Virtual shifting')).toHaveCount(0);
});
