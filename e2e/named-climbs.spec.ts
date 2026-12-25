// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

test('a named climb never ridden is found by name and has a page of its own', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	// The old list's address still works: the climbs page holds that list now.
	await page.goto('/named-climbs');
	await expect(page).toHaveURL(/\/climbs$/);
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await page.getByRole('button', { name: 'Search climbs' }).click();
	const sheet = page.getByRole('dialog');
	await sheet.getByRole('searchbox', { name: 'Search climbs' }).fill('Muur van Geraardsbergen');
	await sheet
		.getByRole('button', { name: /Muur van Geraardsbergen.*Upper/ })
		.first()
		.click();
	await sheet.getByRole('link', { name: 'All numbers' }).click();
	await expect(page.getByRole('heading', { name: 'Muur van Geraardsbergen' })).toBeVisible();
	await expect(page.getByText('Not ridden yet')).toBeVisible();
	await expect(page.getByText(/Published distance/)).toBeVisible();
	await expect(page.getByText(/Climb data © OpenStreetMap contributors/)).toBeVisible();
	await page.getByRole('link', { name: 'Back' }).click();
	await expect(page).toHaveURL(/\/climbs$/);
});

/** Seed saved tracks up one 5 km hill at 6% after the app opened tmw. */
async function seedHillRides(page: Page, rides: readonly { id: string; startAt: number }[]) {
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
					grade: null
				};
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction('outdoor.tracks', 'readwrite');
				tx.objectStore('outdoor.tracks').put({
					id: ride.id,
					sport: 'ride',
					startedAt: ride.startAt,
					status: 'saved',
					segments: [{ points }]
				});
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}
		db.close();
	}, rides);
}

test('names a local climb, matches it on every ride and removes the name', async ({ page }) => {
	test.setTimeout(120000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedHillRides(page, [
		{ id: 'hill-ride-a', startAt: 1_700_000_000_000 },
		{ id: 'hill-ride-b', startAt: 1_700_100_000_000 }
	]);
	await page.reload();
	// One row per hill, however many rides went up it.
	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
	await expect(rows).toHaveCount(1, { timeout: 30000 });
	await rows.click();
	const sheet = page.getByRole('dialog');
	await expect(sheet.getByRole('listitem')).toHaveCount(2, { timeout: 30000 });
	await sheet.getByRole('link', { name: 'All numbers' }).click();
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();

	const form = page.getByRole('region', { name: 'Name this climb' });
	await form.getByLabel('Climb name').fill('  Testberg  ');
	await form.getByRole('button', { name: 'Save name' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Testberg' })).toBeVisible();
	const own = page.getByRole('region', { name: 'Your name for this climb' });
	await expect(own.getByRole('status')).toContainText('Name saved');
	await expect(own.getByLabel('Climb name')).toHaveValue('Testberg');
	await expect(own.getByRole('button', { name: 'Rename' })).toBeDisabled();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	// The hill's row carries the name, and the named job matched it on both rides.
	await page.goto('/climbs');
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Testberg');

	// The climb's own sheet renames it and takes the name away again.
	await rows.click();
	await expect(sheet.getByRole('listitem')).toHaveCount(2, { timeout: 30000 });
	await sheet.getByLabel('Name').fill('Proefberg');
	await sheet.getByRole('button', { name: 'Save name' }).click();
	await expect(page.getByRole('dialog', { name: 'Proefberg' })).toBeVisible();
	await sheet.getByRole('button', { name: 'Remove name' }).click();
	await expect(page.getByRole('dialog', { name: 'Unnamed climb' })).toBeVisible();
	await expect(sheet.getByLabel('Name')).toHaveValue('');
});
