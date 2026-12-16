// SPDX-License-Identifier: Apache-2.0
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';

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
	await page.goto('/settings');
	const storage = page.getByRole('region', { name: 'Device storage' });
	await expect(storage.getByRole('status')).toContainText('2 MB of 8 MB');
	await expect(storage.getByRole('status')).toContainText(
		'The browser did not grant persistent storage (asked'
	);
	await expect(storage).toContainText('Installing the app makes the browser more likely');
	expect(
		await page.evaluate(() => (window as unknown as { persistState: { requests: number } }).persistState.requests)
	).toBe(1);

	const request = storage.getByRole('button', { name: 'Request persistent storage' });
	await request.focus();
	await expect(request).toBeFocused();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
	await request.press('Enter');
	await expect(storage.getByRole('status')).toContainText('Persistent storage is enabled.');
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
	await page.goto('/settings');
	const storage = page.getByRole('region', { name: 'Device storage' });
	await expect(storage.getByRole('status')).toContainText('Persistent storage is enabled.');
	await expect(storage.getByRole('button', { name: 'Request persistent storage' })).toHaveCount(0);
	expect(
		await page.evaluate(() => (window as unknown as { persistState: { requests: number } }).persistState.requests)
	).toBe(0);
});

test('exports, confirms erasure, and restores local data from Settings', async ({ page }) => {
	await page.addInitScript(() => {
		Reflect.deleteProperty(window, 'showOpenFilePicker');
	});
	await page.goto('/library');
	await expect(page.getByText('Cadence ladder')).toBeVisible();
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByText('Advanced: choose the type').click();
	await page.getByRole('button', { name: 'Connect this type' }).click();
	const devices = page.getByRole('heading', { name: 'Known devices' });
	await expect(devices).toBeVisible();
	await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
	const backup = page.getByRole('region', { name: 'Backups' });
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
	await expect(backup.getByRole('status')).toContainText('Backup download started');

	const erase = page.getByRole('region', { name: 'Erase local data' });
	const eraseButton = erase.getByRole('button', { name: 'Erase all local data' });
	await eraseButton.click();
	await expect(erase.getByRole('alert')).toContainText('Type ERASE');
	await expect(devices).toBeVisible();
	await erase.getByLabel('Type ERASE to erase all local data').fill('ERASE');
	const reloaded = page.waitForEvent('framenavigated', {
		predicate: (frame) => frame === page.mainFrame()
	});
	await eraseButton.click();
	await reloaded;
	await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
	await expect(devices).toBeHidden();

	const restore = backup.getByRole('button', { name: 'Choose backup and restore' });
	await restore.click();
	await expect(backup.getByRole('alert')).toContainText('Type RESTORE');

	await backup.getByLabel('Type RESTORE to restore a backup').fill('RESTORE');
	const selected = page.waitForEvent('filechooser');
	await restore.click();
	await (await selected).setFiles(await download.path());
	await expect(backup.getByRole('status')).toContainText('Backup restored: 4 data records');
	await expect(
		page.getByRole('region', { name: 'Recovery snapshots' }).getByRole('listitem')
	).toContainText('restore');
	await page.reload();
	await expect(devices).toBeVisible();
});

test('Settings saves, lists, and deletes a local recovery snapshot', async ({ page }) => {
	await page.goto('/settings');
	const section = page.getByRole('region', { name: 'Recovery snapshots' });
	await expect(section.getByText('No recovery snapshots yet.')).toBeVisible();
	await section.getByRole('button', { name: 'Create snapshot' }).click();
	await expect(section.getByRole('status')).toHaveText('Recovery snapshot saved on this device.');
	await page.reload();
	await expect(section.getByRole('listitem')).toContainText(/manual, \d+ bytes/);
	await section.getByRole('button', { name: 'Delete snapshot' }).click();
	await expect(section.getByText('No recovery snapshots yet.')).toBeVisible();
	await expect(section.getByRole('button', { name: 'Create snapshot' })).toBeFocused();
	await page.reload();
	await expect(section.getByText('No recovery snapshots yet.')).toBeVisible();
});

test('Settings requires confirmation to restore a selected snapshot', async ({ page }) => {
	await page.goto('/settings');
	const section = page.getByRole('region', { name: 'Recovery snapshots' });
	await section.getByRole('button', { name: 'Create snapshot' }).click();
	await section.getByRole('button', { name: 'Restore snapshot', exact: true }).click();
	const input = section.getByLabel('Type RESTORE to restore a snapshot');
	await expect(input).toBeFocused();
	const restore = section.getByRole('button', { name: 'Restore selected snapshot' });
	await restore.click();
	await expect(section.getByRole('alert')).toContainText('Type RESTORE');
	await input.fill('RESTORE');
	await restore.click();
	await expect(section.getByRole('status')).toContainText('Snapshot restored');
	await expect(section.getByRole('listitem')).toHaveCount(2);
});
