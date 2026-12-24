// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { openSettings } from './settings-panel';

/** One scripted street due north, 4.4 km long, ridden at 10 in the morning of a day. */
type Outing = { id: string; sport?: string; lng: number; on?: Date };

/** Store saved tracks as a ride or import would; without `on` the track has no date. */
async function seedTracks(page: Page, outings: Outing[]) {
	const rows = outings.map(({ id, sport = 'ride', lng, on }) => ({
		id,
		sport,
		...(on && { startedAt: on.getTime() }),
		points: Array.from({ length: 200 }, (_, i) => ({
			lat: 50.8 + i * 0.0002,
			lng,
			at: (on?.getTime() ?? 0) + i * 1000,
			elevation: null,
			accuracy: null,
			speedMps: 5,
			paused: false,
			grade: null
		}))
	}));
	await page.evaluate(async (seed) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(
				['outdoor.tracks', 'analysis.heatmapLines', 'analysis.heatmapMaps'],
				'readwrite'
			);
			for (const row of seed) tx.objectStore('outdoor.tracks').put(row);
			// Seeded behind the app's back, so no event refreshes what it derived before.
			tx.objectStore('analysis.heatmapLines').clear();
			tx.objectStore('analysis.heatmapMaps').clear();
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	}, rows);
}

/** Pixels of road on a photo of the map: every colour the land never has, or only new road. */
async function drawn(page: Page, only: 'all' | 'new' = 'all') {
	const photo = await page.locator('.map').screenshot({
		style: '.tools, .says { visibility: hidden !important }'
	});
	return page.evaluate(
		async ({ bytes, onlyNew }) => {
			const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
			const copy = new OffscreenCanvas(image.width, image.height);
			const pen = copy.getContext('2d')!;
			pen.drawImage(image, 0, 0);
			const { data } = pen.getImageData(0, 0, copy.width, copy.height);
			let count = 0;
			for (let i = 0; i < data.length; i += 4)
				if (data[i + 1] > 90 && (!onlyNew || data[i + 1] > data[i] + 60)) count++;
			return count;
		},
		{ bytes: [...photo], onlyNew: only === 'new' }
	);
}

const lastYear = new Date().getFullYear() - 1;
const EMPTY = 'Every ride lights up a road';
test.use({ locale: 'en-GB' });

async function openEmpty(page: Page) {
	await page.goto('/heatmap');
	await expect(page.getByRole('heading', { name: EMPTY })).toBeVisible();
}

test('the heatmap opens on the last month, and the timeline takes it back and forth', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 640 });
	// Honest empty state: no saved track is ever made up, and there is one thing to do.
	await openEmpty(page);
	await expect(page.getByRole('link', { name: 'Import rides' })).toHaveAttribute(
		'href',
		/\/settings#import$/
	);
	await expect(page.getByRole('button', { name: 'Play' })).toHaveCount(0);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) },
		{ id: 'b', lng: 3.6, on: new Date(lastYear, 3, 10, 10) },
		{ id: 'c', lng: 3.62, on: new Date(lastYear, 4, 31, 23, 30) },
		{ id: 'd', sport: 'run', lng: 3.64, on: new Date(lastYear, 4, 5, 10) }
	]);
	await page.reload();
	const months = page.getByRole('slider', { name: 'Month' });
	const now = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
	await expect(page.getByRole('heading', { name: now })).toBeVisible();
	await expect(page.getByText('13 km of roads')).toBeVisible();
	await expect(months).toHaveAttribute('aria-valuetext', `${now}, 13 km of roads, Nothing new`);
	await expect.poll(() => drawn(page)).toBeGreaterThan(500);
	expect(await drawn(page, 'new')).toBe(0);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	// By keyboard: the first month, the same street again, then two new ones.
	await months.press('Home');
	await expect(months).toHaveAttribute(
		'aria-valuetext',
		`March ${lastYear}, 4.4 km of roads, 4.4 km new`
	);
	await expect.poll(() => drawn(page, 'new')).toBeGreaterThan(200);
	await months.press('ArrowRight');
	await expect(page.getByRole('heading', { name: `April ${lastYear}` })).toBeVisible();
	await expect(page.getByText('Nothing new')).toBeVisible();
	await expect.poll(() => drawn(page, 'new')).toBe(0);
	await months.press('ArrowRight');
	await expect(months).toHaveAttribute(
		'aria-valuetext',
		`May ${lastYear}, 13 km of roads, 8.9 km new`
	);
	// By hand: the first bar.
	const rail = (await page.locator('.rail').boundingBox())!;
	await page.mouse.click(rail.x + 2, rail.y + rail.height / 2);
	await expect(page.getByRole('heading', { name: `March ${lastYear}` })).toBeVisible();

	// Playing goes on from the chosen month to the last one and stops there.
	await page.getByRole('button', { name: 'Play' }).click();
	await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
	await expect(page.getByRole('heading', { name: now })).toBeVisible({ timeout: 12_000 });
	await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();

	// The same numbers as a table, behind the month.
	await page.getByRole('button', { name: now }).click();
	const table = page.getByRole('dialog', { name: 'Months' }).getByRole('table');
	await expect(table.getByRole('row', { name: `May ${lastYear}` }).getByRole('cell')).toHaveText([
		'8.9',
		'13'
	]);
	await page.keyboard.press('Escape');
});

