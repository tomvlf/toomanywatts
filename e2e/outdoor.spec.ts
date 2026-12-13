// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
test.use({ permissions: ['geolocation'], geolocation: { latitude: 51.1, longitude: 3.7 } });

test('GPS is read only on request', async ({ page }) => {
	await page.goto('/routes');
	await expect(page.getByText('--', { exact: true })).toBeVisible();
	await page.getByText('Check GPS').click();
	await expect(page.getByText('51.1, 3.7')).toBeVisible();
});

test('imports a GPX route and renders its map', async ({ page }) => {
	await page.goto('/routes');
	const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="e2e">
	<trk><name>E2E loop</name><trkseg>
		<trkpt lat="51.1" lon="3.7"><ele>10</ele></trkpt>
		<trkpt lat="51.1001" lon="3.7001"><ele>12</ele></trkpt>
		<trkpt lat="51.1002" lon="3.7002"><ele>11</ele></trkpt>
	</trkseg></trk>
</gpx>`;
	await page.locator('input[type=file]').setInputFiles({
		name: 'loop.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx, 'utf8')
	});
	await expect(page.getByRole('heading', { name: 'E2E loop' })).toBeVisible();
	await expect(page.getByText('3 points')).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
});

test('records, holds, resumes and saves a GPS track, kept offline', async ({ page }) => {
	test.setTimeout(90000);
	await page.goto('/player');
	await page.getByLabel('Location').selectOption('outdoor');
	await page.getByRole('button', { name: 'Start with GPS' }).click();
	// Moving geolocation updates grow the processed fix counter and the live map line.
	for (let i = 1; i <= 7; i++) {
		await page.context().setGeolocation({
			latitude: 51.1 + i * 0.0001,
			longitude: 3.7 + i * 0.00005
		});
		await page.waitForTimeout(1000);
	}
	const main = page.locator('main');
	await expect(main).toContainText(/GPS\s*([5-9]|1\d) fixes/, { timeout: 30000 });
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	// A hold stops the watch without storing anything; resume reopens it.
	await page.getByRole('button', { name: 'Pause GPS' }).click();
	await expect(main).toContainText('GPS paused', { timeout: 15000 });
	await page.getByRole('button', { name: 'Resume GPS' }).click();
	await expect(main).toContainText('Recording', { timeout: 15000 });
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(page.getByRole('link', { name: 'View GPS track' })).toBeVisible({ timeout: 30000 });
	// Open the saved track once online: the dev server loads route chunks on first visit.
	await page.getByRole('link', { name: 'View GPS track' }).click();
	await expect(page.getByRole('heading', { name: 'Track' })).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('main')).toContainText('Distance');
	// Offline the saved track still opens from local storage; history navigation
	// re-reads IndexedDB without touching the network.
	await page.context().setOffline(true);
	await page.goBack();
	await expect(page.getByRole('heading', { name: 'Activity' })).toBeVisible();
	await page.goForward();
	await expect(page.getByRole('heading', { name: 'Track' })).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
});

test('auto-pauses after five stationary seconds and resumes on movement', async ({ page }) => {
	test.setTimeout(120000);
	await page.goto('/player');
	await page.getByLabel('Location').selectOption('outdoor');
	await page.getByRole('button', { name: 'Start with GPS' }).click();
	// Move a little so the tracker anchors, then stand still past the 5 s dwell.
	for (let i = 1; i <= 7; i++) {
		await page.context().setGeolocation({ latitude: 51.1 + i * 0.0001, longitude: 3.7 });
		await page.waitForTimeout(1000);
	}
	const main = page.locator('main');
	await expect(main).toContainText(/GPS\s*([5-9]|1\d) fixes/, { timeout: 30000 });
	// The GPS keeps streaming while we poll: processed batches flush every five fixes,
	// so the paused decision must be observed while fresh fixes still arrive.
	// Tiny jitter triggers watch updates but stays far below the ride's 1 m/s limit.
	await expect(async () => {
		for (let i = 0; i < 25; i++) {
			await page.context().setGeolocation({
				latitude: 51.1007 + (i % 2) * 0.000001,
				longitude: 3.7
			});
			await page.waitForTimeout(1000);
			if ((await main.textContent())?.includes('Auto-paused')) return;
		}
		throw Error('The track never auto-paused while standing still.');
	}).toPass({ timeout: 90000 });
	// Moving again resumes recording without user interaction.
	await expect(async () => {
		for (let i = 1; i <= 15; i++) {
			await page.context().setGeolocation({ latitude: 51.1008 + i * 0.0001, longitude: 3.7 });
			await page.waitForTimeout(1000);
			const text = await main.textContent();
			if (text?.includes('Recording') && !text.includes('Auto-paused')) return;
		}
		throw Error('The track never resumed after moving again.');
	}).toPass({ timeout: 60000 });
	await page.getByRole('button', { name: 'Discard session' }).click();
	await page.getByRole('button', { name: 'Yes, discard' }).click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toHaveCount(0);
});
