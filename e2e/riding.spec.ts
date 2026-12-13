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
	// One tap (or key) steps and sends the target; no typing mid-interval.
	await page.getByRole('button', { name: '+5 W' }).click();
	await expect(page.getByText('Accepted: ERG (W) 205')).toBeVisible();
	await page.locator('body').press('-');
	await expect(page.getByText('Accepted: ERG (W) 200')).toBeVisible();
	await expect(page.getByLabel('Target')).toHaveValue('200');
	// Discarding unsaved data takes a second, deliberate tap.
	await page.getByRole('button', { name: 'Discard session' }).click();
	await expect(page.getByRole('button', { name: 'Keep recording' })).toBeFocused();
	await page.getByRole('button', { name: 'Keep recording' }).click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await page.getByRole('button', { name: 'Discard session' }).click();
	await page.getByRole('button', { name: 'Yes, discard' }).click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toHaveCount(0);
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
	await expect(page.getByText('Saved on this device only.')).toBeVisible();
	await expect(page.getByText(/No eligible load method/)).toBeVisible();
});
