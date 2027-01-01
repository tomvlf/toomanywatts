// SPDX-License-Identifier: Apache-2.0
import { test, expect } from '@playwright/test';
import { openSettings } from './settings-panel';
test('connect the simulator, set ERG 200 W and see the stream', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 740 });
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await page.getByLabel('Device type').selectOption('simulator');
	await page.getByRole('button', { name: 'Connect type' }).click();
	const card = page.getByRole('article', { name: 'Simulated trainer' });
	await expect(card.getByRole('status')).toHaveText('Connected');
	await expect(card.locator('[data-metric="hr"]')).not.toHaveText('--');
	await page.getByLabel('Target').fill('200');
	await page.getByRole('button', { name: 'Apply' }).click();
	await expect(page.getByText('Sent 200 W.')).toBeVisible();
	await expect(card.locator('[data-metric="power"]')).toHaveText('200 W', { timeout: 3000 });
	await page.getByRole('button', { name: 'Disconnect' }).click();
	await expect(card).toBeHidden();
	await expect(page.getByRole('heading', { name: 'Known', exact: true })).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test('pair a running footpod and show speed and cadence without invented power', async ({
	page
}) => {
	await page.addInitScript(() => {
		const measurement = Object.assign(new EventTarget(), {
			value: new DataView(Uint8Array.of(4, 0, 3, 180).buffer),
			async startNotifications() {
				window.addEventListener('footstep', () =>
					measurement.dispatchEvent(new Event('characteristicvaluechanged'))
				);
				return this;
			}
		});
		const gatt = {
			connected: true,
			async connect() {
				return this;
			},
			async getPrimaryService() {
				return { getCharacteristic: async () => measurement };
			}
		};
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				requestDevice: async () =>
					Object.assign(new EventTarget(), { id: 'pod', name: 'Footpod', gatt })
			}
		});
	});
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await page.getByLabel('Device type').selectOption({ label: 'Running footpod (RSC)' });
	await page.getByRole('button', { name: 'Connect type' }).click();
	const pod = page.getByRole('article', { name: 'Footpod' });
	await expect(pod.getByRole('status')).toHaveText('Connected');
	await page.evaluate(() => window.dispatchEvent(new Event('footstep')));
	await expect(pod.locator('[data-metric="speed"]')).toHaveText('10.8 km/h');
	await expect(pod.locator('[data-metric="cadence"]')).toHaveText('180 spm');
	await expect(pod.locator('[data-metric="power"]')).toHaveText('--');
	await expect(page.getByLabel('Trainer mode')).toHaveCount(0);
});

test('explains the picker first and keeps a cancelled picker from being a dead end', async ({
	page
}) => {
	await page.addInitScript(() => {
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				requestDevice: async () => {
					throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
				}
			}
		});
	});
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await page.getByLabel('Device type').selectOption({ label: 'Heart rate strap' });
	const connect = page.getByRole('button', { name: 'Connect type' });
	await expect(connect).toHaveAccessibleDescription(
		/Bluetooth list of nearby heart rate straps.*readings stay on this device/
	);
	await connect.click();
	// The browser's own words stay visible, followed by what to do and what still works.
	await expect(page.getByText('User cancelled the requestDevice() chooser.')).toBeVisible();
	await expect(page.getByText(/No device was chosen\. Choose Connect to try again/)).toBeVisible();
	await expect(connect).toBeEnabled();
	await page.getByLabel('Device type').selectOption({ label: 'Simulator (no hardware)' });
	await expect(connect).toHaveAccessibleDescription(/no browser prompt/);
	await connect.click();
	await expect(page.getByText(/No device was chosen/)).toHaveCount(0);
});

const hardware = !!process.env.TMW_HARDWARE;
if (hardware)
	test.use({ headless: false, launchOptions: { args: ['--enable-features=WebBluetooth'] } });

