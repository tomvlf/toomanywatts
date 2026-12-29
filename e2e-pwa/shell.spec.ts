// SPDX-License-Identifier: Apache-2.0
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { AddressInfo } from 'node:net';
import { test, expect } from '@playwright/test';
import { openSettings } from '../e2e/settings-panel';
import { closeOptions, openOptions } from '../e2e/ride';
test('installable shell stays private and usable offline', async ({ page, context, baseURL }) => {
	const outside: string[] = [];
	context.on('request', (request) => {
		if (new URL(request.url()).origin !== baseURL) outside.push(request.url());
	});
	// Home is the overview dashboard; the workouts live on /library.
	await page.goto('/library');
	const workouts = page.getByRole('region', { name: 'Workouts', exact: true });
	await expect(workouts.getByRole('button', { name: 'Start' })).toBeVisible();
	const cdp = await context.newCDPSession(page);
	expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([]);
	const manifest = await page.evaluate(
		async () => await (await fetch('/manifest.webmanifest')).json()
	);
	expect(manifest).toMatchObject({
		name: 'Too Many Watts',
		display: 'standalone',
		start_url: '/',
		scope: '/'
	});
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.evaluate(() => {
		const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
			prompt: async () => {
				document.documentElement.dataset.prompted = 'yes';
			}
		});
		window.dispatchEvent(event);
	});
	await page.getByRole('button', { name: 'Install app' }).click();
	await expect(page.locator('html')).toHaveAttribute('data-prompted', 'yes');
	const bytes = await page.evaluate(async () => {
		let size = 0;
		for (const key of await caches.keys()) {
			const cache = await caches.open(key);
			for (const request of await cache.keys()) {
				const url = new URL(request.url);
				if (
					url.origin !== location.origin ||
					!/^\/($|privacy$|licenses\.txt$|_app\/immutable\/|icons\/|bootstrap-|manifest.webmanifest|workouts\/[a-z0-9]+\.json\.gz$|climbs\/(manifest\.json|([a-z]{2}|(map|ground)-[0-9a-f]{8})\.json\.gz)$)/.test(
						url.pathname
					)
				)
					throw Error(request.url);
				size += (await (await cache.match(request))!.arrayBuffer()).byteLength;
			}
		}
		return size;
	});
	expect(bytes).toBeGreaterThan(0);
	await context.setOffline(true);
	await page.reload();
	await workouts.getByRole('listitem').first().getByRole('link').click();
	await expect(page).toHaveURL(/\/workout\/[^/]+$/);
	const steps = page.getByRole('main').locator('.structure li').first();
	await expect(steps).toBeVisible();
	await page.reload();
	await expect(steps).toBeVisible();
	expect(outside).toEqual([]);
});
test('named-climb packs stay available after they were fetched online', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.goto('/climbs');
	const count = page.getByText(/^0 of [\d,]+ ridden$/);
	await expect(count).toBeVisible();
	const online = await count.textContent();
	await context.setOffline(true);
	await page.reload();
	await expect(count).toHaveText(online ?? '');
});
test('cockpit stays within the 50 ms steady-state task budget', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByText('Ride cockpit')).toBeVisible();
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	const durations = await page.evaluate(async () => {
		const tasks: number[] = [];
		const observer = new PerformanceObserver((list) =>
			tasks.push(...list.getEntries().map((entry) => entry.duration))
		);
		observer.observe({ entryTypes: ['longtask'] });
		await new Promise((resolve) => setTimeout(resolve, 1500));
		observer.disconnect();
		return tasks;
	});
	expect(Math.max(0, ...durations)).toBeLessThanOrEqual(50);
});
test('update requires an explicit action outside the cockpit', async ({ page }) => {
	await page.addInitScript(() => {
		const worker = new EventTarget();
		Object.assign(worker, {
			state: 'installed',
			postMessage: () => {
				document.title = 'Applied';
			}
		});
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: worker })
		});
	});
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await expect(page.getByText('Apply update')).toHaveCount(0);
	await page.getByRole('link', { name: 'Home', exact: true }).click();
	await page.getByText('Apply update').click();
	await expect(page).toHaveTitle('Applied');
});

test('a refused update says to close the cockpit and never reloads the tab later', async ({
	page
}) => {
	await page.addInitScript(() => {
		// The waiting version refuses, as it does while a cockpit tab is open.
		const worker = Object.assign(new EventTarget(), {
			state: 'installed',
			postMessage: () =>
				navigator.serviceWorker.dispatchEvent(
					new MessageEvent('message', { data: { type: 'UPDATE_REFUSED' } })
				)
		});
		Object.defineProperty(navigator.serviceWorker, 'register', {
			value: async () => Object.assign(new EventTarget(), { waiting: worker })
		});
	});
	await page.goto('/workouts');
	await page.evaluate(() => ((window as Window & { stayed?: boolean }).stayed = true));
	await page.getByRole('button', { name: 'Apply update' }).click();
	await expect(page.getByText('Close the ride cockpit to update.')).toBeVisible();
	await expect(page.getByText(/Offline support unavailable/)).toHaveCount(0);
	// Another tab applying the update later must not reload this one under the athlete.
	await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new Event('controllerchange')));
	await page.waitForTimeout(500);
	expect(await page.evaluate(() => (window as Window & { stayed?: boolean }).stayed)).toBe(true);
});

