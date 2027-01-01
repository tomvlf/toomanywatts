// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { openSettings, PANELS } from '../e2e/settings-panel';

test('Settings reloads offline with every panel and reports the app as offline-ready', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	const status = await openSettings(page, 'status');
	await expect(status).toContainText(/Works offline\s*Ready/);
	await expect(status).toContainText(/Installed\s*No/);

	await context.setOffline(true);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(status).toContainText(/Works offline\s*Ready/);
	// Every panel opens offline: the kept rows, the erase row and the flow cards, language included.
	await expect(page.locator('main a[aria-haspopup="dialog"]')).toHaveCount(
		Object.keys(PANELS).length
	);
	await expect(page.getByRole('link', { name: /^Status/ })).toContainText('Works offline');
	// Local controls still answer offline; nothing here waits on a server.
	const map = await openSettings(page, 'map');
	await expect(map.getByLabel('OpenStreetMap tiles')).toBeEnabled();
	// Intervals.icu needs the network, and says so instead of failing on click.
	const intervals = await openSettings(page, 'intervals');
	await expect(intervals).toContainText('Offline');
	await expect(intervals.getByRole('button', { name: 'Connect', exact: true })).toBeDisabled();
	await context.setOffline(false);
});
