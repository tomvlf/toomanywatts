// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
test.use({ permissions: ['geolocation'], geolocation: { latitude: 51.1, longitude: 3.7 } });
test('GPS is read only on request', async ({ page }) => {
	await page.goto('/routes');
	await expect(page.getByText('--', { exact: true })).toBeVisible();
	await page.getByText('Check GPS').click();
	await expect(page.getByText('51.1, 3.7')).toBeVisible();
});
