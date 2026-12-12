// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('defaults to cycling and routes only selected simulator controls', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await page.getByLabel('Sensor source').selectOption({ label: 'Simulator' });
	await page.getByRole('button', { name: 'Start session' }).click();
	await page.getByLabel('Control').selectOption('erg');
	await page.getByLabel('Target').fill('200');
	await page.getByRole('button', { name: 'Apply target' }).click();
	await expect(page.getByText('200 W', { exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Discard session' }).click();
	await page.getByLabel('Sport').selectOption('run');
	await page.getByRole('button', { name: 'Start session' }).click();
	await expect(page.getByLabel('Control').locator('option')).toHaveText([
		'Select control',
		'Speed (km/h)',
		'Incline (%)'
	]);
	await expect(page.getByText('5:00 min/km', { exact: true })).toBeVisible();
	await expect(page.locator('main')).not.toContainText(/power|FTP|\bW\b/i);
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page.getByRole('heading', { name: 'Run (simulated)' })).toBeVisible();
	await expect(page.getByText(/No eligible load method/)).toBeVisible();
});
