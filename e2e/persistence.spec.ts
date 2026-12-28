// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { openSettings } from './settings-panel';

test('the app asks for persistent storage at launch and offers a retry only after a refusal', async ({
	page
}) => {
	await page.setViewportSize({ width: 375, height: 740 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.addInitScript(() => {
		const state = { requests: 0 };
		Object.assign(window, { persistState: state });
		Object.defineProperties(navigator.storage, {
			estimate: {
				value: async () => ({ usage: 2_000_000, quota: 8_000_000 })
			},
			persisted: { value: async () => state.requests > 1 },
			persist: { value: async () => ++state.requests > 1 }
		});
	});
	const storage = await openSettings(page, 'storage');
	await expect(storage.getByRole('status')).toContainText('2 MB / 8 MB');
	await expect(storage.getByRole('status')).toContainText('Not persistent (denied');
	expect(
		await page.evaluate(
			() => (window as unknown as { persistState: { requests: number } }).persistState.requests
		)
	).toBe(1);

	const request = storage.getByRole('button', { name: 'Make persistent' });
	await request.focus();
	await expect(request).toBeFocused();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
	await request.press('Enter');
	await expect(storage.getByRole('status')).toContainText('Persistent');
	await expect(request).toBeHidden();
});

test('already persistent storage is not requested again and offers no button', async ({ page }) => {
	await page.addInitScript(() => {
		const state = { requests: 0 };
		Object.assign(window, { persistState: state });
		Object.defineProperties(navigator.storage, {
			estimate: { value: async () => ({ usage: 1_000, quota: 8_000_000 }) },
			persisted: { value: async () => true },
			persist: { value: async () => ++state.requests > 0 }
		});
	});
	const storage = await openSettings(page, 'storage');
	await expect(storage.getByRole('status')).toContainText('Persistent');
	await expect(storage.getByRole('button', { name: 'Make persistent' })).toHaveCount(0);
	expect(
		await page.evaluate(
			() => (window as unknown as { persistState: { requests: number } }).persistState.requests
		)
	).toBe(0);
});

test('the backups panel explains switching between the app and the browser', async ({
	page
}) => {
	const backup = await openSettings(page, 'backups');
	await expect(
		backup.getByRole('heading', { name: 'Switching between the app and the browser?' })
	).toBeVisible();
	await expect(backup.getByText('Reimport your activities')).toBeVisible();
	await expect(backup.getByText('Intervals.icu sync')).toBeVisible();
});

test('exports, confirms erasure, and restores local data from Settings', async ({ page }) => {
	await page.addInitScript(() => {
		Reflect.deleteProperty(window, 'showOpenFilePicker');
	});
	await page.goto('/library');
	// A list saved for later before the database held it moves there when the app starts.
	await page.evaluate(() => localStorage.setItem('tmw:saved-workouts', '["cadence"]'));
	await page.reload();
	await page.getByRole('button', { name: 'Yours' }).click();
	await expect(page.getByText('Cadence ladder').first()).toBeVisible();
	expect(await page.evaluate(() => localStorage.getItem('tmw:saved-workouts'))).toBeNull();
	await page.getByRole('button', { name: 'Close' }).click();
	await page.getByRole('link', { name: 'Settings' }).click();
	const picker = await openSettings(page, 'devices');
	await picker.getByText('Choose type').click();
	await picker.getByRole('button', { name: 'Connect type' }).click();
	await picker.getByRole('button', { name: 'Disconnect', exact: true }).click();
	// The map behind the panels keeps showing the remembered device.
	const device = page.getByRole('switch', { name: 'Simulated trainer' });
	await expect(device).toBeVisible();
	const backup = await openSettings(page, 'backups');
	const downloaded = page.waitForEvent('download');
	await backup.getByRole('button', { name: 'Export backup' }).click();
	const download = await downloaded;
	expect(download.suggestedFilename()).toMatch(/^tmw-.*\.json\.gz$/);
	const { version, stores } = JSON.parse(
		gunzipSync(await readFile(await download.path())).toString()
	);
	expect(version).toBe(3);
	expect(stores['workouts.items']).toEqual(
		expect.arrayContaining([
			{ id: 'cadence', name: 'Cadence ladder', sport: 'Ride', steps: expect.any(Array) }
		])
	);
	expect(stores['devices.saved']).toHaveLength(1);
	expect(stores['workouts.saved']).toEqual([{ id: 'cadence', savedAt: expect.any(Number) }]);
	await expect(backup.getByRole('status')).toContainText('Backup download started');

	const erase = await openSettings(page, 'erase');
	const eraseButton = erase.getByRole('button', { name: 'Erase', exact: true });
	await eraseButton.click();
	await expect(erase.getByRole('alert')).toContainText('Type ERASE');
	await expect(device).toBeVisible();
	await erase.getByLabel('Type ERASE to confirm').fill('ERASE');
	const reloaded = page.waitForEvent('framenavigated', {
		predicate: (frame) => frame === page.mainFrame()
	});
	await eraseButton.click();
	await reloaded;
	await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
	await expect(device).toBeHidden();
	// The page comes back to the map, not to the word field.
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await openSettings(page, 'backups');

	const restore = backup.getByRole('button', { name: 'Choose file' });
	await restore.click();
	await expect(backup.getByRole('alert')).toContainText('Type RESTORE');

	await backup.getByLabel('Type RESTORE to confirm').fill('RESTORE');
	const selected = page.waitForEvent('filechooser');
	await restore.click();
	await (await selected).setFiles(await download.path());
	await expect(backup.getByRole('status')).toContainText('Backup restored: 5 data records');
	const snapshots = await openSettings(page, 'snapshots');
	await expect(snapshots.getByRole('listitem')).toContainText('restore');
	await page.reload();
	await expect(device).toBeVisible();
});

test('Settings saves, lists, and deletes a local recovery snapshot', async ({ page }) => {
	const section = await openSettings(page, 'snapshots');
	await expect(section.getByText('--', { exact: true })).toBeVisible();
	await section.getByRole('button', { name: 'Create', exact: true }).click();
	await expect(section.getByRole('status')).toHaveText('Recovery snapshot saved on this device.');
	await page.reload();
	await expect(section.getByRole('listitem')).toContainText(/manual/);
	await section.getByRole('button', { name: 'Delete', exact: true }).click();
	await expect(section.getByText('--', { exact: true })).toBeVisible();
	await expect(section.getByRole('button', { name: 'Create', exact: true })).toBeFocused();
	await page.reload();
	await expect(section.getByText('--', { exact: true })).toBeVisible();
});

test('Settings requires confirmation to restore a selected snapshot', async ({ page }) => {
	const section = await openSettings(page, 'snapshots');
	await section.getByRole('button', { name: 'Create', exact: true }).click();
	await section.getByRole('button', { name: 'Restore', exact: true }).click();
	const input = section.getByLabel('Type RESTORE to confirm');
	await expect(input).toBeFocused();
	const restore = section.getByRole('button', { name: 'Restore now' });
	await restore.click();
	await expect(section.getByRole('alert')).toContainText('Type RESTORE');
	await input.fill('RESTORE');
	await restore.click();
	await expect(section.getByRole('status')).toContainText('Snapshot restored');
	await expect(section.getByRole('listitem')).toHaveCount(2);
});
