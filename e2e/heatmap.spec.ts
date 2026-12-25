// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { openSettings } from './settings-panel';

/** One scripted street due north, 4.4 km long, ridden at 10 in the morning of a day. */
type Outing = { id: string; sport?: string; lng: number; on?: Date; sidestep?: number };

/**
 * Store saved tracks as a ride or import would; without `on` the track has no date. With a
 * `sidestep` the street jumps that many degrees east and back, every 67 m.
 */
async function seedTracks(page: Page, outings: Outing[]) {
	const rows = outings.map(({ id, sport = 'ride', lng, on, sidestep = 0 }) => ({
		id,
		sport,
		...(on && { startedAt: on.getTime() }),
		points: Array.from({ length: 200 }, (_, i) => ({
			lat: 50.8 + i * 0.0002,
			lng: lng + (Math.floor(i / 3) % 2) * sidestep,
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

test('a tap on a road lists its rides, and Back from one returns to that road', async ({
	page
}) => {
	await openEmpty(page);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) },
		{ id: 'b', lng: 3.6, on: new Date(lastYear, 4, 5, 10) },
		{ id: 'c', sport: 'run', lng: 3.6, on: new Date(lastYear, 5, 5, 10) }
	]);
	await page.evaluate(
		async (at) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction('analysis.recordings', 'readwrite');
				tx.objectStore('analysis.recordings').put({
					id: 'ride-b',
					trackId: 'b',
					sport: 'ride',
					name: 'Evening loop',
					recordedAt: at,
					durationMinutes: 15
				});
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
			db.close();
		},
		new Date(lastYear, 4, 5, 10).getTime()
	);
	await page.reload();
	await expect.poll(() => drawn(page)).toBeGreaterThan(100);
	// The street opens in the middle of the map beside the words.
	const map = page.getByRole('application', { name: 'Map of your roads' });
	const box = (await map.boundingBox())!;
	const street = { x: (Math.min(380, box.width * 0.3) + box.width - 32) / 2, y: box.height / 2 };
	const road = page.getByRole('dialog', { name: 'On this road' });
	await map.click({ position: street });
	const rows = road.getByRole('link');
	await expect(rows).toHaveCount(3);
	await expect(rows.nth(0)).toContainText('Run');
	await expect(rows.nth(1)).toContainText('Evening loop');
	await expect(road.getByText('3 activities')).toBeVisible();
	await rows.nth(1).click();
	await expect(page).toHaveURL(/\/activity\/ride-b$/);
	await page.goBack();
	await expect(rows).toHaveCount(3);
	await page.keyboard.press('Escape');
	await expect(road).toBeHidden();

	// Beside every road there is nothing; in the first month only its own ride.
	await map.click({ position: { x: street.x + 200, y: street.y } });
	await expect(road.getByText('No activities here')).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('slider').press('Home');
	await map.click({ position: street });
	await expect(rows).toHaveCount(1);
	await page.keyboard.press('Escape');

	// The keyboard asks about the middle of the map.
	await map.focus();
	await page.keyboard.press('Enter');
	await expect(road).toBeVisible();
});

/** How many pixels wide the drawn roads are, from the most western to the most eastern one. */
async function spread(page: Page) {
	const photo = await page.locator('.map').screenshot({
		// The focus ring runs along all four sides.
		style: '.tools, .says { visibility: hidden !important } .map { outline: 0 !important }'
	});
	return page.evaluate(
		async (bytes) => {
			const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
			const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
			pen.drawImage(image, 0, 0);
			const { data } = pen.getImageData(0, 0, image.width, image.height);
			let [west, east] = [image.width, -1];
			// The outer rows can hold a sliver of what lies above and below the map.
			const row = image.width * 4;
			for (let i = row; i < data.length - row; i += 4) {
				if (data[i + 1] <= 90) continue;
				const x = (i / 4) % image.width;
				west = Math.min(west, x);
				east = Math.max(east, x);
			}
			return Math.max(0, east - west + 1);
		},
		[...photo]
	);
}

/** Change one heatmap store behind the app's back, and say how many rows it has then. */
const storeRows = (page: Page, store: string, change?: 'add old row' | 'drop street detail') =>
	page.evaluate(
		async ([name, what]) => {
			const db = await new Promise<IDBDatabase>((resolve, reject) => {
				const open = indexedDB.open('tmw');
				open.onsuccess = () => resolve(open.result);
				open.onerror = () => reject(open.error);
			});
			const count = await new Promise<number>((resolve, reject) => {
				const tx = db.transaction(name!, 'readwrite');
				const rows = tx.objectStore(name!);
				if (what === 'add old row') rows.put({ id: 'ride:old', sport: 'ride' });
				if (what === 'drop street detail')
					rows.delete(IDBKeyRange.bound('detail:', 'detail:\uffff'));
				const counted = rows.count();
				tx.oncomplete = () => resolve(counted.result);
				tx.onerror = () => reject(tx.error);
			});
			db.close();
			return count;
		},
		[store, change] as const
	);

test('zoomed in, the roads follow the street, and coarser where that detail is gone', async ({
	page
}) => {
	// A narrow map opens with the road across its middle, so zooming in stays on it.
	await page.setViewportSize({ width: 360, height: 800 });
	await openEmpty(page);
	// 14 m aside: less than the overview keeps, much more than the street detail does.
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10), sidestep: 0.0002 }
	]);
	// What an earlier version left behind is cleaned up at the start.
	expect(await storeRows(page, 'analysis.heatmapLines', 'add old row')).toBe(1);
	await page.reload();
	await expect(page.getByText(/km of roads/)).toBeVisible();
	await expect.poll(() => storeRows(page, 'analysis.heatmapLines')).toBe(0);

	const zoomIn = async () => {
		await page.getByRole('application', { name: 'Map of your roads' }).focus();
		for (let i = 0; i < 10; i++) await page.keyboard.press('+');
	};
	await zoomIn();
	// At the closest zoom 14 m is some 37 px, and the road itself about 16.
	await expect.poll(() => spread(page)).toBeGreaterThan(40);
	expect(await spread(page)).toBeLessThan(70);
	const overviews = await storeRows(page, 'analysis.heatmapMaps', 'drop street detail');
	expect(overviews).toBeGreaterThan(0);
	await page.reload();
	await expect(page.getByText(/km of roads/)).toBeVisible();
	await zoomIn();
	await expect.poll(() => spread(page)).toBeLessThan(30);
	expect(await spread(page)).toBeGreaterThan(5);
	await expect(page.getByText(/Streets show less exactly/)).toHaveCount(0);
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

