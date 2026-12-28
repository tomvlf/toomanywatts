// SPDX-License-Identifier: Apache-2.0
import { test, expect, type Page } from '@playwright/test';
import { installCoachClock, seedCoachSeason } from './fixtures/coach-season';
import { startRide, useSimulator } from './ride';
import { openSettings } from './settings-panel';

/** A 1x1 transparent PNG stands in for every OpenStreetMap tile: no real network. */
const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
	'base64'
);

/** Import one GPX ride from Settings and open its saved track, the page with a map. */
async function importTrack(page: Page) {
	const panel = await openSettings(page, 'import');
	const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="e2e">
	<trk><name>Tile loop</name><type>cycling</type><trkseg>
		<trkpt lat="51.1" lon="3.7"><ele>10</ele><time>2026-01-01T10:00:00Z</time></trkpt>
		<trkpt lat="51.101" lon="3.701"><ele>12</ele><time>2026-01-01T10:01:00Z</time></trkpt>
		<trkpt lat="51.102" lon="3.702"><ele>11</ele><time>2026-01-01T10:02:00Z</time></trkpt>
	</trkseg></trk>
</gpx>`;
	await page.getByLabel('Strava ZIP, FIT or GPX').setInputFiles({
		name: 'tiles.gpx',
		mimeType: 'application/gpx+xml',
		buffer: Buffer.from(gpx, 'utf8')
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
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.getByRole('definition')).toHaveText([/^\d+(\.\d)? km$/, /^\d+ m$/, '2:00']);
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
	const trackUrl = await importTrack(page);
	await expect(page.locator('.leaflet-tile')).toHaveCount(0);
	await expect(page.getByRole('link', { name: '© OpenStreetMap contributors' })).toHaveCount(0);
	expect(requested).toEqual([]);

	// The disclosure names the host before the switch is used.
	await openSettings(page, 'map');
	await expect(page.getByText('tile.openstreetmap.org')).toBeVisible();
	const toggle = page.getByLabel('OpenStreetMap tiles');
	await expect(toggle).not.toBeChecked();
	await toggle.check();
	await expect(page.getByText('Tiles on')).toBeVisible();

	// Opted in: tiles load with an origin-only referrer and the licence credit shows.
	await page.goto(trackUrl);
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
	await page.goto(trackUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.getByText('Tiles unavailable, showing the offline grid')).toBeVisible();
	tilesDown = false;

	// Opting out again stops every tile request.
	await openSettings(page, 'map');
	await page.getByLabel('OpenStreetMap tiles').uncheck();
	await expect(page.getByText('Tiles off')).toBeVisible();
	const before = requested.length;
	await page.goto(trackUrl);
	await expect(page.locator('.tmw-track-line')).toBeVisible();
	await expect(page.locator('.leaflet-tile')).toHaveCount(0);
	expect(requested.length).toBe(before);
});

test('going offline says so in text, with what still works, and clears when back', async ({
	page,
	context
}) => {
	await page.goto('/library');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	const status = page.getByRole('main').getByText(/^\s*Offline\s*$/);
	await expect(status).toHaveCount(0);
	await context.setOffline(true);
	expect(await page.evaluate(() => navigator.onLine)).toBe(false);
	await expect(status).toBeVisible();
	await context.setOffline(false);
	await expect(status).toHaveCount(0);
});

test('unsupported browser APIs do not block the app, only Bluetooth and GPS actions', async ({
	page
}) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'bluetooth', {
			configurable: true,
			value: undefined
		});
		Object.defineProperty(navigator, 'geolocation', {
			configurable: true,
			value: undefined
		});
	});

	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1, name: 'Your first ride' })).toBeVisible();
	await expect(page.getByText(/Unsupported platform/i)).toHaveCount(0);

	const devices = await openSettings(page, 'devices');
	await expect(devices.getByText(/This browser cannot reach Bluetooth devices/i)).toBeVisible();
	const permissions = await openSettings(page, 'permissions');
	await expect(permissions.getByText(/Indoor rides still work/i)).toBeVisible();

	await page.goto('/player');
	await expect(page.getByRole('alert').filter({ hasText: 'GPS is unavailable' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start outside' })).toBeDisabled();
});

test('a refused GPS permission explains how to retry and that indoor still works', async ({
	page
}) => {
	// Refuse location the way Chromium reports a blocked permission (code 1).
	await page.addInitScript(() => {
		const denied = { code: 1, message: 'User denied Geolocation', PERMISSION_DENIED: 1 };
		const refuse = (_ok: unknown, fail?: (error: typeof denied) => void) => {
			setTimeout(() => fail?.(denied), 0);
			return 1;
		};
		Object.defineProperty(navigator, 'geolocation', {
			value: { watchPosition: refuse, getCurrentPosition: refuse, clearWatch() {} }
		});
	});
	await page.goto('/player');
	await startRide(page, 'outside');
	// The refusal arrives after the ride started. It ends the ride before anything is kept
	// and returns to the start shelf with the browser's words and the way forward.
	await expect(page.getByRole('alert').filter({ hasText: 'User denied Geolocation' })).toBeVisible({
		timeout: 15000
	});
	await expect(page.getByRole('region', { name: 'Live ride' })).toHaveCount(0);
	await expect(
		page.getByText(/no track can be recorded.*site settings and start again.*Indoor/)
	).toBeVisible();
	await expect(page.getByRole('button', { name: 'Start outside' })).toBeEnabled();
	// Indoor still works without location.
	await useSimulator(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
});

test('the sidebar lists every page and marks the current one', async ({ page }) => {
	await page.goto('/coach');
	const nav = page.getByRole('navigation', { name: 'Main' });
	await expect(nav.getByRole('listitem')).toHaveText([
		'Home',
		'Coach',
		'Calendar',
		'Chat',
		'Train',
		'Library',
		'Routes',
		'Activities',
		'Climbs',
		'Heatmap',
		'Athlete',
		'Time machine',
		'Settings',
		'Privacy'
	]);
	await expect(nav.getByRole('link', { name: 'Coach' })).toHaveAttribute('aria-current', 'page');
	await expect(nav.getByRole('button', { name: 'Train' })).toBeHidden();
	await expect(page.getByRole('navigation', { name: 'Coach pages' })).toBeHidden();
});

for (const [name, size] of [
	['a phone', { width: 390, height: 800 }],
	['a phone on its side', { width: 844, height: 390 }]
] as const)
	test(`${name} has five tabs, with the pages of a tab in a switch above the page`, async ({
		page
	}) => {
		await page.setViewportSize(size);
		await page.goto('/');
		const nav = page.getByRole('navigation', { name: 'Main' });
		await expect(nav.getByRole('listitem')).toHaveText([
			'Home',
			'Coach',
			'',
			'Activities',
			'Athlete'
		]);

		await nav.getByRole('link', { name: 'Activities' }).click();
		const pages = page.getByRole('navigation', { name: 'Activities pages' });
		await expect(pages.getByRole('link')).toHaveText(['Activities', 'Climbs', 'Heatmap']);
		await pages.getByRole('link', { name: 'Climbs' }).click();
		await expect(page).toHaveURL(/\/climbs$/);
		await expect(pages.getByRole('link', { name: 'Climbs' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(nav.getByRole('link', { name: 'Activities' })).toHaveAttribute(
			'aria-current',
			'true'
		);

		// Settings stands behind Athlete, and holds Privacy.
		await nav.getByRole('link', { name: 'Athlete' }).click();
		await expect(
			page.getByRole('navigation', { name: 'Athlete pages' }).getByRole('listitem')
		).toHaveText(['Athlete', 'Time machine']);
		await page.getByRole('link', { name: 'Settings', exact: true }).click();
		await expect(page).toHaveURL(/\/settings$/);
		const inner = page.getByRole('navigation', { name: 'Settings pages' });
		await inner.getByRole('link', { name: 'Privacy' }).click();
		await expect(page).toHaveURL(/\/privacy$/);
		await inner.getByRole('link', { name: 'Back' }).click();
		await expect(page).toHaveURL(/\/settings$/);
	});

test('the Train button opens a sheet with the free ride, the Library and Routes', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 800 });
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Main' });
	const train = nav.getByRole('button', { name: 'Train' });
	const sheet = page.getByRole('dialog', { name: 'Train' });
	await train.click();
	// Without a plan there is no row for today.
	await expect(sheet.getByRole('link')).toHaveText([/Free ride/, /Library/, /Routes/]);
	await page.keyboard.press('Escape');
	await expect(sheet).toBeHidden();
	await expect(train).toBeFocused();

	await train.click();
	await sheet.getByRole('link', { name: 'Library' }).click();
	await expect(page).toHaveURL(/\/library$/);
	await expect(sheet).toBeHidden();
	await expect(train).toHaveAttribute('aria-current', 'true');

	await train.click();
	await sheet.getByRole('link', { name: 'Free ride' }).click();
	await expect(page).toHaveURL(/\/player$/);
	await expect(sheet).toBeHidden();
	await expect(page.getByRole('button', { name: 'Start free ride' })).toBeVisible();
});

test('the skip link is the first Tab stop and moves focus to the page content', async ({
	page
}) => {
	await page.goto('/');
	const skip = page.getByRole('link', { name: 'Skip to content' });
	await expect(skip).toBeAttached();
	await page.keyboard.press('Tab');
	await expect(skip).toBeFocused();
	await expect(skip).toBeVisible();
	await skip.press('Enter');
	await expect(page.locator('#main-content')).toBeFocused();
});

test('the color scheme follows the device until one is chosen, and the choice persists', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await openSettings(page, 'colors');
	const root = page.locator('html');
	await expect(root).toHaveAttribute('data-color-scheme', 'slate');
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(root).toHaveAttribute('data-color-scheme', 'sage');

	const schemes = page.getByRole('group', { name: 'Color scheme' });
	await expect(schemes.getByRole('radio', { name: 'Match device' })).toBeChecked();
	await schemes.getByRole('radio', { name: 'Warm paper' }).check();
	await expect(root).toHaveAttribute('data-color-scheme', 'paper');
	await expect(page.getByRole('status').filter({ hasText: 'Color scheme:' })).toHaveText(
		'Color scheme: Warm paper.'
	);

	await page.emulateMedia({ colorScheme: 'dark' });
	await page.reload();
	await expect(root).toHaveAttribute('data-color-scheme', 'paper');
	await expect(schemes.getByRole('radio', { name: 'Warm paper' })).toBeChecked();
});

test('each scheme draws one background motif, and the ride screen draws none', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('tmw.color-scheme', 'charcoal'));
	await page.goto('/privacy');
	const motifs = page.locator('.backdrop svg');
	await expect(motifs.filter({ visible: true })).toHaveCount(1);
	await expect(page.locator('.backdrop svg.streaks')).toBeVisible();
	await page.goto('/player');
	await expect(page.locator('.backdrop')).toHaveCount(0);
});

test('Home shows form from every sport’s load added up', async ({ page }) => {
	await page.addInitScript(() => {
		Date.now = () => Date.UTC(2026, 11, 12, 12);
	});
	await page.goto('/');
	// A first visit without any load leads to the import.
	await expect(page.getByRole('link', { name: 'Old rides Add them' })).toHaveAttribute(
		'href',
		'/settings#import'
	);
	// Two weeks of rides, and a run the day before today: one series across both sports.
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const request = indexedDB.open('tmw');
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
		const tx = db.transaction('analysis.recordings', 'readwrite');
		const recordings = tx.objectStore('analysis.recordings');
		for (let day = 1; day <= 10; day++)
			recordings.put({
				id: `ride-${day}`,
				sport: 'ride',
				loadMethod: 'powerTSS',
				recordedAt: Date.UTC(2026, 11, day, 10),
				durationMinutes: 90,
				tss: 100
			});
		recordings.put({
			id: 'run-11',
			sport: 'run',
			loadMethod: 'rTSS',
			recordedAt: Date.UTC(2026, 11, 11, 7),
			durationMinutes: 45,
			tss: 50
		});
		await new Promise<void>((resolve, reject) => {
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	// Today, the 12th, has no activity: the form of the combined load says how today feels.
	const form = page.getByRole('link', { name: /^Form: / });
	await expect(form).toHaveAccessibleName('Form: Very tired');
	await expect(form).toHaveAttribute('href', '/time-machine#bottles');
});

test('each sport on the Athlete page has its own icon', async ({ page }) => {
	await page.goto('/athlete');
	const icons = page.locator('label:has(input[name="athlete-sport"]) svg');
	await expect(icons).toHaveCount(2);
	const [ride, run] = await icons.evaluateAll((all) => all.map((icon) => icon.innerHTML));
	expect(ride).not.toBe(run);
});

test('pages without activities have a heading for a screen reader', async ({ page }) => {
	await page.goto('/time-machine');
	await expect(page.getByRole('heading', { level: 1, name: 'Time machine' })).toBeAttached();
});

test('with text at 200% nothing leaves the screen of a phone', async ({ page }) => {
	test.setTimeout(120_000);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.addInitScript(() =>
		document.addEventListener('DOMContentLoaded', () =>
			document.documentElement.style.setProperty('font-size', '200%')
		)
	);
	await installCoachClock(page);
	await seedCoachSeason(page);
	for (const path of [
		'/',
		'/activities',
		'/athlete',
		'/calendar',
		'/chat',
		'/library',
		'/player',
		'/routes',
		'/settings',
		'/time-machine'
	]) {
		await page.goto(path);
		await expect(page.locator('main')).toBeVisible();
		await page.waitForLoadState('networkidle');
		// By its words: what stands beside the screen and cannot be scrolled to;
		// swiping a whole page sideways does not count.
		const lost = () =>
			page.evaluate(() => {
				const scrolls = (el: Element | null): boolean =>
					!!el &&
					!el.matches('html, body, main') &&
					(/auto|scroll/.test(getComputedStyle(el).overflowX) || scrolls(el.parentElement));
				const name = (el: Element) =>
					`${el.tagName} ${(el.getAttribute('aria-label') ?? el.textContent!).trim().slice(0, 40)}`;
				const seen = [
					...document.querySelectorAll('a, button, h1, h2, h3, label, p, b, dd, dt, small')
				].filter((el) => {
					const box = el.getBoundingClientRect();
					return (
						box.width > 0 &&
						box.height > 2 &&
						el.checkVisibility() &&
						!el.closest('[aria-hidden="true"], .visually-hidden')
					);
				});
				const beside = seen.filter((el) => {
					const { left, right } = el.getBoundingClientRect();
					return (left < -1 || right > innerWidth + 1) && !scrolls(el);
				});
				return beside.map(name);
			});
		await expect.soft.poll(lost, path).toEqual([]);
	}
});
