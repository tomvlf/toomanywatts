// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { readPermissions, type PermissionProbe } from './permissions';

const geolocation = { getCurrentPosition: vi.fn(), watchPosition: vi.fn() };
const query = (state: string) => ({ query: vi.fn(async () => ({ state })) });
const states = async (probe: PermissionProbe) =>
	(await readPermissions(probe)).map((row) => [row.id, row.state, row.value]);

it('says Bluetooth and location are unavailable on a browser without either API', async () => {
	const rows = await readPermissions({});
	expect(rows.map((row) => [row.id, row.state])).toEqual([
		['bluetooth', 'unsupported'],
		['location', 'unsupported']
	]);
	// Unsupported is never a dead end: each row names what still works or where to go.
	expect(rows[0].detail).toMatch(/Chrome, Edge, Opera, Brave or Samsung Internet/);
	expect(rows[0].detail).toMatch(/simulator/);
	expect(rows[1].detail).toMatch(/Indoor rides still work/);
});

it('reports Bluetooth as asked on each connect, since the browser has no site-wide grant', async () => {
	const [row] = await readPermissions({ bluetooth: { getAvailability: async () => true } });
	expect([row.state, row.value]).toEqual(['ask', 'Asked each time you connect']);
	expect(row.detail).toMatch(/stay on this device/);
});

it('reports a missing or switched-off Bluetooth adapter with the next step', async () => {
	const [row] = await readPermissions({ bluetooth: { getAvailability: async () => false } });
	expect(row.state).toBe('off');
	expect(row.detail).toMatch(/Turn Bluetooth on/);
});

it('treats a failed or missing availability check as supported rather than inventing a fault', async () => {
	const failing = await readPermissions({
		bluetooth: { getAvailability: () => Promise.reject(Error('nope')) }
	});
	const missing = await readPermissions({ bluetooth: {} });
	expect([failing[0].state, missing[0].state]).toEqual(['ask', 'ask']);
});

it('maps each location permission state to plain words', async () => {
	expect((await states({ geolocation, permissions: query('granted') }))[1]).toEqual([
		'location',
		'granted',
		'Allowed'
	]);
	expect((await states({ geolocation, permissions: query('denied') }))[1]).toEqual([
		'location',
		'denied',
		'Blocked for this site'
	]);
	expect((await states({ geolocation, permissions: query('prompt') }))[1]).toEqual([
		'location',
		'ask',
		'Not asked yet'
	]);
});

it('gives a blocked location the way back and what still works', async () => {
	const [, row] = await readPermissions({ geolocation, permissions: query('denied') });
	expect(row.detail).toMatch(/site settings/);
	expect(row.detail).toMatch(/Indoor rides still work/);
});

it('says the browser does not report location when the Permissions API is missing or fails', async () => {
	const missing = await readPermissions({ geolocation });
	const failing = await readPermissions({
		geolocation,
		permissions: { query: () => Promise.reject(Error('unsupported name')) }
	});
	expect([missing[1].state, failing[1].state]).toEqual(['unknown', 'unknown']);
	expect(missing[1].value).toBe('Not reported by this browser');
});

it('never asks for a position or a device while reading', async () => {
	const requestDevice = vi.fn();
	await readPermissions({
		bluetooth: Object.assign({ getAvailability: async () => true }, { requestDevice }),
		geolocation,
		permissions: query('prompt')
	});
	expect(requestDevice).not.toHaveBeenCalled();
	expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
	expect(geolocation.watchPosition).not.toHaveBeenCalled();
});