test('recalculating prepares the map of every sport again', async ({ page }) => {
	await openEmpty(page);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) },
		{ id: 'b', sport: 'run', lng: 3.62, on: new Date(lastYear, 4, 5, 10) }
	]);
	await openSettings(page, 'analysis');
	const recalculate = page.getByRole('region', { name: 'Recalculate' });
	await recalculate.getByLabel('Load and power').uncheck();
	await recalculate.getByLabel('Heatmap').check();
	await recalculate.getByRole('button', { name: 'Recalculate' }).click();
	await expect(recalculate.getByRole('status')).toContainText('The heatmap is rebuilt');
	// Without a reload, which would prepare them as well.
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Heatmap' }).click();
	await expect(page.getByText('8.9 km of roads')).toBeVisible();
	await page.getByRole('button', { name: 'All sports' }).click();
	const sheet = page.getByRole('dialog', { name: 'Sport' });
	await expect(sheet.getByRole('radio', { name: 'Ride' })).toBeVisible();
	await expect(sheet.getByRole('radio', { name: 'Run' })).toBeVisible();
});

/** One white pixel stands in for every OpenStreetMap tile: no real network. */
const WHITE_TILE = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4//8/AAX+Av4N70a4AAAAAElFTkSuQmCC',
	'base64'
);
/** The share of the map that shows a white tile in night colours, `--heatmap-night-ground`. */
async function tiled(page: Page) {
	const photo = await page.locator('.map').screenshot({
		style: '.tools, .says, .credit { visibility: hidden !important }'
	});
	return page.evaluate(
		async (bytes) => {
			const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
			const pen = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
			pen.drawImage(image, 0, 0);
			const { data } = pen.getImageData(0, 0, image.width, image.height);
			let count = 0;
			for (let i = 0; i < data.length; i += 4)
				if (data[i] === 32 && data[i + 1] === 18 && data[i + 2] === 47) count++;
			return count / (data.length / 4);
		},
		[...photo]
	);
}