test('the service worker refuses to update while a cockpit tab is open, and says so', async ({
	page,
	context
}) => {
	await page.goto('/workouts');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	const cockpit = await context.newPage();
	await cockpit.goto('/player');
	await expect(cockpit.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	// Ask the worker to take over, as Apply update asks a waiting version.
	await page.evaluate(() =>
		navigator.serviceWorker.controller?.postMessage({ type: 'SKIP_WAITING' })
	);
	await expect(page.getByText('Close the ride cockpit to update.')).toBeVisible();
	await expect(page.getByText(/Offline support unavailable/)).toHaveCount(0);
});

test('a tab left on an older version asks for a reload and loads its next page whole', async ({
	page
}) => {
	// Note when the shell starts listening for a new controller, so the takeover below is heard.
	await page.addInitScript(() => {
		const container = navigator.serviceWorker;
		const add = container.addEventListener.bind(container);
		container.addEventListener = (...args: Parameters<typeof add>) => {
			if (args[0] === 'controllerchange')
				(window as Window & { listening?: boolean }).listening = true;
			add(...args);
		};
	});
	await page.goto('/workouts');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	// The first install taking control is not an update.
	await expect(page.getByText(/Updated in another tab/)).toHaveCount(0);
	// A tab opened under the worker, then another tab's update takes over.
	await page.reload();
	await page.waitForFunction(
		() =>
			navigator.serviceWorker.controller?.state === 'activated' &&
			(window as Window & { listening?: boolean }).listening === true
	);
	await page.evaluate(() => {
		(window as Window & { older?: boolean }).older = true;
		navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
	});
	await expect(page.getByText(/Updated in another tab/)).toBeVisible();
	// Its route code may be gone from the device, so the next page loads whole.
	await page.getByRole('link', { name: 'Calendar' }).first().click();
	await expect(page).toHaveURL(/\/calendar/);
	// The page's h1 is the month now (or the empty state's), no longer the word "Calendar".
	await expect(page.locator('main h1')).not.toHaveText('Calendar');
	expect(await page.evaluate(() => (window as Window & { older?: boolean }).older)).toBeUndefined();
	await expect(page.getByText(/Updated in another tab/)).toHaveCount(0);
});

test('an unknown address says so and never reloads for a newer version', async ({
	page,
	request
}) => {
	await page.goto('/workouts');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.goto('/no-such-page');
	await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
	// With this file an installed older version reloads such an address for ever (finalize.mjs).
	expect(await (await request.get('/_app/version.json')).text()).not.toContain('"version"');
});

test('the heatmap keeps serving its stored roads offline', async ({ page, context }) => {
	await page.goto('/heatmap');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	// Honest empty state before any track exists.
	await expect(page.getByText('Every ride lights up a road')).toBeVisible();
	// Seed two scripted rides straight into the shared local database as legacy rows.
	await page.evaluate(async () => {
		const ride = (lng: number) =>
			Array.from({ length: 200 }, (_, i) => ({
				lat: i * 0.0002,
				lng,
				at: 1_700_000_000_000 + i * 1000,
				elevation: null,
				accuracy: null,
				speedMps: null,
				paused: false,
				grade: null
			}));
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		for (const row of [
			{ id: 'heat-a', sport: 'ride', points: ride(0) },
			{ id: 'heat-b', sport: 'ride', points: ride(0.01) }
		]) {
			await new Promise<void>((resolve, reject) => {
				const tx = db.transaction('outdoor.tracks', 'readwrite');
				tx.objectStore('outdoor.tracks').put(row);
				tx.oncomplete = () => resolve();
				tx.onerror = () => reject(tx.error);
			});
		}
		db.close();
	});
	// Seeded straight into storage, so no import event refreshed the cache: the heatmap
	// recalculation in Settings drops it, and the next visit builds it again.
	await openSettings(page, 'analysis');
	const recalculate = page.getByRole('region', { name: 'Recalculate' });
	await recalculate.getByLabel('Load and power').uncheck();
	await recalculate.getByLabel('Heatmap').check();
	await recalculate.getByRole('button', { name: 'Recalculate' }).click();
	await expect(recalculate.getByRole('status')).toContainText('The heatmap is rebuilt');
	await page.goto('/heatmap');
	await expect(page.getByText('8.9 km of roads')).toBeVisible();
	await expect(page.locator('canvas.lines')).toBeVisible();
	// Fully offline, the page reloads from the precached app and the stored overview.
	await context.setOffline(true);
	await page.reload();
	await expect(page.getByText('8.9 km of roads')).toBeVisible();
	await expect(page.locator('canvas.lines')).toBeVisible();
	await expect(page.getByText('Every ride lights up a road')).toHaveCount(0);
});

test('the calibrated library works offline without having been opened online', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	// The library index and chunks arrive with the install precache, not from a page visit.
	const precached = await page.evaluate(async () => {
		const urls: string[] = [];
		for (const key of await caches.keys())
			for (const request of await (await caches.open(key)).keys())
				if (new URL(request.url).pathname.startsWith('/workouts/')) urls.push(request.url);
		return urls;
	});
	expect(precached.some((url) => url.includes('/workouts/index.json.gz'))).toBe(true);

	await context.setOffline(true);
	await page.goto('/library');
	const workouts = page.getByRole('region', { name: 'Workouts', exact: true });
	await expect(workouts.getByRole('link').first()).toHaveAccessibleName(
		/, [\w ]+, (\d+ min|\d h.*), \d+ load$/
	);
	const first = workouts.getByRole('listitem').first().getByRole('link');
	await expect(first).toHaveAccessibleName(/(\d+ min|\d h.*)$/);
	// A category chunk also loads offline: the detail page shows the workout and its steps.
	await first.click();
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	// The reference-style structure keeps readable duration/target text; no raw floats leak in.
	const firstStep = page.getByRole('main').locator('.structure li').first();
	await expect(firstStep).toContainText(/\d+:\d{2}/);
	await expect(firstStep).toContainText(/%|W|bpm|min\/km/);
	await expect(page.getByRole('main')).not.toContainText(/\d\.\d{4,}/);
});

