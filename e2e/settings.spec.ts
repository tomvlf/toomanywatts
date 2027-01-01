// SPDX-License-Identifier: Apache-2.0
import { expect, test, type Page } from '@playwright/test';
import { PANELS, closeSettings, openSettings, settingsPanel, type PanelId } from './settings-panel';

const card = (page: Page, panel: PanelId) => page.locator(`main a[href="#${panel}"]`).last();
const lines = (page: Page) => page.locator('main svg.wires path');

test('shows what comes in, stays and goes out on a 360 px phone, each one tap from its panel', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.goto('/settings');
	const names = (region: string) =>
		page.getByRole('region', { name: region, exact: true }).getByRole('link');
	await expect(names('Comes in')).toHaveText([/^\s*Devices/, /^\s*Files/, /^\s*Permissions/]);
	await expect(names('Stays on this device')).toHaveText([
		/^\s*Storage/,
		/^\s*Analysis/,
		/^\s*Double activities/,
		/^\s*Snapshots/,
		/^\s*Bike weight/,
		/^\s*Color scheme/,
		/^\s*Language/,
		/^\s*Status/,
		/^\s*Licenses/,
		/^\s*Erase local data/
	]);
	await expect(names('Goes out')).toHaveText([
		/^\s*Intervals\.icu\s*Off/,
		/^\s*Chat\s*Off/,
		/^\s*Map background\s*Off/,
		/^\s*Backups/,
		/^\s*Climbs/
	]);
	for (const link of await page.locator('main a[aria-haspopup="dialog"]').all())
		expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(48);
	// Stacked, one line joins each side to the panel.
	await expect(lines(page)).toHaveCount(2);

	for (const id of Object.keys(PANELS) as PanelId[]) {
		await card(page, id).click();
		const panel = settingsPanel(page, id);
		await expect(panel).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`#${id}$`));
		expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth), id).toBe(0);
		// A kept panel and the map share one page, so a repeated id would mislabel a region.
		const ids = await page.evaluate(() =>
			[...document.querySelectorAll('[id]')].map((el) => el.id)
		);
		expect(ids.filter((value, index) => ids.indexOf(value) !== index)).toEqual([]);
		await panel.getByRole('button', { name: 'Close', exact: true }).click();
		await expect(panel).toBeHidden();
		await expect(page).toHaveURL(/\/settings$/);
	}
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('a double click on Close closes the panel and stays on Settings', async ({ page }) => {
	await page.goto('/athlete');
	await page.getByRole('link', { name: 'Settings' }).click();
	await card(page, 'status').click();
	await settingsPanel(page, 'status')
		.getByRole('button', { name: 'Close', exact: true })
		.dblclick();
	await expect(settingsPanel(page, 'status')).toBeHidden();
	await card(page, 'bike').click();
	await expect(settingsPanel(page, 'bike')).toBeVisible();
	await expect(page).toHaveURL(/\/settings#bike$/);
});

test('opens a panel from the keyboard, and Escape and Back both close it', async ({ page }) => {
	await page.goto('/athlete');
	await page.getByRole('link', { name: 'Settings' }).click();
	const bike = card(page, 'bike');
	await bike.focus();
	await bike.press('Enter');
	await expect(settingsPanel(page, 'bike')).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(settingsPanel(page, 'bike')).toBeHidden();
	await expect(bike).toBeFocused();

	await bike.press('Enter');
	await expect(settingsPanel(page, 'bike')).toBeVisible();
	// The panel shows just before the browser adds its entry, and the router records it just
	// after; nobody presses Back within that. The entry before it has a state too.
	await page.waitForFunction(() => location.hash === '#bike' && history.state !== null);
	await page.goBack();
	await expect(settingsPanel(page, 'bike')).toBeHidden();
	await expect(page).toHaveURL(/\/settings$/);
	// Opening and closing panels leaves no extra steps on the way back.
	await page.goBack();
	await expect(page).toHaveURL(/\/athlete$/);
});

test('a direct link opens one panel, and closing it stays on the map', async ({ page }) => {
	await openSettings(page, 'storage');
	await closeSettings(page);
	await expect(page).toHaveURL(/\/settings$/);
	await expect(card(page, 'storage')).toBeFocused();
	await page.goto('/settings#nothing');
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
	await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('turning map tiles on takes the disclosure first, then draws the line and says what goes out', async ({
	page
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/settings');
	await expect(page.getByRole('button', { name: /^save( changes| settings)?$/i })).toHaveCount(0);
	// Side by side, every card has its own line; none is solid while nothing flows.
	await expect(lines(page)).toHaveCount(8);
	await expect(page.locator('main svg.wires path.on')).toHaveCount(0);

	// The map has no switch for something that leaves the device: its card opens the disclosure.
	await expect(card(page, 'map')).toContainText('Off');
	await card(page, 'map').click();
	const panel = settingsPanel(page, 'map');
	await expect(panel).toContainText('tile.openstreetmap.org');
	await expect(panel.getByLabel('OpenStreetMap tiles')).not.toBeChecked();
	await panel.getByLabel('OpenStreetMap tiles').check();
	await expect(panel.getByText('Tiles on')).toBeVisible();
	await expect(card(page, 'map')).toContainText('Map area and IP address');
	await expect(page.locator('main svg.wires path.on')).toHaveCount(1);

	await page.reload();
	await expect(settingsPanel(page, 'map').getByLabel('OpenStreetMap tiles')).toBeChecked();
	await expect(card(page, 'map')).toContainText('Map area and IP address');
});

test('a remembered device switches on and off from the map, with the picker only when needed', async ({
	page
}) => {
	await page.addInitScript(() => {
		const calls = { picker: 0, permitted: true };
		Object.assign(window, { bluetoothCalls: calls });
		const gatt = {
			connected: false,
			async connect() {
				gatt.connected = true;
				return gatt;
			},
			disconnect() {
				gatt.connected = false;
			},
			async getPrimaryService() {
				return {
					getCharacteristic: async () =>
						Object.assign(new EventTarget(), {
							async startNotifications() {
								return this;
							}
						})
				};
			}
		};
		const strap = Object.assign(new EventTarget(), { id: 'strap-1', name: 'HR strap', gatt });
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				getDevices: async () => (calls.permitted ? [strap] : []),
				requestDevice: async () => {
					calls.picker++;
					throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
				}
			}
		});
	});
	const picks = () =>
		page.evaluate(
			() => (window as unknown as { bluetoothCalls: { picker: number } }).bluetoothCalls.picker
		);
	await page.goto('/settings');
	await expect(card(page, 'analysis')).toContainText('Done');
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('devices.saved', 'readwrite');
			tx.objectStore('devices.saved').put({
				id: 'strap-1',
				name: 'HR strap',
				kind: 'hr',
				protocols: ['hrs'],
				protocol: 'hrs',
				lastConnectedAt: 1
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const strap = page.getByRole('listitem').filter({ hasText: 'HR strap' });
	const toggle = strap.getByRole('switch', { name: 'HR strap' });
	await expect(toggle).not.toBeChecked();
	await toggle.click();
	await expect(toggle).toBeChecked();
	await expect(strap).toContainText('Heart rate, connected');
	expect(await picks()).toBe(0);
	await toggle.click();
	await expect(toggle).not.toBeChecked();

	// After a reload without the permission, the browser asks; cancelling connects nothing.
	await page.addInitScript(() => {
		(window as unknown as { bluetoothCalls: { permitted: boolean } }).bluetoothCalls.permitted =
			false;
	});
	await page.reload();
	await toggle.click();
	await expect.poll(picks).toBe(1);
	await expect(toggle).toBeEnabled();
	await expect(toggle).not.toBeChecked();
	await expect(strap).not.toContainText('cancelled');
});

test('keeps the bike weight on this device and refuses one outside 3 to 30 kg', async ({
	page
}) => {
	const bike = await openSettings(page, 'bike');
	const field = bike.getByLabel('Bike weight (kg)');
	await expect(field).toHaveValue('9');
	await field.fill('45');
	await bike.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(bike.getByRole('alert')).toHaveText('Enter a bike weight from 3 to 30 kg.');
	await expect(card(page, 'bike')).toContainText('9 kg');
	await field.fill('7,8');
	await field.press('Enter');
	await expect(bike.getByRole('status')).toHaveText('Bike weight 7.8 kg saved on this device.');
	await expect(bike.getByRole('alert')).toHaveText('');
	await expect(card(page, 'bike')).toContainText('7.8 kg');
	await page.reload();
	await expect(field).toHaveValue('7.8');
});

test('erases only after the exact typed word, then comes back to the map', async ({ page }) => {
	// A preference set beforehand, so the erase has something visible to remove.
	const map = await openSettings(page, 'map');
	await map.getByLabel('OpenStreetMap tiles').check();
	await expect(map.getByText('Tiles on')).toBeVisible();
	await closeSettings(page);

	await card(page, 'erase').click();
	const zone = settingsPanel(page, 'erase');
	const erase = zone.getByRole('button', { name: 'Erase', exact: true });
	const word = zone.getByLabel('Type ERASE to confirm');

	// One click is never enough, and the word is case-sensitive.
	await erase.click();
	await expect(zone.getByRole('alert')).toContainText('Type ERASE');
	await word.fill('erase');
	await erase.click();
	await expect(zone.getByRole('alert')).toContainText('Type ERASE');
	await expect(card(page, 'map')).toContainText('Map area and IP address');

	await word.fill('ERASE');
	const reloaded = page.waitForEvent('framenavigated', {
		predicate: (frame) => frame === page.mainFrame()
	});
	await erase.click();
	await reloaded;
	await expect(card(page, 'map')).toContainText('Off');
	await expect(page).toHaveURL(/\/settings$/);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	// The row still opens its panel after that.
	await card(page, 'erase').click();
	await expect(zone).toBeVisible();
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
	const permissions = await openSettings(page, 'permissions');
	await expect(permissions).toContainText(/Location\s*Blocked for this site/);
	await expect(permissions).toContainText('site settings');
	await expect(permissions).toContainText('Indoor rides still work');
	await expect(permissions).toContainText(/Bluetooth\s*Not available in this browser/);
	await expect(permissions).toContainText('The simulator works here');
	await expect(card(page, 'permissions')).toContainText('Location: Blocked for this site');
	// The simulator stays usable: a refusal is not a dead end.
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await expect(page.getByRole('button', { name: 'Connect type' })).toBeEnabled();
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
	const permissions = await openSettings(page, 'permissions');
	await expect(permissions).toContainText(/Bluetooth\s*Asked each time you connect/);
	await expect(permissions).toContainText(/Location\s*Not asked yet/);

	await page.evaluate(() => {
		(window as unknown as { setLocation: (next: string) => void }).setLocation('granted');
		document.dispatchEvent(new Event('visibilitychange'));
	});
	await expect(permissions).toContainText(/Location\s*Allowed/);
	await expect(card(page, 'permissions')).toContainText('Location allowed');
});

test('Recalculate queues stored activities again and reports what it started', async ({ page }) => {
	const panel = await openSettings(page, 'analysis');
	const analysis = panel.getByRole('region', { name: 'Analysis', exact: true });
	// The status reads storage, so the database exists before it is seeded.
	await expect(analysis.getByText('Done', { exact: true })).toBeVisible();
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
	await expect(analysis.getByText('Done', { exact: true })).toBeVisible();

	const section = panel.getByRole('region', { name: 'Recalculate' });
	await expect(section.getByRole('checkbox', { name: /Load and power/ })).toBeChecked();
	await section.getByRole('checkbox', { name: /Load and power/ }).uncheck();
	await expect(section.getByRole('button', { name: 'Recalculate' })).toBeDisabled();
	await section.getByRole('checkbox', { name: /Load and power/ }).check();
	await section.getByRole('checkbox', { name: /Heatmap/ }).check();
	await section.getByRole('button', { name: 'Recalculate' }).click();
	await expect(section.getByRole('status')).toHaveText(
		'Recalculating load and power for 1 activity in the background; progress shows under Analysis. The heatmap is rebuilt in the background.'
	);
	await expect(analysis.getByText('Done', { exact: true })).toBeVisible();
});

test('credits the app license, map data and libraries, with the full texts one link away', async ({
	page,
	request
}) => {
	const credits = await openSettings(page, 'licenses');
	await expect(credits).toContainText('Apache 2.0');
	await expect(credits.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute(
		'href',
		'https://www.openstreetmap.org/copyright'
	);
	await expect(credits).toContainText('© OpenStreetMap contributors');
	await expect(credits).toContainText('Domestique');

	// The library list is folded; it opens from the keyboard.
	const libraries = credits.getByText(/^\d+ packages$/);
	await libraries.focus();
	await libraries.press('Enter');
	await expect(credits.getByRole('link', { name: 'leaflet', exact: true })).toBeVisible();

	const href = await credits
		.getByRole('link', { name: 'Licenses', exact: true })
		.getAttribute('href');
	const texts = await request.get(new URL(href ?? '', page.url()).href);
	expect(texts.ok()).toBe(true);
	const body = await texts.text();
	expect(body).toContain('Apache License');
	expect(body).toContain('leaflet (BSD-2-Clause)');
	expect(body).toContain('Copyright 2026 Domestique Contributors');
});
