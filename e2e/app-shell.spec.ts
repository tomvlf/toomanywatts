// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';

/** A 1x1 transparent PNG stands in for every OpenStreetMap tile: no real network. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

async function importRoute(page: Page) {
	await page.goto('/routes');
	const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="e2e">
	<trk><name>Tile loop</name><trkseg>
		<trkpt lat="51.1" lon="3.7"><ele>10</ele></trkpt>
		<trkpt lat="51.101" lon="3.701"><ele>12</ele></trkpt>
		<trkpt lat="51.102" lon="3.702"><ele>11</ele></trkpt>
	</trkseg></trk>
</gpx>`;
	await page.locator('input[type=file]').setInputFiles({
		name: 'tiles.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx, 'utf8')
	});
	await expect(page.getByRole('heading', { name: 'Tile loop' })).toBeVisible();
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	return page.url();
}

test('maps request OpenStreetMap tiles only after the opt-in in Settings', async ({ page }) => {
	const requested: string[] = [];
	let tilesDown = false;
	await page.context().route('https://tile.openstreetmap.org/**', (route) => {
		requested.push(route.request().url());
		if (tilesDown) return route.abort('internetdisconnected');
		return route.fulfill({
			status: 200,
			contentType: 'image/png',
			// Tiles are fetched with CORS, as tile.openstreetmap.org allows.
			headers: { 'access-control-allow-origin': '*' },
			body: PNG
		});
	});

	// Default: the offline grid, no tile layer and no request to the tile host.
	const routeUrl = await importRoute(page);
	await expect(page.locator('.leaflet-tile')).toHaveCount(0);
	await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveCount(0);
	expect(requested).toEqual([]);

	// The disclosure names the host before the switch is used.
	await page.goto('/settings');
	await expect(page.getByText('tile.openstreetmap.org')).toBeVisible();
	const toggle = page.getByLabel('Show OpenStreetMap tiles under maps');
	await expect(toggle).not.toBeChecked();
	await toggle.check();
	await expect(page.getByText('OpenStreetMap tiles are on.')).toBeVisible();

	// Opted in: tiles load with an origin-only referrer and the licence credit shows.
	await page.goto(routeUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('img.leaflet-tile').first()).toHaveAttribute(
		'referrerpolicy',
		'origin'
	);
	await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveAttribute(
		'href',
		'https://www.openstreetmap.org/copyright'
	);
	expect(requested.length).toBeGreaterThan(0);
	expect(
		requested.every((url) => /^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/.test(url))
	).toBe(true);

	await expect(page.getByText('Tiles unavailable')).toHaveCount(0);

	// Unreachable tiles are reported in text; the track still draws on the grid.
	tilesDown = true;
	await page.goto(routeUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.getByText('Tiles unavailable, showing the offline grid')).toBeVisible();
	tilesDown = false;

	// Opting out again stops every tile request.
	await page.goto('/settings');
	await page.getByLabel('Show OpenStreetMap tiles under maps').uncheck();
	await expect(page.getByText('Maps use the offline grid.')).toBeVisible();
	const before = requested.length;
	await page.goto(routeUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('.leaflet-tile')).toHaveCount(0);
	expect(requested.length).toBe(before);
});
