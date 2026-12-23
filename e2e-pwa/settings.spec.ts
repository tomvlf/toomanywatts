// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { openSettings } from '../e2e/settings-panel';

test('Settings reloads offline with every panel and reports the app as offline-ready', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	const app = await openSettings(page, 'app');
	await expect(app).toContainText(/Works offline\s*Ready/);
	await expect(app).toContainText(/Installed\s*No/);

	await context.setOffline(true);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(app).toContainText(/Works offline\s*Ready/);
	await expect(page.locator('main a[aria-haspopup="dialog"]')).toHaveCount(16);
	await expect(page.getByRole('link', { name: /^App/ })).toContainText('Works offline');
	// Local controls still answer offline; nothing here waits on a server.
	const map = await openSettings(page, 'map');
	await expect(map.getByLabel('OpenStreetMap tiles')).toBeEnabled();
	// Intervals.icu needs the network, and says so instead of failing on click.
	const intervals = await openSettings(page, 'intervals');
	await expect(intervals).toContainText('Offline');
	await expect(intervals.getByRole('button', { name: 'Connect', exact: true })).toBeDisabled();
	await context.setOffline(false);
});
