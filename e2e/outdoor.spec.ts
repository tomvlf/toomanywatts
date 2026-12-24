// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { discardRide, finishRide, pauseRide, saveRide, startRide } from './ride';
test.use({ permissions: ['geolocation'], geolocation: { latitude: 51.1, longitude: 3.7 } });

test('records, holds, resumes and saves a GPS track, kept offline', async ({ page }) => {
	test.setTimeout(90000);
	await page.goto('/player');
	await startRide(page, 'outside');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.getByRole('heading', { name: 'Outside' })).toBeVisible();
	// Moving geolocation updates grow the distance and the live map line.
	for (let i = 1; i <= 7; i++) {
		await page.context().setGeolocation({
			latitude: 51.1 + i * 0.0001,
			longitude: 3.7 + i * 0.00005
		});
		await page.waitForTimeout(1000);
	}
	await expect(ride.getByText('Waiting for GPS')).toHaveCount(0);
	await expect(ride.getByText(/, [1-9]\d* m$/)).toBeVisible({ timeout: 30000 });
	// The full map is one tap away, and shows the line ridden so far.
	await page.getByRole('button', { name: 'Map', exact: true }).click();
	const map = page.getByRole('dialog', { name: 'Live map of the recording' });
	await expect(map.locator('.tmw-track-line')).toBeVisible();
	await map.getByRole('button', { name: 'Close' }).click();
	await expect(map).toHaveCount(0);
	// Pause stops the watch without storing anything; resume reopens it.
	await pauseRide(page);
	await page.getByRole('button', { name: 'Resume' }).click();
	await expect(page.getByRole('region', { name: 'Ride paused' })).toHaveCount(0);
	await expect(ride.getByRole('heading', { name: 'Outside' })).toBeVisible();
	await finishRide(page);
	await saveRide(page);
	await expect(page.getByRole('link', { name: 'Open GPS track' })).toBeVisible({ timeout: 30000 });
	// Open the saved track once online: the dev server loads route chunks on first visit.
	await page.getByRole('link', { name: 'Open GPS track' }).click();
	await expect(page.getByRole('heading', { name: 'Track' })).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('main')).toContainText('Distance');
	// Offline the saved track still opens from local storage; history navigation
	// re-reads IndexedDB without touching the network.
	await page.context().setOffline(true);
	await page.goBack();
	await expect(page.getByRole('heading', { level: 1, name: /^Ride/ })).toBeVisible();
	await page.goForward();
	await expect(page.getByRole('heading', { name: 'Track' })).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
});

test('auto-pauses after five stationary seconds and resumes on movement', async ({ page }) => {
	test.setTimeout(120000);
	await page.goto('/player');
	await startRide(page, 'outside');
	// Move a little so the tracker anchors, then stand still past the 5 s dwell.
	for (let i = 1; i <= 7; i++) {
		await page.context().setGeolocation({ latitude: 51.1 + i * 0.0001, longitude: 3.7 });
		await page.waitForTimeout(1000);
	}
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.getByText(/, [1-9]\d* m$/)).toBeVisible({ timeout: 30000 });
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
			if ((await ride.getByRole('status').textContent())?.includes('Auto-paused')) return;
		}
		throw Error('The track never auto-paused while standing still.');
	}).toPass({ timeout: 90000 });
	// Moving again resumes recording without user interaction.
	await expect(async () => {
		for (let i = 1; i <= 15; i++) {
			await page.context().setGeolocation({ latitude: 51.1008 + i * 0.0001, longitude: 3.7 });
			await page.waitForTimeout(1000);
			if (!(await ride.getByRole('status').textContent())?.includes('Auto-paused')) return;
		}
		throw Error('The track never resumed after moving again.');
	}).toPass({ timeout: 60000 });
	await discardRide(page);
	await expect(page.getByRole('region', { name: 'Live ride' })).toHaveCount(0);
});
