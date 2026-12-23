// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { openSettings } from '../e2e/settings-panel';

/** A 1x1 transparent PNG stands in for every OpenStreetMap tile: no real network. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);
const GPX = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="e2e">
	<trk><name>Cached tiles loop</name><type>cycling</type><trkseg>
		<trkpt lat="51.1" lon="3.7"><ele>10</ele><time>2026-01-01T10:00:00Z</time></trkpt>
		<trkpt lat="51.101" lon="3.701"><ele>12</ele><time>2026-01-01T10:01:00Z</time></trkpt>
		<trkpt lat="51.102" lon="3.702"><ele>11</ele><time>2026-01-01T10:02:00Z</time></trkpt>
	</trkseg></trk>
</gpx>`;

test('viewed OpenStreetMap tiles stay available offline until the opt-out', async ({
	page,
	context
}) => {
	let tileHostUp = true;
	let fetched = 0;
	// Intercepts the service worker's own fetches too; a down host aborts like no signal.
	await context.route('https://tile.openstreetmap.org/**', (route) => {
		fetched++;
		if (!tileHostUp) return route.abort('internetdisconnected');
		return route.fulfill({
			status: 200,
			contentType: 'image/png',
			headers: { 'access-control-allow-origin': '*' },
			body: PNG
		});
	});
	const cachedTiles = () =>
		page.evaluate(async () => {
			if (!(await caches.has('tmw-tiles-v1'))) return 0;
			return (await (await caches.open('tmw-tiles-v1')).keys()).length;
		});

	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').check();
	await expect(page.getByText('Tiles on')).toBeVisible();

	// Import one GPX ride and open its saved track, the page with a map.
	const panel = await openSettings(page, 'import');
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'cached.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(GPX, 'utf8')
	});
	await expect(panel.getByText('1 imported')).toBeVisible();
	await page.getByRole('link', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(/\/activities/);
	await page
		.getByRole('region', { name: 'Activities', exact: true })
		.getByRole('link')
		.first()
		.click();
	await page.getByRole('link', { name: 'View GPS track' }).click();
	await expect(page.getByRole('heading', { name: 'Track' })).toBeVisible();
	const trackUrl = page.url();
	await expect(page.locator('img.leaflet-tile-loaded').first()).toBeVisible();
	// Tiles are requested with CORS, so the cache holds readable copies, not opaque ones.
	await expect(page.locator('img.leaflet-tile').first()).toHaveAttribute(
		'crossorigin',
		'anonymous'
	);
	// Wait until every tile of this view is kept on the device.
	const tiles = page.locator('img.leaflet-tile');
	await expect
		.poll(async () => (await tiles.count()) > 0 && (await cachedTiles()) >= (await tiles.count()))
		.toBe(true);
	const shown = await tiles.count();

	// No signal: the same view reloads from the precached app and the kept tiles.
	tileHostUp = false;
	await context.setOffline(true);
	const before = fetched;
	await page.goto(trackUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('img.leaflet-tile-loaded')).toHaveCount(shown);
	await expect(page.getByText('Tiles unavailable')).toHaveCount(0);
	expect(fetched).toBe(before);

	// Opting out, even offline, deletes every kept tile.
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').uncheck();
	await expect(page.getByText('Tiles off')).toBeVisible();
	await expect(page.getByRole('region', { name: 'Map background' }).getByRole('alert')).toHaveText(
		''
	);
	expect(await page.evaluate(() => caches.has('tmw-tiles-v1'))).toBe(false);
});