// Manual only: needs a powered trainer and a person to pick it in the browser chooser.
test.describe('real FTMS trainer', () => {
	test.skip(!hardware, 'Set TMW_HARDWARE=1 and run headed with a trainer nearby.');
	test('pick, connect, hold ERG 150 W', async ({ page }) => {
		test.setTimeout(120_000);
		await openSettings(page, 'devices');
		await page.getByText('Choose type').click();
		await page.getByLabel('Device type').selectOption('ftms');
		await page.getByRole('button', { name: 'Connect type' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible({
			timeout: 60_000
		});
		await page.getByLabel('Target').fill('150');
		await page.getByRole('button', { name: 'Apply' }).click();
		await expect(page.getByText('Sent 150 W.')).toBeVisible();
		await expect(page.locator('[data-metric="power"]').first()).not.toHaveText('--', {
			timeout: 30_000
		});
	});
});

test('a saved Wahoo WCPS device says how to reconnect it as FTMS and can be forgotten', async ({
	page
}) => {
	const panel = await openSettings(page, 'devices');
	await expect(panel.getByRole('button', { name: 'Connect a device' })).toBeVisible();
	await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction('devices.saved', 'readwrite');
			tx.objectStore('devices.saved').put({
				id: 'kickr-1',
				name: 'KICKR CORE',
				kind: 'trainer',
				protocols: ['wcps'],
				protocol: 'wcps',
				lastConnectedAt: 1
			});
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
		});
		db.close();
	});
	await page.reload();
	const known = panel.getByRole('listitem').filter({ hasText: 'KICKR CORE' });
	await expect(known).toContainText('no longer supported');
	await expect(known).toContainText('Smart trainer, treadmill or rower (FTMS)');
	await expect(page.getByLabel('Device type').locator('option')).not.toContainText(['Wahoo KICKR']);
	await known.getByRole('button', { name: 'Forget' }).click();
	await expect(panel.getByRole('listitem').filter({ hasText: 'KICKR CORE' })).toHaveCount(0);
	// The map behind the panel forgets it too.
	await expect(page.getByRole('link', { name: /KICKR CORE/ })).toHaveCount(0);
});

test('one Connect a device button detects a footpod without choosing a type', async ({ page }) => {
	await page.addInitScript(() => {
		const RSC = '00001814-0000-1000-8000-00805f9b34fb';
		const requests: unknown[] = [];
		Object.assign(window, { pickerRequests: requests });
		const measurement = Object.assign(new EventTarget(), {
			value: new DataView(Uint8Array.of(4, 0, 3, 180).buffer),
			async startNotifications() {
				window.addEventListener('footstep', () =>
					measurement.dispatchEvent(new Event('characteristicvaluechanged'))
				);
				return this;
			}
		});
		const gatt = {
			connected: false,
			async connect() {
				gatt.connected = true;
				return gatt;
			},
			disconnect() {
				gatt.connected = false;
			},
			async getPrimaryService(uuid: string) {
				if (uuid !== RSC) throw new DOMException(`No service ${uuid}.`, 'NotFoundError');
				return { getCharacteristic: async () => measurement };
			}
		};
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				requestDevice: async (options: unknown) => {
					requests.push(options);
					return Object.assign(new EventTarget(), { id: 'pod', name: 'Footpod', gatt });
				}
			}
		});
	});
	const panel = await openSettings(page, 'devices');
	const connect = page.getByRole('button', { name: 'Connect a device' });
	await expect(connect).toHaveAccessibleDescription(
		/nearby Bluetooth devices\. Readings stay on this device/
	);
	await expect(page.getByLabel('Device type')).toBeHidden();
	await connect.click();
	const pod = page.getByRole('article', { name: 'Footpod' });
	await expect(pod.getByRole('status')).toHaveText('Connected');
	await page.evaluate(() => window.dispatchEvent(new Event('footstep')));
	await expect(pod.locator('[data-metric="cadence"]')).toHaveText('180 spm');
	// One picker, offering every supported kind of device.
	const requests = await page.evaluate(
		() => (window as unknown as { pickerRequests: { filters: unknown[] }[] }).pickerRequests
	);
	expect(requests).toHaveLength(1);
	expect(requests[0]!.filters.length).toBeGreaterThanOrEqual(6);
	await expect(panel.getByRole('listitem').filter({ hasText: 'Footpod' })).toContainText(
		'Running footpod (RSC)'
	);
});

