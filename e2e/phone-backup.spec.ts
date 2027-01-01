// SPDX-License-Identifier: Apache-2.0
/** The choice to let Android's own backup take the data along, and the copy on a new phone. */
import { expect, test, type Page } from '@playwright/test';
import { gunzipSync } from 'node:zlib';
import { openSettings } from './settings-panel';

/** One phone's folder for Android's backup, kept outside the page like the native side does. */
async function phoneWith(page: Page, folder: { file: Buffer | null }) {
	let draft = Buffer.alloc(0);
	let on = false;
	let at = Date.now();
	await page.exposeFunction('nativeCopy', (method: string, options: Record<string, never>) => {
		if (method === 'info') return { bytes: folder.file?.length ?? null, at: folder.file && at, on };
		if (method === 'choose') on = options['on'];
		if (method === 'begin') draft = Buffer.alloc(0);
		if (method === 'append') draft = Buffer.concat([draft, Buffer.from(options['data'], 'base64')]);
		if (method === 'commit') {
			folder.file = draft;
			at = Number(options['at']);
		}
		if (method === 'remove') {
			folder.file = null;
			on = false;
		}
		if (method === 'read') {
			const from = Number(options['offset']);
			const part = folder.file!.subarray(from, from + Number(options['length']));
			return { data: part.toString('base64') };
		}
		return undefined;
	});
	await page.addInitScript(() => {
		const native = (window as never as { nativeCopy: (...args: unknown[]) => unknown }).nativeCopy;
		const names = ['info', 'choose', 'begin', 'append', 'commit', 'remove', 'read'];
		const plugin = Object.fromEntries(
			names.map((name) => [name, (options: unknown) => native(name, options ?? {})])
		);
		Object.assign(window, { Capacitor: { Plugins: { PhoneBackup: plugin } } });
	});
}
const TOGGLE = "Include my data in Android's backup";

test('a browser offers no Android backup', async ({ page }) => {
	const panel = await openSettings(page, 'backups');
	await expect(panel.getByRole('button', { name: 'Export backup' })).toBeVisible();
	await expect(panel.getByRole('checkbox', { name: TOGGLE })).toHaveCount(0);
});

test('nothing is copied before the switch is on; a new phone restores the copy', async ({
	page,
	browser
}) => {
	await page.setViewportSize({ width: 375, height: 740 });
	const folder = { file: null as Buffer | null };
	await phoneWith(page, folder);
	await page.addInitScript(() => localStorage.setItem('tmw.secret-test', 'never-copy-this'));
	const panel = await openSettings(page, 'backups');
	const toggle = panel.getByRole('checkbox', { name: TOGGLE });
	await expect(toggle).toBeEnabled();
	await expect(toggle).not.toBeChecked();
	expect(folder.file).toBeNull();

	await toggle.check();
	await expect(panel.getByText(/^Copy of /)).toBeVisible();
	const text = gunzipSync(folder.file!).toString();
	expect(JSON.parse(text).version).toBe(3);
	expect(text).not.toContain('never-copy-this');
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

	const other = await (await browser.newContext({ ignoreHTTPSErrors: true })).newPage();
	const moved = { file: folder.file };
	await phoneWith(other, moved);
	await other.goto(new URL('/calendar', page.url()).href);
	await other.getByRole('link', { name: 'Restore', exact: true }).click();
	const found = other.getByRole('dialog', { name: 'Backups', exact: true });
	await expect(found.getByText('A copy came along from your other phone.')).toBeVisible();
	const button = found.getByRole('button', { name: 'Restore this copy' });
	await button.click();
	await expect(found.getByRole('alert')).toContainText('Type RESTORE');
	await found.getByLabel('Type RESTORE to confirm').first().fill('RESTORE');
	await button.click();
	await expect(found.getByText(/^Backup restored/)).toBeVisible();
	await expect(found.getByRole('checkbox', { name: TOGGLE })).toBeChecked();
	await other.context().close();

	await toggle.uncheck();
	await expect.poll(() => folder.file).toBeNull();
	await expect(toggle).not.toBeChecked();
});

test('a copy from another phone goes only after a second tap', async ({ page }) => {
	const folder = { file: Buffer.from('old') as Buffer | null };
	await phoneWith(page, folder);
	const panel = await openSettings(page, 'backups');
	await panel.getByRole('button', { name: 'Delete this copy' }).click();
	expect(folder.file).not.toBeNull();
	await panel.getByRole('button', { name: 'Tap again to delete it for good' }).click();
	await expect(panel.getByRole('checkbox', { name: TOGGLE })).not.toBeChecked();
	expect(folder.file).toBeNull();
});
