// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const fixture = (name: string) => readFile(`src/lib/formats/__fixtures__/${name}`);
/** The import card's own reasons list; Settings has other lists, such as the credits. */
const reasons = (page: Page) =>
	page.locator('section[aria-labelledby="import-heading"]').getByRole('list');

test('imports a Strava bulk export, lists the activities and skips re-imports', async ({
	page
}) => {
	await page.goto('/settings');
	const zip = await fixture('strava-export.zip');
	await page
		.getByLabel('Strava export or activity file')
		.setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: zip });
	// The ride FIT and the run GPX import; the Swim type and the file-less Hike row are skips.
	await expect(page.getByText('2 imported, 2 skipped')).toBeVisible();
	await expect(reasons(page)).toContainText('Unsupported activity type: Swim');
	await page.getByRole('link', { name: 'View imported activities' }).click();
	// Activities lists both imported sports together.
	await expect(page.locator('tbody tr')).toHaveCount(2);

	// Re-importing the same archive detects both stored activities as duplicates.
	await page.goto('/settings');
	await page
		.getByLabel('Strava export or activity file')
		.setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: zip });
	await expect(page.getByText('0 imported, 2 duplicates skipped, 2 skipped')).toBeVisible();
	await expect(page.getByText('View imported activities')).toHaveCount(0);
});

test('imports one single FIT file through the same path', async ({ page }) => {
	await page.goto('/settings');
	const fit = await fixture('ride.fit');
	await page.getByLabel('Strava export or activity file').setInputFiles({
		name: 'morning_ride.fit',
		mimeType: 'application/octet-stream',
		buffer: fit
	});
	await expect(page.getByText('1 imported')).toBeVisible();
	await page.getByRole('link', { name: 'View imported activities' }).click();
	await expect(page.getByRole('link', { name: /2026/ })).toBeVisible();
});

test('reports a corrupt archive honestly instead of an empty summary', async ({ page }) => {
	await page.goto('/settings');
	await page.getByLabel('Strava export or activity file').setInputFiles({
		name: 'broken.zip',
		mimeType: 'application/zip',
		buffer: Buffer.alloc(64, 7)
	});
	await expect(
		page.locator('section[aria-labelledby="import-heading"]').getByRole('alert')
	).toContainText('Invalid ZIP');
	await expect(page.getByText('Import summary')).toHaveCount(0);
});

test('imports a localized (Dutch) Strava export', async ({ page }) => {
	await page.goto('/settings');
	const zip = await fixture('strava-export-nl.zip');
	await page
		.getByLabel('Strava export or activity file')
		.setInputFiles({ name: 'export-nl.zip', mimeType: 'application/zip', buffer: zip });
	// Dutch headers, dates and type labels resolve structurally; Wandelen stays a skip.
	await expect(page.getByText('2 imported, 2 skipped')).toBeVisible();
	await expect(reasons(page)).toContainText('Unsupported activity type: Wandelen');
	await page.getByRole('link', { name: 'View imported activities' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(2);
});
