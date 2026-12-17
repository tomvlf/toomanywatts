// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('named-climb catalog shows unridden states and a detail page', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/named-climbs');
	await expect(page.getByRole('heading', { name: 'Named climbs' })).toBeVisible();
	await expect(page.getByText(/Catalog climbs matched locally/)).toBeVisible();
	await expect(page.getByText('Not ridden yet').first()).toBeVisible();
	// The catalog lists the Muur twice: the upper climb and the full one from the Brugstraat.
	await page.getByRole('link', { name: 'Muur van Geraardsbergen Upper' }).click();
	await expect(page.getByRole('heading', { name: 'Muur van Geraardsbergen' })).toBeVisible();
	await expect(page.getByText('Not ridden yet')).toBeVisible();
	await expect(page.getByText(/Published distance/)).toBeVisible();
	await expect(page.getByText(/Climb data © OpenStreetMap contributors/)).toBeVisible();
});
