// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { discardRide, startRide, useSimulator } from './ride';

/** Seed saved tracks plus optional separate per-recording samples after the app opened tmw. */
async function seedClimbRides(
	page: Page,
	rides: readonly {
		id: string;
		recordingId: string;
		startAt: number;
		power: number;
		/** Another hill than the 5 km at 6% on the meridian. */
		hill?: { lng: number; lengthM: number; grade: number };
	}[]
) {
	await page.evaluate(async (seed) => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		for (const ride of seed) {
			const { lng, lengthM, grade } = ride.hill ?? { lng: 0, lengthM: 5000, grade: 6 };
			const points = Array.from({ length: 561 }, (_, i) => {
				const distanceM = i * 10;
				return {
					lat: distanceM / ((Math.PI * 6_371_000) / 180),
					lng,
					at: ride.startAt + i * 1000,
					elevation:
						distanceM <= 300 ? 100 : 100 + (Math.min(distanceM - 300, lengthM) * grade) / 100,
					accuracy: 5,
					speedMps: 10,
					paused: false,
					grade: distanceM > 300 && distanceM <= 300 + lengthM ? grade : 0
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

test('climbs analyzed after the page opened take the map to them', async ({ page }) => {
	await page.goto('/climbs');
	await expect(page.getByRole('heading', { name: 'Everywhere' })).toBeVisible();
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	let start = () => {};
	const opened = new Promise<void>((resolve) => (start = resolve));
	await page.route(/\/terrain\.worker/, async (route) => {
		await opened;
		await route.continue();
	});
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Everywhere' })).toBeVisible();
	start();
	await expect(page.getByRole('heading', { name: '1 climb here' })).toBeVisible({
		timeout: 30_000
	});
});

test('overview, detail, second ride history and 360 px layout', async ({ page }) => {
	test.setTimeout(90000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	await page.reload();

	// The page opens on the one climb there is, although it lies outside every area.
	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
	await expect(page.getByRole('heading', { name: '1 climb here' })).toBeVisible({
		timeout: 30_000
	});
	await expect(rows).toHaveCount(1);
	await expect(rows).toContainText('Unnamed climb');
	await expect(rows).toContainText('4.9 km, 6.0%');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await rows.click();
	await page.getByRole('dialog').getByRole('link', { name: 'All numbers' }).click();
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
		page.getByRole('group', { name: 'Map of the climb, its start and its top' })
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
	// The detail counts every ascent of the group.
	await expect(
		page
			.locator('dl > div', { has: page.getByText('Times climbed', { exact: true }) })
			.locator('dd')
	).toHaveText('2');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);

	await page.context().setOffline(true);
	// The dev runner cannot register dev-sw.js over this test origin. Verify the already
	// loaded profile/map/IndexedDB route stays usable without network while PWA reload is
	// covered separately against the production build.
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();
	await expect(page.locator('.profile canvas')).toBeVisible();
	await expect(
		page.getByRole('group', { name: 'Map of the climb, its start and its top' })
	).toBeVisible();
	await page.context().setOffline(false);

	// The second ride up the same hill grouped with the first: one overview entry, not two.
	await page.goto('/climbs');
	await expect(rows).toHaveCount(1, { timeout: 30000 });
	await rows.click();
	await expect(page.getByRole('dialog').getByRole('listitem')).toHaveCount(2);
});

test('the list holds only climbs of one’s own, in the chosen order', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	const long = { recordingId: 'recording-a', power: 200 };
	const steep = { lng: 0.05, lengthM: 2500, grade: 9 };
	await seedClimbRides(page, [
		{ ...long, id: 'climb-ride-a', startAt: 1_700_000_000_000 },
		{ ...long, id: 'climb-ride-b', recordingId: 'recording-b', startAt: 1_700_100_000_000 },
		{
			id: 'climb-ride-c',
			recordingId: 'recording-c',
			startAt: 1_700_200_000_000,
			power: 220,
			hill: steep
		}
	]);
	await page.reload();
	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('listitem');
	await expect(rows).toHaveCount(2, { timeout: 30_000 });
	await page.getByRole('button', { name: 'Everywhere' }).click();
	// The map holds thousands, the list still the two.
	await expect(page.getByText(/^2 of \d,[\d]+ ridden$/)).toBeVisible();
	await expect(rows).toHaveCount(2);
	const order = page
		.getByRole('region', { name: 'Climbs on the map' })
		.getByRole('combobox', { name: 'Order' });
	await expect(order).toHaveValue('often');
	await expect(rows.first()).toContainText('4.9 km');
	await order.selectOption('Steepest');
	await expect(rows.last()).toContainText('4.9 km');
	// A place without climbs of one's own has an empty list; the order stays for the next.
	await page.getByRole('button', { name: 'Ardennes', exact: true }).click();
	await expect(rows).toHaveCount(0);
	await expect(order).toHaveCount(0);
	await page.getByRole('button', { name: 'Everywhere' }).click();
	await expect(order).toHaveValue('steep');
});

test('Start on a climb rides it on the trainer, and Back returns to the open climb', async ({
	page
}) => {
	test.setTimeout(60000);
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	await page.reload();
	const rows = page.getByRole('list', { name: 'Climbs on the map' }).getByRole('button');
	await expect(rows).toHaveCount(1, { timeout: 30_000 });
	await rows.click();
	const sheet = page.getByRole('dialog', { name: 'Unnamed climb' });
	await sheet.getByRole('button', { name: 'Start', exact: true }).click();

	await expect(page).toHaveURL(/\/player$/);
	await useSimulator(page);
	await startRide(page, 'Climb 1');
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
	await discardRide(page);
	await expect(page.getByRole('button', { name: 'Start Climb 1' })).toBeVisible();
	await page.goBack();
	await expect(sheet).toBeVisible();

	// The climb's own page has the same button.
	await sheet.getByRole('link', { name: 'All numbers' }).click();
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Start Climb 1' })).toBeVisible();
});

test('climb route lazy chunks stay under the 200 KB gzip slice check', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	const bodies: Buffer[] = [];
	/** The catalog's own files: data, not code. The dev server may unpack them on the way. */
	const data: Buffer[] = [];
	page.on('response', async (response) => {
		const url = response.url();
		if (url.includes('climbs') || url.includes('leaflet')) {
			try {
				const body = await response.body();
				(url.endsWith('.json.gz') ? data : bodies).push(body);
			} catch {
				// Dev may release the response after the navigation; nothing leaves the browser.
			}
		}
	});
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await page.waitForLoadState('networkidle');

	const gzip = await import('node:zlib').then((z) => z.gzipSync);
	const packed = (list: Buffer[]) => list.reduce((sum, body) => sum + gzip(body).length, 0);
	expect(packed(bodies)).toBeLessThan(200_000);
	expect(packed(data)).toBeLessThan(750_000);
});

test('places, search and one climb: Back undoes one step at a time', async ({ page }) => {
	test.setTimeout(60000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	const title = page.getByRole('region', { name: 'Climbs on the map' }).getByRole('heading');
	await page.getByRole('button', { name: 'More places' }).click();
	await page
		.getByRole('dialog', { name: 'Places' })
		.getByRole('button', { name: /Mallorca/ })
		.click();
	await expect(title).toHaveText('Mallorca');
	const place = page.getByRole('button', { name: 'Mallorca' });
	await expect(place).toHaveAttribute('aria-pressed', 'true');

	// Moving the map lets go of the place; the list then says what is in view.
	await page.getByRole('button', { name: 'Zoom out' }).click();
	await expect(place).toHaveAttribute('aria-pressed', 'false');
	await expect(title).toHaveText(/climbs? here$/);

	// The list holds only climbs of one's own; the map still counts the others.
	await expect(
		page.getByRole('list', { name: 'Climbs on the map' }).getByRole('listitem')
	).toHaveCount(0);

	await page.getByRole('button', { name: 'Search climbs' }).click();
	const all = page.getByRole('dialog', { name: 'All climbs' });
	await all.getByRole('searchbox').fill('sa calobra');
	await expect(all.getByRole('listitem')).toHaveCount(1);
	await all.getByRole('searchbox').fill('no such hill');
	await expect(all.getByRole('status')).toHaveText('No climb called “no such hill”');
	await all.getByRole('searchbox').fill('bedoin');
	await all.getByRole('button', { name: /Mont Ventoux/ }).click();
	const climb = page.getByRole('dialog', { name: 'Mont Ventoux' });
	await expect(climb).toContainText('from Bédoin');
	await expect(page).toHaveURL(/\/climbs$/);

	await page.goBack();
	await expect(climb).toHaveCount(0);
	await expect(all.getByRole('searchbox')).toHaveValue('bedoin');
	await page.keyboard.press('Escape');
	await expect(all).toHaveCount(0);
	await expect(page).toHaveURL(/\/climbs$/);
});

test('a climb never ridden can be started when its heights are known', async ({ page }) => {
	await page.goto('/climbs');
	await page.getByRole('button', { name: 'Search climbs' }).click();
	const all = page.getByRole('dialog', { name: 'All climbs' });
	const start = page.getByRole('button', { name: 'Start', exact: true });
	// The measured heights of this climb are over a quarter off its published gain, so they were refused.
	await all.getByRole('searchbox').fill('muziekberg');
	await all.getByRole('button', { name: /Muziekberg/ }).click();
	const unknown = page.getByRole('dialog', { name: 'Muziekberg' });
	await expect(unknown.getByRole('button', { name: 'Want to ride' })).toBeVisible();
	await expect(unknown.getByText('Steepest')).toBeVisible();
	await expect(start).toHaveCount(0);
	await page.goBack();

	await all.getByRole('searchbox').fill('bedoin');
	await all.getByRole('button', { name: /Mont Ventoux/ }).click();
	await start.click();
	await expect(
		page.getByRole('button', { name: /^Start Mont Ventoux, from B.doin$/ })
	).toBeVisible();
	await useSimulator(page);
	await startRide(page, 'Mont Ventoux');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await discardRide(page);
});

test('a climb you want to ride stays on the list and comes first', async ({ page }) => {
	test.setTimeout(60000);
	await page.goto('/climbs');
	await page.getByRole('button', { name: 'Search climbs' }).click();
	const all = page.getByRole('dialog', { name: 'All climbs' });
	const rows = all.getByRole('listitem');
	const openVentoux = async () => {
		await all.getByRole('searchbox').fill('bedoin');
		await all.getByRole('button', { name: /Mont Ventoux/ }).click();
	};
	const climb = page.getByRole('dialog', { name: 'Mont Ventoux' });
	const wish = climb.getByRole('button', { name: /^(Want to ride|On your list)$/ });

	await openVentoux();
	await expect(wish).toHaveText('Want to ride');
	await expect(wish).toHaveAttribute('aria-pressed', 'false');

	// A write that fails says so and does not look saved.
	await page.evaluate(() => {
		const put = IDBObjectStore.prototype.put;
		IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
			if (this.name === 'analysis.wishes') {
				IDBObjectStore.prototype.put = put;
				throw new DOMException('Full', 'QuotaExceededError');
			}
			return put.apply(this, args);
		};
	});
	await wish.click();
	await expect(climb.getByRole('alert')).toContainText('Putting the climb on your list failed');
	await expect(wish).toHaveAttribute('aria-pressed', 'false');

	await wish.click();
	await expect(wish).toHaveText('On your list');
	await expect(wish).toHaveAttribute('aria-pressed', 'true');
	await expect(wish).toBeFocused();
	await expect(climb.getByRole('alert')).toHaveCount(0);

	await page.reload();
	await page.getByRole('button', { name: 'Search climbs' }).click();
	await all.getByRole('button', { name: 'To ride' }).click();
	await all.getByRole('combobox').selectOption('name');
	await expect(rows.first()).toContainText('Mont Ventoux');
	await expect(rows.first().getByRole('img', { name: 'On your list' })).toBeVisible();
	await expect(rows.nth(1)).not.toContainText('Mont Ventoux');

	await openVentoux();
	await wish.click();
	await expect(wish).toHaveText('Want to ride');
	await page.goBack();
	await all.getByRole('button', { name: 'To ride' }).click();
	await expect(rows.first()).not.toContainText('Mont Ventoux');
});

test('a climb opens before the rides over it have been read', async ({ page }) => {
	test.setTimeout(60000);
	// Reading the seconds of a ride takes as long as this test wants.
	await page.addInitScript(() => {
		const read = IDBObjectStore.prototype.get;
		const waiting: (() => void)[] = [];
		Object.assign(window, { letGo: () => waiting.splice(0).forEach((go) => go()) });
		IDBObjectStore.prototype.get = function (key) {
			const request = read.call(this, key);
			if (this.name !== 'analysis.samples' || !location.pathname.startsWith('/climbs/'))
				return request;
			const listen = request.addEventListener.bind(request) as typeof request.addEventListener;
			request.addEventListener = ((
				type: string,
				listener: EventListener,
				options?: AddEventListenerOptions
			) =>
				listen(
					type,
					type === 'success'
						? (event) => void waiting.push(() => listener.call(request, event))
						: listener,
					options
				)) as typeof request.addEventListener;
			return request;
		};
	});
	await page.goto('/climbs');
	await expect(page.getByText(/^0 of [\d,]+ ridden$/)).toBeVisible();
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	await page.reload();
	await page
		.getByRole('list', { name: 'Climbs on the map' })
		.getByRole('button')
		.click({ timeout: 30_000 });
	await page.getByRole('dialog').getByRole('link', { name: 'All numbers' }).click();
	await expect(page.getByRole('heading', { name: 'Climb 1' })).toBeVisible();
	const attempts = page.getByRole('table', { name: 'Climb attempts, newest first' });
	await expect(attempts).toHaveCount(0);
	await expect(async () => {
		await page.evaluate(() => (window as unknown as { letGo(): void }).letGo());
		await expect(attempts).toBeVisible({ timeout: 500 });
	}).toPass();
});

test('a wish saved while the climbs are read again is not lost', async ({ page }) => {
	test.setTimeout(60000);
	// The next reading of the climbs waits with its answer, which is from before the wish.
	await page.addInitScript(() => {
		const read = IDBObjectStore.prototype.getAll;
		const held = { on: false, waiting: [] as (() => void)[] };
		Object.assign(window, { held });
		IDBObjectStore.prototype.getAll = function (...input) {
			const request = read.apply(this, input);
			if (this.name !== 'analysis.wishes' || !held.on) return request;
			held.on = false;
			const listen = request.addEventListener.bind(request) as typeof request.addEventListener;
			request.addEventListener = ((
				type: string,
				listener: EventListener,
				options?: AddEventListenerOptions
			) =>
				listen(
					type,
					type === 'success'
						? (event) => void held.waiting.push(() => listener.call(request, event))
						: listener,
					options
				)) as typeof request.addEventListener;
			return request;
		};
	});
	type Held = { held: { on: boolean; waiting: (() => void)[] } };
	await page.goto('/climbs');
	await page.getByRole('button', { name: 'Search climbs' }).click();
	const all = page.getByRole('dialog', { name: 'All climbs' });
	await all.getByRole('searchbox').fill('bedoin');
	await all.getByRole('button', { name: /Mont Ventoux/ }).click();
	const climb = page.getByRole('dialog', { name: 'Mont Ventoux' });

	// A ride analysed in the background makes the page read its climbs again.
	await page.evaluate(() => ((window as unknown as Held).held.on = true));
	await seedClimbRides(page, [
		{ id: 'climb-ride-a', recordingId: 'recording-a', startAt: 1_700_000_000_000, power: 200 }
	]);
	await page.evaluate(async () => {
		const path = '/src/lib/composition.ts';
		const { bus } = (await import(path)) as {
			bus: { emit(name: string, payload: unknown): void };
		};
		bus.emit('AnalysisQueueDrained', { analyzed: 1 });
	});
	const waiting = () => page.evaluate(() => (window as unknown as Held).held.waiting.length);
	await expect.poll(waiting).toBe(1);
	await climb.getByRole('button', { name: 'Want to ride' }).click();
	const listed = climb.getByRole('button', { name: 'On your list' });
	await expect(listed).toBeVisible();
	await page.evaluate(() => (window as unknown as Held).held.waiting.forEach((go) => go()));
	await page.waitForTimeout(1000);
	await expect(listed).toHaveAttribute('aria-pressed', 'true');
});

test('the list keeps its place after a wish', async ({ page }) => {
	test.setTimeout(60000);
	await page.goto('/climbs');
	await page.getByRole('button', { name: 'Search climbs' }).click();
	const all = page.getByRole('dialog', { name: 'All climbs' });
	const rows = all.getByRole('listitem').getByRole('button');
	await expect(rows.first()).toBeVisible();
	// More rows come as the end comes near; go well past the first screenful.
	await expect(async () => {
		await rows.last().scrollIntoViewIfNeeded();
		expect(await rows.count()).toBeGreaterThan(40);
	}).toPass();
	const row = rows.nth(35);
	const name = (await row.locator('strong').textContent())!;
	await row.scrollIntoViewIfNeeded();
	const place = (await row.boundingBox())!.y;
	await row.click();
	const climb = page.getByRole('dialog', { name, exact: true });
	await climb.getByRole('button', { name: 'Want to ride' }).click();
	await expect(climb.getByRole('button', { name: 'On your list' })).toBeVisible();
	await page.goBack();
	await expect(climb).toHaveCount(0);
	expect(await rows.count()).toBeGreaterThan(40);
	expect(Math.abs((await row.boundingBox())!.y - place)).toBeLessThan(5);
});
