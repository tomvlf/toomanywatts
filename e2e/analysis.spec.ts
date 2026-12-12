// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';

test('GPS and a paired footpod produce a saved graded pace load and progress without power', async ({
	page
}) => {
	test.setTimeout(50000);
	await page.setViewportSize({ width: 360, height: 740 });
	await page.addInitScript(() => {
		const measurement = Object.assign(new EventTarget(), {
			value: new DataView(Uint8Array.of(4, 0, 4, 176).buffer),
			async startNotifications() {
				setInterval(() => measurement.dispatchEvent(new Event('characteristicvaluechanged')), 500);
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
					Object.assign(new EventTarget(), { id: 'pod', name: 'Test footpod', gatt })
			}
		});
		Object.defineProperty(navigator, 'geolocation', {
			value: {
				watchPosition(receive: (fix: object) => void) {
					let i = 0;
					const step = () =>
						receive({
							timestamp: Date.now(),
							coords: {
								latitude: 0,
								longitude: i++ * 0.00004,
								accuracy: 2,
								altitude: 15,
								speed: null
							}
						});
					step();
					return setInterval(step, 1000);
				},
				clearWatch: (id: number) => clearInterval(id)
			}
		});
	});
	await page.goto('/settings');
	await page.getByLabel('Device type').selectOption('rscs');
	await page.getByRole('button', { name: 'Connect', exact: true }).click();
	await expect(page.getByRole('article', { name: 'Test footpod' }).getByRole('status')).toHaveText(
		'Connected'
	);
	await page.getByRole('link', { name: 'Train', exact: true }).click();
	await page.getByLabel('Sport').selectOption('run');
	await page.getByLabel('Location').selectOption('outdoor');
	await page.getByLabel('Threshold pace').fill('4:10');
	await page.getByRole('button', { name: 'Start with GPS' }).click();
	const main = page.locator('main');
	await expect(main).toContainText('176 spm');
	await expect(main).toContainText('4:10 min/km');
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	await expect(main).toContainText(/Recording \/ (1[7-9]|2\d) s/, { timeout: 24000 });
	await page.getByRole('button', { name: 'Finish and save' }).click();
	await expect(main).toContainText('rTSS');
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Pace curve' })).toBeVisible();
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	const saved = await page.evaluate(async () => {
		const db = await new Promise<IDBDatabase>((resolve, reject) => {
			const open = indexedDB.open('tmw');
			open.onsuccess = () => resolve(open.result);
			open.onerror = () => reject(open.error);
		});
		const read = (name: string) =>
			new Promise((resolve, reject) => {
				const request = db.transaction(name).objectStore(name).getAll();
				request.onsuccess = () => resolve(request.result[0]);
				request.onerror = () => reject(request.error);
			});
		const rows = await Promise.all(
			['riding.sessions', 'outdoor.tracks', 'analysis.recordings'].map(read)
		);
		db.close();
		return rows;
	});
	expect(saved).toMatchObject([
		{ sport: 'run' },
		{ sport: 'run' },
		{ sport: 'run', loadMethod: 'rTSS' }
	]);
	const recording = saved[2] as {
		tss: number;
		samples: { power: number | null; grade: number | null }[];
	};
	expect(recording.samples.every((s) => s.power === null)).toBe(true);
	expect(recording.tss).toBeCloseTo(recording.samples.filter((s) => s.grade === 0).length / 36, 5);
	await page.getByRole('link', { name: 'View progress' }).click();
	await expect(page.getByRole('heading', { name: /PMC/ })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Pace curve' })).toBeVisible();
	await expect(main.locator('canvas')).toHaveCount(2);
	await expect(main).not.toContainText(/power|FTP|\bW\b/i);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
	await page.getByRole('link', { name: 'View heatmap' }).click();
	await expect(page.getByText(/GPS points\. Darker/)).toBeVisible();
	await expect(page.locator('main')).not.toContainText(/segments|uphill spans/i);
});
