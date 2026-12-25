// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

/** Seed saved tracks plus optional separate per-recording samples after the app opened tmw. */
async function seedClimbRides(
	page: Page,
	rides: readonly { id: string; recordingId: string; startAt: number; power: number }[]
) {
	await page.evaluate(async (seed) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		for (const ride of seed) {
			const points = Array.from({ length: 561 }, (_, i) => {
				const distanceM = i * 10;
				return {
					lat: distanceM / ((Math.PI * 6_371_000) / 180),
					lng: 0,
					at: ride.startAt + i * 1000,
					elevation: distanceM <= 300 ? 100 : 100 + Math.min(distanceM - 300, 5000) * 0.06,
					accuracy: 5,
					speedMps: 10,
					paused: false,
					grade: distanceM > 300 && distanceM <= 5300 ? 6 : 0
				};
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction(
					['outdoor.tracks', 'analysis.recordings', 'analysis.samples'],
					'readwrite'
				);
				tx.objectStore('outdoor.tracks').put({
					id: ride.id,
					sport: 'ride',
					startedAt: ride.startAt,
					status: 'saved',
					segments: [{ points }]
				});
				tx.objectStore('analysis.recordings').put({
					id: ride.recordingId,
					sport: 'ride',
					trackId: ride.id,
					recordedAt: ride.startAt,
					durationMinutes: 560 / 60
				});
				tx.objectStore('analysis.samples').put({
					id: ride.recordingId,
					samples: points.map((point, index) => ({
						at: point.at,
						power: ride.power + (index % 20) * 5,
						speedMps: 10 - (index % 10) * 0.1,
						grade: point.grade,
						hr: 145 + (index % 20),
						cadence: 90
					}))
				});
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}
		db.close();
	}, rides);
}

test('overview, detail, second ride history and 360 px layout', async ({ page }) => {
	test.setTimeout(90000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/climbs');
	await expect(page.getByText('No tracks yet.')).toBeVisible();
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	await page.reload();

	await expect(page.getByRole('heading', { name: 'Where the climbs are' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Climb results' })).toBeVisible();
	await expect(page.locator('tbody tr')).toHaveCount(1);
	const row = page.locator('tbody tr');
	await expect(row).toContainText('Climb 1');
	await expect(row).toContainText('4940 m');
	await expect(row).toContainText('296 m');
	await expect(row).toContainText('6.0%');
	await expect(row).toContainText('Cat 3');
	// Every climb is drawn on the map's one canvas; none is a DOM marker.
	const climbMap = page.getByRole('img', { name: /Map of the detected climbs/ });
	await expect(climbMap).toHaveAttribute('data-markers', '1');
	await expect(climbMap.locator('canvas')).toHaveCount(1);
	await expect(climbMap.locator('.leaflet-marker-icon')).toHaveCount(0);
	// The one climb sits at the fitted map's centre; hovering it shows its tooltip.
	await climbMap.scrollIntoViewIfNeeded();
	const box = (await climbMap.boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await expect(page.locator('.leaflet-tooltip')).toContainText('Climb 1 · Cat 3');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	// Each drawer field narrows the list as it is edited, and its chip clears it again.
	await page.getByRole('button', { name: 'Customize' }).click();
	const drawer = page.getByRole('dialog', { name: 'Customize list' });
	await drawer.getByLabel('Minimum distance (km)').fill('5');
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(page.getByRole('button', { name: 'Customize (1)' })).toBeVisible();
	await expect(page.locator('tbody tr')).toHaveCount(0);
	await page.getByRole('button', { name: 'Min: 5 km ×' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(1);
	await page.getByRole('button', { name: 'Customize' }).click();
	await drawer.getByRole('searchbox', { name: 'Name' }).fill('nothing like this');
	await drawer.getByRole('button', { name: 'Done' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(0);
	await page.getByRole('button', { name: /^Name: nothing like this/ }).click();
	await expect(page.locator('tbody tr')).toHaveCount(1);
	await page.getByRole('link', { name: 'Climb 1' }).click();
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();
	await expect(page.getByLabel('Climb summary')).toContainText(/Distance\s*4\.9 km/);
	await expect(page.getByLabel('Climb summary')).toContainText(/Gain\s*296 m/);
	await expect(page.getByLabel('Climb summary')).toContainText(/Average grade\s*6\.0%/);
	await expect(page.getByLabel('Climb summary')).toContainText(/FIETS\s*1\.8/);
	await expect(page.getByLabel('Climb summary')).toContainText(/Category\s*Cat 3/);
	await expect(page.getByRole('heading', { name: 'Steepest windows' })).toBeVisible();
	// The detail follows the chosen scheme instead of a fixed dark panel.
	const savedScheme = await page.evaluate(() => document.documentElement.dataset.colorScheme ?? '');
	const titleColor = (scheme: string) =>
		page.evaluate((name) => {
			document.documentElement.dataset.colorScheme = name;
			return getComputedStyle(document.querySelector('h1')!).color;
		}, scheme);
	expect(await titleColor('paper')).not.toBe(await titleColor('slate'));
	await titleColor(savedScheme);
	await expect(page.getByRole('table', { name: 'Steepest climb windows' })).toBeVisible();
	// The climb alone, in fixed labelled grade bands, with a table of the same stretches.
	await expect(
		page.getByRole('img', { name: /^Climb 1: 4\.9 km in \d+ stretches, steepest/ })
	).toBeVisible();
	const stretches = page.getByRole('table', { name: 'Grade by stretch' });
	await expect(stretches.getByRole('row')).toHaveCount(11);
	await expect(stretches.getByRole('row').nth(1)).toContainText(/0\.0 km\s*0\.5 km\s*\d+\.\d%/);
	await expect(
		page.getByRole('img', { name: 'Map of the climb, its start and its top' })
	).toBeVisible();
	await expect(page.locator('path.tmw-climb-detail-line')).toHaveCount(1);
	await expect(page.locator('path.tmw-climb-start')).toHaveCount(1);
	await expect(page.locator('path.tmw-climb-top')).toHaveCount(1);
	await expect(page.locator('.leaflet-overlay-pane path')).toHaveCount(3);
	// Its one attempt opens the ride, whose climb leads back here.
	const history = page.getByRole('table', { name: 'Climb attempts, newest first' });
	await history.getByRole('link').click();
	await expect(page).toHaveURL(/\/activity\/recording-a$/);
	const climbRow = page.getByRole('group', { name: 'Climbs' }).getByRole('button');
	await climbRow.click();
	await page.getByRole('link', { name: 'Open climb' }).click();
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();

	await seedClimbRides(page, [
		{ id: 'climb-ride-b', recordingId: 'recording-b', startAt: 1_700_100_000_000, power: 220 }
	]);
	await page.reload();
	await expect(page.getByRole('table', { name: 'Climb attempts, newest first' })).toBeVisible({
		timeout: 30000
	});
	await expect(
		page.locator('table[aria-label="Climb attempts, newest first"] tbody tr')
	).toHaveCount(2);
	await expect(page.getByRole('region', { name: 'Attempts' }).locator('canvas')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Power', exact: true })).toHaveCount(0);
	// The detail says whose stats it shows once the group holds more than one ascent.
	await expect(page.getByRole('note')).toContainText('One of 2 stored ascents');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	await page.context().setOffline(true);
	// The dev runner cannot register dev-sw.js over this test origin. Verify the already
	// loaded profile/map/IndexedDB route stays usable without network while PWA reload is
	// covered separately against the production build.
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();
	await expect(page.locator('.profile canvas')).toBeVisible();
	await expect(
		page.getByRole('img', { name: 'Map of the climb, its start and its top' })
	).toBeVisible();
	await page.context().setOffline(false);

	// The second ride up the same hill grouped with the first: one overview entry, not two.
	await page.goto('/climbs');
	await expect(page.locator('tbody tr')).toHaveCount(1, { timeout: 30000 });
	const overviewRow = page.locator('tbody tr');
	await expect(overviewRow).toContainText('Climb 1');
	await expect(overviewRow.locator('td').nth(5)).toHaveText('2');
	await expect(page.getByRole('img', { name: /Map of the detected climbs/ })).toHaveAttribute(
		'data-markers',
		'1'
	);
});

test('climb route lazy chunks stay under the 200 KB gzip slice check', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	const bodies: Buffer[] = [];
	page.on('response', async (response) => {
		const url = response.url();
		if (url.includes('climbs') || url.includes('leaflet')) {
			try {
				bodies.push(await response.body());
			} catch {
				// Dev may release the response after the navigation; nothing leaves the browser.
			}
		}
	});
	await page.goto('/climbs');
	await expect(page.getByRole('heading', { name: 'Climbs' })).toBeVisible();

	const gzip = await import('node:zlib').then((z) => z.gzipSync);
	const total = bodies.reduce((sum, body) => sum + gzip(body).length, 0);
	expect(total).toBeLessThan(200_000);
});
