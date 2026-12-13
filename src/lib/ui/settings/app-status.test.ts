// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readAppStatus, type AppProbe } from './app-status';

const worker = (controller: unknown, waiting: unknown): AppProbe['serviceWorker'] => ({
	controller,
	getRegistration: async () => ({ waiting })
});
const values = async (probe: AppProbe) =>
	(await readAppStatus(probe)).map((row) => [row.id, row.value]);

it('reports an installed, offline-ready app with no update waiting', async () => {
	expect(await values({ installed: true, serviceWorker: worker({}, null) })).toEqual([
		['install', 'Yes'],
		['offline', 'Ready'],
		['update', 'None waiting']
	]);
});

it('points a browser tab to the shell’s Install app button', async () => {
	const [install] = await readAppStatus({ installed: false, serviceWorker: worker({}, null) });
	expect(install.value).toBe('No, running in a browser tab');
	expect(install.detail).toMatch(/Install app appears at the top/);
});

it('says offline is not ready before the service worker controls the page', async () => {
	const [, offline] = await readAppStatus({ installed: false, serviceWorker: worker(null, null) });
	expect(offline.value).toBe('Not ready yet');
	expect(offline.detail).toMatch(/Reload once while online/);
});

it('names what works offline and what waits for a connection', async () => {
	const [, offline] = await readAppStatus({ installed: true, serviceWorker: worker({}, null) });
	expect(offline.detail).toMatch(/Training, history and analysis work/);
	expect(offline.detail).toMatch(/Uploads, AI chat and new map tiles wait/);
});

it('points a waiting update to the shell button, which never applies it mid-ride', async () => {
	const [, , update] = await readAppStatus({ installed: true, serviceWorker: worker({}, {}) });
	expect(update.value).toBe('Ready to apply');
	expect(update.detail).toMatch(/Apply update at the top/);
	expect(update.detail).toMatch(/never applied during a ride/);
});

it('shows -- when the browser fails to report the registration, never "up to date"', async () => {
	const [, , update] = await readAppStatus({
		installed: true,
		serviceWorker: { controller: {}, getRegistration: () => Promise.reject(Error('blocked')) }
	});
	expect(update.value).toBeNull();
});

it('drops the update row and says pages need a connection without service workers', async () => {
	expect(await values({ installed: false })).toEqual([
		['install', 'No, running in a browser tab'],
		['offline', 'Not available in this browser']
	]);
});
