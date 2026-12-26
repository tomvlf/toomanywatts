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

	// A device that already holds more tiles than it may keep, from many rides.
	const oldTiles = () =>
		page.evaluate(async () => {
			const keys = await (await caches.open('tmw-tiles-v1')).keys();
			return keys.filter((request) => request.url.includes('/19/')).length;
		});
	await page.evaluate(async () => {
		const cache = await caches.open('tmw-tiles-v1');
		for (let i = 0; i < 1030; i++)
			await cache.put(`https://tile.openstreetmap.org/19/${i}/1.png`, new Response('old'));
	});
	expect(await oldTiles()).toBe(1030);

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
	await page.getByRole('link', { name: 'Open GPS track' }).click();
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
	// The first new tile already made room: the oldest are gone, down to the thousand it may keep.
	await expect.poll(oldTiles).toBeLessThan(1000);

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

test('the activity map keeps its viewed tiles offline', async ({ page, context }) => {
	const PNG = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
		'base64'
	);
	const addresses: string[] = [];
	await context.route('https://tile.openstreetmap.org/**', (route) => {
		addresses.push(route.request().url());
		return route.fulfill({
			status: 200,
			contentType: 'image/png',
			headers: { 'access-control-allow-origin': '*' },
			body: PNG
		});
	});

	// Enable OSM, then seed an activity with samples and a track.
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').check();
	await expect(page.getByText('Tiles on')).toBeVisible();

	const samples = Array.from({ length: 120 }, (_, i) => ({
		at: i * 1000,
		power: 150,
		hr: 130,
		cadence: null,
		speedMps: 8,
		grade: null
	}));
	await page.evaluate(
		async (rows) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction(Object.keys(rows), 'readwrite');
				for (const [store, values] of Object.entries(rows))
					for (const value of values) tx.objectStore(store).put(value);
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		},
		{
			'analysis.recordings': [
				{
					id: 'pwa-ride',
					sport: 'ride',
					recordedAt: Date.parse('2026-12-10T17:00:00Z'),
					durationMinutes: 2,
					trackId: 'pwa-track'
				}
			],
			'analysis.samples': [{ id: 'pwa-ride', samples }],
			'outdoor.tracks': [
				{
					id: 'pwa-track',
					sport: 'ride',
					points: samples.map((sample, i) => ({
						lat: 50.85 + i / 10_000,
						lng: 4.35,
						at: sample.at,
						elevation: 100 + i / 10,
						accuracy: 5,
						speedMps: 8,
						paused: false,
						grade: null
					}))
				}
			]
		}
	);

	await page.goto('/activity/pwa-ride');
	// Tiles arrive in waves: the map shows a new view 150 ms after the last placement or
	// size change, and the service worker caches each tile after its request. Wait until
	// the requests stop and the cache holds every one of them, twice in a row.
	const cachedAddresses = () =>
		page.evaluate(async () => {
			if (!(await caches.has('tmw-tiles-v1'))) return [];
			const keys = await (await caches.open('tmw-tiles-v1')).keys();
			return keys.map((request) => request.url);
		});
	let seen = 0;
	let stable = 0;
	await expect
		.poll(
			async () => {
				const cached = await cachedAddresses();
				const settled =
					addresses.length > 0 &&
					addresses.length === seen &&
					addresses.every((url) => cached.includes(url));
				seen = addresses.length;
				stable = settled ? stable + 1 : 0;
				return stable >= 2;
			},
			{ intervals: [400], timeout: 20000 }
		)
		.toBe(true);

	// The exact tile addresses are in the cache.
	const cached = await cachedAddresses();
	for (const url of addresses) expect(cached).toContain(url);

	// Go offline and reload: the same view draws from the cache, no failure.
	await context.setOffline(true);
	await page.reload();
	await expect.poll(() => page.locator('.map').getAttribute('data-tiles')).not.toBe('0');
	await expect(page.getByText('Tiles unavailable')).toHaveCount(0);
});
