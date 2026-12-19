// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('Settings reloads offline with every section and reports the app as offline-ready', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.goto('/settings');
	const app = page.getByRole('region', { name: 'App', exact: true });
	await expect(app).toContainText(/Works offline\s*Ready/);
	await expect(app).toContainText(/Installed\s*No, running in a browser tab/);

	await context.setOffline(true);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(
		page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link')
	).toHaveCount(10);
	await expect(page.getByRole('region', { name: 'Danger zone', exact: true })).toBeVisible();
	await expect(app).toContainText(/Works offline\s*Ready/);
	// Local controls still answer offline; nothing here waits on a server.
	await expect(page.getByLabel('Show OpenStreetMap tiles under maps')).toBeEnabled();
	// Intervals.icu needs the network, and says so instead of failing on click.
	const intervals = page.getByRole('region', { name: 'Intervals.icu', exact: true });
	await expect(intervals).toContainText('Connecting needs a connection.');
	await expect(intervals.getByRole('button', { name: 'Test and connect' })).toBeDisabled();
	await context.setOffline(false);
});
