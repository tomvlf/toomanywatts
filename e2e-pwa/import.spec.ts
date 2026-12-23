// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openSettings } from '../e2e/settings-panel';

test('imports a Strava archive fully offline from the precached shell', async ({ page }) => {
	await openSettings(page, 'import');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.context().setOffline(true);
	try {
		const zip = await readFile('src/lib/formats/__fixtures__/strava-export.zip');
		await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
			name: 'export.zip',
			mimeType: 'application/zip',
			buffer: zip
		});
		// No network request leaves the origin: the codec worker and parsers are precached.
		await expect(page.getByText('2 imported, 2 skipped')).toBeVisible();
	} finally {
		await page.context().setOffline(false);
	}
});