test('a running simulated workout stays within the 50 ms task budget', async ({ page }) => {
	await page.goto('/workout/library:sweet_spot_3x12min-3min_90pct_60min');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await page.getByRole('button', { name: 'Start', exact: true }).click();
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await page.getByLabel('FTP (W)').fill('250');
	await closeOptions(page);
	await page
		.getByRole('button', { name: /^Start (?!Free|Outside)/ })
		.first()
		.click();
	await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
	const durations = await page.evaluate(async () => {
		const tasks: number[] = [];
		const observer = new PerformanceObserver((list) =>
			tasks.push(...list.getEntries().map((entry) => entry.duration))
		);
		observer.observe({ entryTypes: ['longtask'] });
		await new Promise((resolve) => setTimeout(resolve, 3000));
		observer.disconnect();
		return tasks;
	});
	expect(Math.max(0, ...durations)).toBeLessThanOrEqual(50);
});

test('the typeface loads offline', async ({ page, context }) => {
	await page.goto('/player');
	await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
	await context.setOffline(true);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	const fonts = await page.evaluate(async () => {
		await document.fonts.ready;
		const faces = [...document.fonts].filter((face) => face.family.includes('Figtree'));
		return { count: faces.length, statuses: faces.map((face) => face.status) };
	});
	expect(fonts.count).toBeGreaterThan(0);
	expect(fonts.statuses).toContain('loaded');
	expect(fonts.statuses).not.toContain('error');
});

test('a slow server does not delay an installed app, and file pages stay themselves', async ({
	page,
	baseURL
}) => {
	// The same app behind a server that starts to answer late, as on a weak signal.
	let delay = 0;
	const slow = createServer((incoming, response) => {
		setTimeout(() => {
			const target = new URL(incoming.url ?? '/', baseURL);
			const transport = target.protocol === 'https:' ? httpsRequest : httpRequest;
			transport(target, (answer) => {
				response.writeHead(answer.statusCode ?? 502, answer.headers);
				answer.pipe(response);
			})
				.on('error', () => response.destroy())
				.end();
		}, delay);
	});
	await new Promise<void>((resolve) => slow.listen(0, resolve));
	const origin = `http://localhost:${(slow.address() as AddressInfo).port}`;
	try {
		// This origin is new, and a first visit would go to the welcome page.
		await page.addInitScript(() => localStorage.setItem('tmw.welcome', 'seen'));
		await page.goto(`${origin}/`);
		await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
		delay = 20_000;
		await page.goto(`${origin}/calendar`, { timeout: 10_000 });
		await expect(page.locator('main h1')).toBeVisible({ timeout: 5_000 });
		await page.goto(`${origin}/privacy`, { timeout: 10_000 });
		await expect(page.getByRole('heading', { level: 1 })).toContainText(/privacy/i);
		await page.goto(`${origin}/licenses.txt`, { timeout: 10_000 });
		await expect(page.locator('pre')).toContainText('License');
	} finally {
		slow.closeAllConnections();
		slow.close();
	}
});
