// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { buildValue, readAppStatus, type AppProbe } from './app-status';

const worker = (controller: unknown, waiting: unknown): AppProbe['serviceWorker'] => ({
	controller,
	getRegistration: async () => ({ waiting })
});
const build = { sha: '44ed74c3', date: '2026-12-30' };
const values = async (probe: AppProbe) =>
	(await readAppStatus(probe, build)).map((row) => [row.id, row.value]);

it('reports an installed, offline-ready app with no update waiting', async () => {
	expect(await values({ installed: true, serviceWorker: worker({}, null) })).toEqual([
		['version', '44ed74c3 · 30 Dec 2026'],
		['install', 'Yes'],
		['offline', 'Ready'],
		['update', 'None waiting']
	]);
});

it('names the build so two installs can be compared', () => {
	expect(buildValue(build)).toBe('44ed74c3 · 30 Dec 2026');
	expect(buildValue({ sha: '44ed74c3', date: null })).toBe('44ed74c3');
	expect(buildValue({ sha: null, date: '2026-12-30' })).toBe('30 Dec 2026');
});

it('shows -- for a build whose commit is unknown, never an invented one', async () => {
	const [version] = await readAppStatus({ installed: true }, { sha: null, date: null });
	expect(version.value).toBeNull();
});

it('points a browser tab to the shell’s Install app button', async () => {
	const [, install] = await readAppStatus({ installed: false, serviceWorker: worker({}, null) }, build);
	expect(install.value).toBe('No');
	expect(install.detail).toMatch(/Install app at the top/);
});

it('says offline is not ready before the service worker controls the page', async () => {
	const [, , offline] = await readAppStatus(
		{ installed: false, serviceWorker: worker(null, null) },
		build
	);
	expect(offline.value).toBe('Not ready yet');
	expect(offline.detail).toMatch(/Reload once while online/);
});

it('points a waiting update to the shell button, which never applies it mid-ride', async () => {
	const [, , , update] = await readAppStatus(
		{ installed: true, serviceWorker: worker({}, {}) },
		build
	);
	expect(update.value).toBe('Ready to apply');
	expect(update.detail).toMatch(/Apply update at the top/);
	expect(update.detail).toMatch(/never during a ride/);
});

it('shows -- when the browser fails to report the registration, never "up to date"', async () => {
	const [, , , update] = await readAppStatus(
		{
			installed: true,
			serviceWorker: { controller: {}, getRegistration: () => Promise.reject(Error('blocked')) }
		},
		build
	);
	expect(update.value).toBeNull();
});

it('drops the update row and says pages need a connection without service workers', async () => {
	expect(await values({ installed: false })).toEqual([
		['version', '44ed74c3 · 30 Dec 2026'],
		['install', 'No'],
		['offline', 'Not available']
	]);
});