test('the heatmap narrows to a sport and finds its way back after moving', async ({ page }) => {
	await openEmpty(page);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) },
		{ id: 'b', sport: 'run', lng: 3.62, on: new Date(lastYear, 4, 5, 10) },
		{ id: 'c', lng: 3.64 }
	]);
	await page.reload();
	await expect(page.getByText('13 km of roads')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
	await page.getByRole('button', { name: 'All sports' }).click();
	const sheet = page.getByRole('dialog', { name: 'Sport' });
	await expect(sheet.getByText('No date: 1 activity')).toBeVisible();
	await sheet.getByRole('radio', { name: 'Run' }).check();
	await expect(sheet).toBeHidden();
	await expect(page.getByText('4.4 km of roads')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Run', exact: true })).toBeVisible();

	await expect.poll(() => drawn(page)).toBeGreaterThan(100);
	const before = await drawn(page);
	const map = page.getByRole('application', { name: 'Map of your roads' });
	await map.focus();
	for (let i = 0; i < 6; i++) await page.keyboard.press('-');
	await expect.poll(() => drawn(page)).toBeLessThan(before);
	await page.getByRole('button', { name: 'Back' }).click();
	await expect.poll(() => drawn(page)).toBe(before);
	await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await expect(page.getByRole('button', { name: 'Back' })).toBeVisible();
});

test('activities without any date still draw a map, without a timeline', async ({ page }) => {
	await openEmpty(page);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6 },
		{ id: 'b', lng: 3.62 }
	]);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Your roads' })).toBeVisible();
	await expect(page.getByText('8.9 km of roads')).toBeVisible();
	await expect(page.getByRole('slider')).toHaveCount(0);
	await expect.poll(() => drawn(page)).toBeGreaterThan(500);
});

test('without a drawing worker the months and their numbers still work', async ({ page }) => {
	await openEmpty(page);
	await seedTracks(page, [{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) }]);
	await page.reload();
	await expect(page.getByText('4.4 km of roads')).toBeVisible();
	await page.addInitScript(() => {
		const Real = window.Worker;
		window.Worker = class extends Real {
			constructor(url: string | URL, options?: WorkerOptions) {
				if (String(url).includes('heatmap-grow')) throw new Error('no memory');
				super(url, options);
			}
		};
	});
	await page.reload();
	await expect(page.getByText('The map can’t be drawn')).toBeVisible();
	const months = page.getByRole('slider', { name: 'Month' });
	await months.press('Home');
	await expect(months).toHaveAttribute(
		'aria-valuetext',
		`March ${lastYear}, 4.4 km of roads, 4.4 km new`
	);
});

test('restoring a snapshot brings back the map of its rides', async ({ page }) => {
	await openEmpty(page);
	await seedTracks(page, [{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) }]);
	await page.reload();
	await expect(page.getByText('4.4 km of roads')).toBeVisible();
	await openSettings(page, 'snapshots');
	const snapshots = page.getByRole('dialog', { name: 'Snapshots' });
	await snapshots.getByRole('button', { name: 'Create', exact: true }).click();
	await expect(snapshots.getByRole('status')).toContainText('snapshot saved');
	// Two more streets, a run among them, after the snapshot.
	await seedTracks(page, [
		{ id: 'b', lng: 3.62, on: new Date(lastYear, 3, 10, 10) },
		{ id: 'c', sport: 'run', lng: 3.64, on: new Date(lastYear, 4, 10, 10) }
	]);
	await page.goto('/heatmap');
	await expect(page.getByText('13 km of roads')).toBeVisible();
	await openSettings(page, 'snapshots');
	await snapshots.getByRole('button', { name: 'Restore', exact: true }).click();
	await snapshots.getByLabel('Type RESTORE to confirm').fill('RESTORE');
	await snapshots.getByRole('button', { name: 'Restore now' }).click();
	await expect(snapshots.getByRole('status')).toContainText('Snapshot restored');
	await page.keyboard.press('Escape');
	// Without a reload: the refresh follows from the restore itself.
	await page.getByRole('link', { name: 'Heatmap' }).click();
	await expect(page.getByText('4.4 km of roads')).toBeVisible();
	await page.getByRole('button', { name: 'All sports' }).click();
	const sheet = page.getByRole('dialog', { name: 'Sport' });
	await expect(sheet.getByRole('radio', { name: 'Ride' })).toBeVisible();
	await expect(sheet.getByRole('radio', { name: 'Run' })).toHaveCount(0);
});
