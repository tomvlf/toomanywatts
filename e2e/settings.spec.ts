// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';

const SECTIONS = [
	['devices', 'Devices', 'Devices and permissions'],
	['bike', 'Bike', 'Bike'],
	['ai', 'AI assistant', 'AI assistant'],
	['intervals', 'Intervals.icu', 'Intervals.icu'],
	['activities', 'Activities', 'Activities'],
	['recalculate', 'Recalculate', 'Recalculate'],
	['data', 'Data & privacy', 'Data & privacy'],
	['app', 'App', 'App'],
	['licenses', 'Licenses', 'Licenses & credits'],
	['danger', 'Danger zone', 'Danger zone']
] as const;

const card = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

test('jumps to every section on a 360 px phone and keeps the danger zone last', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/settings');
	const nav = page.getByRole('navigation', { name: 'Settings sections' });
	await expect(nav.getByRole('link')).toHaveText(SECTIONS.map(([, chip]) => chip));

	// Every card is on the page at once; the list moves scroll, it never hides a section.
	for (const [, , title] of SECTIONS) await expect(card(page, title)).toBeAttached();
	expect(
		await page.evaluate(() => [...document.querySelectorAll('main section[id]')].map((s) => s.id))
	).toEqual(SECTIONS.map(([id]) => id));

	// Cards and embeds share one page, so a repeated id would mislabel a region.
	const ids = await page.evaluate(() => [...document.querySelectorAll('[id]')].map((el) => el.id));
	expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);

	// Keyboard: focus a chip and follow it with Enter.
	const danger = nav.getByRole('link', { name: 'Danger zone' });
	await danger.focus();
	await danger.press('Enter');
	await expect(page).toHaveURL(/#danger$/);
	await expect(card(page, 'Danger zone')).toBeInViewport();

	for (const link of await nav.getByRole('link').all())
		expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(48);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('saves a changed setting on its own, with no page-wide Save, and keeps it after reload', async ({
	page
}) => {
	await page.goto('/settings');
	await expect(page.getByRole('button', { name: /^save( changes| settings)?$/i })).toHaveCount(0);
	const data = card(page, 'Data & privacy');
	const tiles = data.getByLabel('Show OpenStreetMap tiles under maps');
	await expect(tiles).not.toBeChecked();
	await tiles.check();
	await expect(data.getByText('OpenStreetMap tiles are on.')).toBeVisible();
	await page.reload();
	await expect(
		card(page, 'Data & privacy').getByLabel('Show OpenStreetMap tiles under maps')
	).toBeChecked();
});

test('keeps the bike weight on this device and refuses one outside 3 to 30 kg', async ({
	page
}) => {
	await page.goto('/settings');
	const bike = card(page, 'Bike');
	const field = bike.getByLabel('Bike weight (kg)');
	await expect(field).toHaveValue('9');
	await field.fill('45');
	await bike.getByRole('button', { name: 'Save bike weight' }).click();
	await expect(bike.getByRole('alert')).toHaveText('Enter a bike weight from 3 to 30 kg.');
	await field.fill('7,8');
	await field.press('Enter');
	await expect(bike.getByRole('status')).toHaveText('Bike weight 7.8 kg saved on this device.');
	await expect(bike.getByRole('alert')).toHaveText('');
	await page.reload();
	await expect(card(page, 'Bike').getByLabel('Bike weight (kg)')).toHaveValue('7.8');
});

test('the danger zone erases only after the exact typed word', async ({ page }) => {
	await page.goto('/settings');
	// A preference set beforehand, so the erase has something visible to remove.
	await page.getByLabel('Show OpenStreetMap tiles under maps').check();
	await expect(page.getByText('OpenStreetMap tiles are on.')).toBeVisible();

	const zone = card(page, 'Danger zone');
	await expect(zone).toContainText('Nothing here can be undone');
	const erase = zone.getByRole('button', { name: 'Erase all local data' });
	const word = zone.getByLabel('Type ERASE to erase all local data');

	// One click is never enough, and the word is case-sensitive.
	await erase.click();
	await expect(zone.getByRole('alert')).toContainText('Type ERASE');
	await word.fill('erase');
	await erase.click();
	await expect(zone.getByRole('alert')).toContainText('Type ERASE');
	await expect(page.getByLabel('Show OpenStreetMap tiles under maps')).toBeChecked();

	await word.fill('ERASE');
	const reloaded = page.waitForEvent('framenavigated', {
		predicate: (frame) => frame === page.mainFrame()
	});
	await erase.click();
	await reloaded;
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByLabel('Show OpenStreetMap tiles under maps')).not.toBeChecked();
});

