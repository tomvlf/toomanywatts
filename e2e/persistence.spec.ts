import { expect, test } from '@playwright/test';

test('Settings shows quota and requests persistence only on user action', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 740 });
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await page.addInitScript(() => {
		let requests = 0;
		Object.defineProperties(navigator.storage, {
			estimate: {
				value: async () => ({ usage: 2_000_000, quota: 8_000_000 })
			},
			persisted: { value: async () => requests > 1 },
			persist: { value: async () => ++requests > 1 }
		});
	});
	await page.goto('/settings');
	const storage = page.getByRole('region', { name: 'Device storage' });
	await expect(storage.getByRole('status')).toContainText('2 MB of 8 MB');
	await expect(storage.getByRole('status')).toContainText('Persistent storage is not enabled.');

	const request = storage.getByRole('button', { name: 'Request persistent storage' });
	await request.focus();
	await expect(request).toBeFocused();
	await request.press('Enter');
	await expect(storage.getByRole('status')).toContainText('The browser did not grant');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

	await request.press('Enter');
	await expect(storage.getByRole('status')).toContainText('Persistent storage is enabled.');
});
