// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { closeOptions, discardRide, openOptions, pauseRide, startRide } from './ride';

test('asks once for a body weight, then shifts a free ride on the simulator', async ({ page }) => {
	await page.goto('/player');
	await expect(page.getByRole('heading', { name: 'Ride cockpit' })).toBeVisible();
	await openOptions(page);
	const shifting = page.getByRole('checkbox', { name: 'Virtual shifting' });
	await shifting.check();
	// Nothing was ever weighed on this device, so the sheet asks before any device work.
	const weight = page.getByLabel('Body weight (kg)');
	await expect(weight).toBeVisible();
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
	await startRide(page, 'free ride');
	// The refusal opens the sheet again, with the message at the weight field.
	await expect(
		page.getByText('Enter your body weight in kg to shift virtual gears, or turn shifting off.')
	).toBeVisible();
	await expect(page.getByRole('dialog', { name: 'Sensors and options' })).toBeVisible();

	await weight.fill('72');
	await closeOptions(page);
	await startRide(page, 'free ride');
	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride).toBeVisible();
	// Shifting holds the trainer in ERG, so the manual target gives way.
	await pauseRide(page);
	await openOptions(page);
	await expect(page.getByLabel('Control')).toHaveCount(0);
	await closeOptions(page);
	await page.getByRole('button', { name: 'Resume' }).click();
	await expect(page.getByText(/Recording without virtual shifting/)).toHaveCount(0);

	// The gear figure starts at 12/24; buttons and arrow keys shift.
	await expect(ride.getByText('12/24')).toBeVisible();
	await page.getByRole('button', { name: 'Harder gear' }).click();
	await expect(ride.getByText('13/24')).toBeVisible();
	await page.locator('body').press('ArrowUp');
	await expect(ride.getByText('14/24')).toBeVisible();
	await page.locator('body').press('ArrowDown');
	await page.locator('body').press('ArrowDown');
	await expect(ride.getByText('12/24')).toBeVisible();
	const box = await page.getByRole('button', { name: 'Harder gear' }).boundingBox();
	expect(box?.height).toBeGreaterThanOrEqual(48);
	await discardRide(page);

	// The weight was saved as today's entry, so the next start no longer asks.
	await page.goto('/player');
	await openOptions(page);
	await page.getByRole('checkbox', { name: 'Virtual shifting' }).check();
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
	await startRide(page, 'free ride');
	await expect(page.getByRole('region', { name: 'Live ride' })).toBeVisible();
	await discardRide(page);
});

test('offers shifting only for a free indoor ride with ERG', async ({ page }) => {
	await page.goto('/player');
	await openOptions(page);
	await expect(page.getByRole('checkbox', { name: 'Virtual shifting' })).toBeVisible();
	await closeOptions(page);
	await page.getByRole('radio', { name: 'Run' }).click();
	await openOptions(page);
	await expect(page.getByRole('checkbox', { name: 'Virtual shifting' })).toHaveCount(0);
});

test('a connected OpenBikeControl controller shifts gears and buzzes once per shift', async ({
	page
}) => {
	await page.addInitScript(() => {
		const OBC = 'd273f680-d548-419d-b9d1-fa0472345229';
		const haptics: number[][] = [];
		Object.assign(window, { obcHaptics: haptics });
		const buttons = Object.assign(new EventTarget(), {
			value: undefined as DataView | undefined,
			async startNotifications() {
				return this;
			}
		});
		const writable = (log?: number[][]) =>
			Object.assign(new EventTarget(), {
				async writeValue(value: Uint8Array) {
					log?.push([...new Uint8Array(value)]);
				}
			});
		const characteristics: Record<string, unknown> = {
			'd273f681-d548-419d-b9d1-fa0472345229': buttons,
			'd273f682-d548-419d-b9d1-fa0472345229': writable(haptics),
			'd273f683-d548-419d-b9d1-fa0472345229': writable()
		};
		const gatt = {
			connected: false,
			async connect() {
				gatt.connected = true;
				return gatt;
			},
			disconnect() {
				gatt.connected = false;
			},
			async getPrimaryService(service: string) {
				if (service !== OBC) throw new DOMException('No such service.', 'NotFoundError');
				return { getCharacteristic: async (id: string) => characteristics[id] };
			}
		};
		const device = Object.assign(new EventTarget(), { id: 'obc-1', name: 'Shifter', gatt });
		Object.defineProperty(navigator, 'bluetooth', {
			value: { requestDevice: async () => device, getDevices: async () => [device] }
		});
		// The test presses a button by sending one Button State message.
		window.addEventListener('obc', (event) => {
			buttons.value = new DataView(Uint8Array.from((event as CustomEvent<number[]>).detail).buffer);
			buttons.dispatchEvent(new Event('characteristicvaluechanged'));
		});
	});
	const press = (...bytes: number[]) =>
		page.evaluate((detail) => window.dispatchEvent(new CustomEvent('obc', { detail })), bytes);

	await page.goto('/athlete');
	const thresholds = page.getByRole('region', { name: 'Training thresholds' });
	await thresholds.getByRole('button', { name: /^Weight/ }).click();
	const weight = page.getByRole('dialog', { name: 'Body weight' });
	await weight.getByRole('textbox', { name: 'Body weight' }).fill('72');
	await weight.getByLabel('From', { exact: true }).fill('2026-01-05');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(weight.getByRole('status')).toContainText('Saved · 5 Jan 2026');
	await page.keyboard.press('Escape');

	await page.goto('/player');
	await openOptions(page);
	await page.getByRole('button', { name: 'Connect a device' }).click();
	const sheet = page.getByRole('dialog', { name: 'Sensors and options' });
	await expect(sheet.getByText('Shifter', { exact: true })).toBeVisible();
	await page.getByRole('checkbox', { name: 'Virtual shifting' }).check();
	await page.getByRole('checkbox', { name: 'Simulator' }).check();
	await closeOptions(page);
	await startRide(page, 'free ride');

	const ride = page.getByRole('region', { name: 'Live ride' });
	await expect(ride.getByText('12/24')).toBeVisible();
	await press(0x01, 0x01, 0x01);
	await press(0x01, 0x01, 0x00);
	await expect(ride.getByText('13/24')).toBeVisible();
	// Gear Set: 0x06 is gear 5.
	await press(0x01, 0x03, 0x06);
	await expect(ride.getByText('5/24')).toBeVisible();
	// Skip has no workout to act on: a short notice, and the error buzz.
	await press(0x01, 0x32, 0x01);
	await expect(ride.getByText('That button works during a workout.')).toBeVisible();
	const haptics = await page.evaluate(
		() => (window as unknown as { obcHaptics: number[][] }).obcHaptics
	);
	// One buzz per shift (pattern 1 = single), then the error pattern (7).
	expect(haptics.map((bytes) => bytes[1])).toEqual([1, 1, 7]);
});