test('Start reconnects a remembered heart rate strap the browser still permits, without a picker', async ({
	page
}) => {
	await page.addInitScript(() => {
		const calls = { picker: 0, connects: 0 };
		Object.assign(window, { bluetoothCalls: calls });
		const measurement = Object.assign(new EventTarget(), {
			value: new DataView(Uint8Array.of(0, 128).buffer),
			async startNotifications() {
				return this;
			}
		});
		const gatt = {
			connected: false,
			async connect() {
				calls.connects++;
				gatt.connected = true;
				return gatt;
			},
			disconnect() {
				gatt.connected = false;
			},
			async getPrimaryService() {
				return { getCharacteristic: async () => measurement };
			}
		};
		const strap = Object.assign(new EventTarget(), { id: 'strap-1', name: 'HR strap', gatt });
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				getDevices: async () => [strap],
				requestDevice: async () => {
					calls.picker++;
					throw new DOMException('No picker expected.', 'NotFoundError');
				}
			}
		});
	});
	await openSettings(page, 'devices');
	await expect(page.getByRole('button', { name: 'Connect a device' })).toBeVisible();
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
	await page.goto('/player');
	await page.getByRole('button', { name: 'Start free ride' }).click();
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await expect
		.poll(() =>
			page.evaluate(
				() =>
					(window as unknown as { bluetoothCalls: { connects: number } }).bluetoothCalls.connects
			)
		)
		.toBe(1);
	expect(
		await page.evaluate(
			() => (window as unknown as { bluetoothCalls: { picker: number } }).bluetoothCalls.picker
		)
	).toBe(0);
	await expect(page.getByText(/Could not reconnect/)).toHaveCount(0);
});

test('connects an OpenBikeControl controller as buttons only and tells it which buttons count', async ({
	page
}) => {
	await page.addInitScript(() => {
		const writes: number[][] = [];
		(window as unknown as { obcWrites: number[][] }).obcWrites = writes;
		const characteristic = () =>
			Object.assign(new EventTarget(), {
				async startNotifications() {
					return this;
				},
				async writeValue(value: Uint8Array) {
					writes.push([...new Uint8Array(value)]);
				}
			});
		const gatt = {
			connected: true,
			async connect() {
				return this;
			},
			async getPrimaryService(service: string) {
				if (service !== 'd273f680-d548-419d-b9d1-fa0472345229') throw new Error('NotFoundError');
				return { getCharacteristic: async () => characteristic() };
			}
		};
		Object.defineProperty(navigator, 'bluetooth', {
			value: {
				requestDevice: async () =>
					Object.assign(new EventTarget(), { id: 'obc', name: 'Shifter', gatt })
			}
		});
	});
	await openSettings(page, 'devices');
	await page.getByText('Choose type').click();
	await page.getByLabel('Device type').selectOption({ label: 'Controller (OpenBikeControl)' });
	await expect(
		page.getByText(/controllers that speak OpenBikeControl over Bluetooth/)
	).toBeVisible();
	await page.getByRole('button', { name: 'Connect type' }).click();
	const shifter = page.getByRole('article', { name: 'Shifter' });
	await expect(shifter.getByText('Connected')).toBeVisible();
	await expect(shifter.getByText(/^Buttons only/)).toBeVisible();
	await expect(shifter.locator('[data-metric="power"]')).toHaveCount(0);
	// App Info (type 0x04) went out first, naming TMW.
	const writes = await page.evaluate(
		() => (window as unknown as { obcWrites: number[][] }).obcWrites
	);
	expect(writes[0]?.slice(0, 2)).toEqual([0x04, 0x01]);
});