test('OpenStreetMap lies under the roads only after the opt-in, and the land when it fails', async ({
	page
}) => {
	const requested: string[] = [];
	let hostUp = true;
	await page.context().route('https://tile.openstreetmap.org/**', (route) => {
		requested.push(route.request().url());
		if (!hostUp) return route.abort('internetdisconnected');
		return route.fulfill({
			contentType: 'image/png',
			body: WHITE_TILE,
			headers: { 'access-control-allow-origin': '*' }
		});
	});
	const map = page.getByRole('application', { name: 'Map of your roads' });
	const credit = page.getByRole('link', { name: '© OpenStreetMap contributors' });
	const choose = async (on: boolean) => {
		await openSettings(page, 'map');
		await page.getByLabel('OpenStreetMap tiles').setChecked(on);
		await expect(page.getByText(on ? 'Tiles on' : 'Tiles off')).toBeVisible();
		await page.goto('/heatmap');
	};

	// Off, the default: the drawn land, no credit and no request.
	await openEmpty(page);
	await seedTracks(page, [
		{ id: 'a', lng: 3.6, on: new Date(lastYear, 2, 10, 10) },
		{ id: 'b', lng: 3.62, on: new Date(lastYear, 4, 10, 10) }
	]);
	await page.reload();
	await expect(page.getByText('8.9 km of roads')).toBeVisible();
	await expect.poll(() => drawn(page)).toBeGreaterThan(500);
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await page.waitForTimeout(400);
	expect(requested).toEqual([]);
	expect(await tiled(page)).toBe(0);
	await expect(credit).toHaveCount(0);

	// On: the darkened map fills the picture, the roads stay on top, and it is credited.
	await choose(true);
	await expect.poll(() => tiled(page)).toBeGreaterThan(0.9);
	expect(await drawn(page)).toBeGreaterThan(500);
	await expect(credit).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
	await expect(page.getByText('Tiles unavailable')).toHaveCount(0);
	for (const url of requested)
		expect(url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);

	// Playing through the months stays on the same map and asks for nothing.
	const before = requested.length;
	await page.getByRole('slider', { name: 'Month' }).press('Home');
	await page.getByRole('button', { name: 'Play' }).click();
	await expect(page.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 12_000 });
	expect(requested).toHaveLength(before);

	// The host goes away: tiles that are there stay, and elsewhere the land shows and says so.
	hostUp = false;
	await map.focus();
	await page.keyboard.press('-');
	await page.keyboard.press('-');
	await expect(page.getByText('Tiles unavailable')).toBeVisible();
	expect(await drawn(page)).toBeGreaterThan(100);
	// It is back: the same view fills up without a reload.
	hostUp = true;
	await page.evaluate(() => dispatchEvent(new Event('online')));
	await expect.poll(() => tiled(page)).toBeGreaterThan(0.9);
	await expect(page.getByText('Tiles unavailable')).toHaveCount(0);

	// Off again: nothing is asked for any more.
	await choose(false);
	requested.length = 0;
	await expect.poll(() => drawn(page)).toBeGreaterThan(500);
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await page.waitForTimeout(400);
	expect(requested).toEqual([]);
	await expect(credit).toHaveCount(0);
});

test('without rides nobody is asked for a map', async ({ page }) => {
	const requested: string[] = [];
	await page.context().route('https://tile.openstreetmap.org/**', (route) => {
		requested.push(route.request().url());
		return route.abort();
	});
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').check();
	await expect(page.getByText('Tiles on')).toBeVisible();
	await openEmpty(page);
	await page.waitForTimeout(400);
	expect(requested).toEqual([]);
	await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveCount(0);
});
