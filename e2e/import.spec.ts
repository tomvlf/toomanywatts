// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openSettings } from './settings-panel';

const fixture = (name: string) => readFile(`src/lib/formats/__fixtures__/${name}`);
/** The import card's own reasons list; Settings has other lists, such as the credits. */
const reasons = (page: Page) =>
	page.locator('section[aria-labelledby="import-heading"]').getByRole('list');

/** The rows of the activities page. */
const rows = (page: Page) => page.getByRole('region', { name: 'Activities' }).getByRole('link');

test('imports a Strava bulk export, lists the activities and skips re-imports', async ({
	page
}) => {
	await openSettings(page, 'import');
	const zip = await fixture('strava-export.zip');
	await page
		.getByLabel('Strava ZIP, FIT or GPX')
		.setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: zip });
	// The ride FIT and the run GPX import; the Swim type and the file-less Hike row are skips.
	await expect(page.getByText('2 imported, 2 skipped')).toBeVisible();
	await expect(reasons(page)).toContainText('Unsupported activity type: Swim');
	await page.getByRole('link', { name: 'View', exact: true }).click();
	// Activities lists both imported sports together.
	await expect(rows(page)).toHaveCount(2);

	// Re-importing the same archive detects both stored activities as duplicates.
	await openSettings(page, 'import');
	await page
		.getByLabel('Strava ZIP, FIT or GPX')
		.setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: zip });
	await expect(page.getByText('0 imported, 2 duplicates skipped, 2 skipped')).toBeVisible();
	await expect(page.getByText('View imported activities')).toHaveCount(0);
});

test('imports one single FIT file through the same path', async ({ page }) => {
	const panel = await openSettings(page, 'import');
	const fit = await fixture('ride.fit');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'morning_ride.fit',
		mimeType: 'application/octet-stream',
		buffer: fit
	});
	await expect(panel.getByText('1 imported')).toBeVisible();
	await page.getByRole('link', { name: 'View', exact: true }).click();
	// A FIT file carries no title: the row is named by its sport and dated.
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page).first()).toContainText('Ride');
	await expect(page.getByRole('region', { name: 'Activities' }).getByText('No date')).toHaveCount(
		0
	);
});

test('reports a corrupt archive honestly instead of an empty summary', async ({ page }) => {
	await openSettings(page, 'import');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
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
	await openSettings(page, 'import');
	const zip = await fixture('strava-export-nl.zip');
	await page
		.getByLabel('Strava ZIP, FIT or GPX')
		.setInputFiles({ name: 'export-nl.zip', mimeType: 'application/zip', buffer: zip });
	// Dutch headers, dates and type labels resolve structurally; Wandelen stays a skip.
	await expect(page.getByText('2 imported, 2 skipped')).toBeVisible();
	await expect(reasons(page)).toContainText('Unsupported activity type: Wandelen');
	await page.getByRole('link', { name: 'View', exact: true }).click();
	await expect(rows(page)).toHaveCount(2);
});