test('shows a blocked location and missing Bluetooth honestly, without prompting', async ({
	page
}) => {
	await page.addInitScript(() => {
		Reflect.deleteProperty(Navigator.prototype, 'bluetooth');
		const query = navigator.permissions.query.bind(navigator.permissions);
		Object.defineProperty(navigator.permissions, 'query', {
			value: (descriptor: PermissionDescriptor) =>
				descriptor.name === 'geolocation' ? Promise.resolve({ state: 'denied' }) : query(descriptor)
		});
		const asked = () => {
			(window as unknown as { prompts: number }).prompts++;
		};
		(window as unknown as { prompts: number }).prompts = 0;
		Object.defineProperties(navigator.geolocation, {
			getCurrentPosition: { value: asked },
			watchPosition: { value: asked }
		});
	});
	await page.goto('/settings');
	const permissions = page.getByRole('region', { name: 'Browser permissions' });
	await expect(permissions).toContainText(/Location\s*Blocked for this site/);
	await expect(permissions).toContainText('site settings');
	await expect(permissions).toContainText('Indoor rides still work');
	await expect(permissions).toContainText(/Bluetooth\s*Not available in this browser/);
	await expect(permissions).toContainText('The simulator works here');
	// The simulator stays usable: a refusal is not a dead end.
	await page.getByText('Advanced: choose the type').click();
	await expect(page.getByRole('button', { name: 'Connect this type' })).toBeEnabled();
	expect(await page.evaluate(() => (window as unknown as { prompts: number }).prompts)).toBe(0);
});

test('shows allowed location and per-connect Bluetooth, and re-reads on return to the tab', async ({
	page
}) => {
	await page.addInitScript(() => {
		const state = { location: 'prompt' };
		(window as unknown as { setLocation: (next: string) => void }).setLocation = (next) =>
			(state.location = next);
		Object.defineProperty(navigator, 'bluetooth', {
			configurable: true,
			value: {
				getAvailability: async () => true,
				requestDevice: () => Promise.reject(new DOMException('not in this test', 'NotFoundError'))
			}
		});
		Object.defineProperty(navigator.permissions, 'query', {
			value: async () => ({ state: state.location })
		});
	});
	await page.goto('/settings');
	const permissions = page.getByRole('region', { name: 'Browser permissions' });
	await expect(permissions).toContainText(/Bluetooth\s*Asked each time you connect/);
	await expect(permissions).toContainText(/Location\s*Not asked yet/);

	await page.evaluate(() => {
		(window as unknown as { setLocation: (next: string) => void }).setLocation('granted');
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect(permissions).toContainText(/Location\s*Allowed/);
	await expect(permissions).toContainText('stored on this device only');
});

test('Recalculate queues stored activities again and reports what it started', async ({ page }) => {
	await page.goto('/settings');
	const analysis = page.getByRole('region', { name: 'Activity analysis' });
	// The status reads storage, so the database exists before it is seeded.
	await expect(analysis.getByText('All stored activities are analyzed.')).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('analysis.recordings', 'readwrite');
			tx.objectStore('analysis.recordings').put({
				id: 'ride-1',
				sport: 'ride',
				recordedAt: Date.parse('2025-05-01T09:00:00Z'),
				durationMinutes: 60
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	await expect(analysis.getByText('All stored activities are analyzed.')).toBeVisible();

	const section = page.getByRole('region', { name: 'Recalculate' });
	await expect(page.getByRole('link', { name: 'Recalculate' })).toHaveAttribute(
		'href',
		/#recalculate$/
	);
	await expect(section.getByRole('checkbox', { name: /Load and power/ })).toBeChecked();
	await section.getByRole('checkbox', { name: /Load and power/ }).uncheck();
	await expect(section.getByRole('button', { name: 'Recalculate' })).toBeDisabled();
	await section.getByRole('checkbox', { name: /Load and power/ }).check();
	await section.getByRole('checkbox', { name: /Heatmap/ }).check();
	await section.getByRole('button', { name: 'Recalculate' }).click();
	await expect(section.getByRole('status')).toHaveText(
		'Recalculating load and power for 1 activity in the background; progress shows under Activity analysis. The heatmap is rebuilt the next time you open it.'
	);
	await expect(analysis.getByText('All stored activities are analyzed.')).toBeVisible();
});

test('credits the app license, map data and libraries, with the full texts one link away', async ({
	page,
	request
}) => {
	await page.goto('/settings');
	const credits = card(page, 'Licenses & credits');
	await expect(credits).toContainText('Apache License 2.0');
	await expect(credits.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute(
		'href',
		'https://www.openstreetmap.org/copyright'
	);
	await expect(credits).toContainText('© OpenStreetMap contributors');
	await expect(credits).toContainText('Domestique');

	// The library list is folded; it opens from the keyboard.
	const libraries = credits.getByText(/open-source packages ship inside the app/);
	await libraries.focus();
	await libraries.press('Enter');
	await expect(credits.getByRole('link', { name: 'leaflet', exact: true })).toBeVisible();

	const href = await credits.getByRole('link', { name: 'full license texts' }).getAttribute('href');
	const texts = await request.get(new URL(href ?? '', page.url()).href);
	expect(texts.ok()).toBe(true);
	const body = await texts.text();
	expect(body).toContain('Apache License');
	expect(body).toContain('leaflet (BSD-2-Clause)');
	expect(body).toContain('Copyright 2026 Domestique Contributors');
});
