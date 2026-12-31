// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { ConnectionDto, SavedDevice } from '$lib/contexts/devices/application/dto';
import type { IntervalsConnection, SyncStatus } from '$lib/contexts/integrations/application/dto';
import type { SnapshotInfo, StorageQuota } from '$lib/contexts/persistence/application/dto';
import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { AppStatusRow } from './app-status';
import {
	aiCard,
	analysisValue,
	appValue,
	bikeValue,
	deviceCards,
	importCard,
	intervalsCard,
	permissionsCard,
	snapshotsValue,
	storageValue,
	tilesCard
} from './live-values';
import type { PermissionRow } from './permissions';

const quota = (usageBytes: number | null, persistent: boolean) =>
	ok({ usageBytes, quotaBytes: null, persistent, lastRequest: null } as unknown as StorageQuota);
const failed = { kind: 'terrain', targetId: 'a' };
const status = (pending: number, failures: unknown[] = []) =>
	ok({ pending, failed: failures }) as Parameters<typeof analysisValue>[0];

it('shows -- until a value is read and says when it cannot be read', () => {
	for (const value of [storageValue, analysisValue, snapshotsValue, bikeValue]) {
		expect(value(null)).toBe('--');
		expect(value(err('No database.'))).toBe('Can’t read');
	}
});

it('says what the device holds in one short value per row', () => {
	expect(storageValue(quota(2_000_000, true))).toBe('2 MB');
	expect(storageValue(quota(2_000_000, false))).toBe('2 MB, not persistent');
	expect(storageValue(quota(null, true))).toBe('--');
	expect(analysisValue(status(12, [failed]))).toBe('12 left');
	expect(analysisValue(status(0, [failed, failed]))).toBe('2 failed');
	expect(analysisValue(status(0))).toBe('Done');
	expect(snapshotsValue(ok([]))).toBe('None');
	expect(snapshotsValue(ok([{}, {}] as SnapshotInfo[]))).toBe('2');
	expect(bikeValue(ok(7.8))).toBe('7.8 kg');
});

it('puts a waiting update before the offline state', () => {
	const rows = (offline: 'ready' | 'not-ready', update: 'ready' | 'none' | 'unknown') =>
		[
			{ id: 'offline', value: 'x', state: offline },
			{ id: 'update', value: null, state: update }
		] as AppStatusRow[];
	expect(appValue(null)).toBe('--');
	expect(appValue(rows('ready', 'ready'))).toBe('Update ready');
	expect(appValue(rows('ready', 'none'))).toBe('Works offline');
	expect(appValue(rows('not-ready', 'none'))).toBe('Not offline yet');
});

it('names a blocked permission and only draws a solid line for a granted one', () => {
	const row = (label: string, state: PermissionRow['state'], value: string) =>
		({ label, state, value }) as PermissionRow;
	const ask = row('Bluetooth', 'ask', 'Asked each time you connect');
	expect(permissionsCard(null)).toEqual({ on: false, text: '--' });
	expect(permissionsCard([ask])).toEqual({ on: false, text: 'Asks first' });
	expect(permissionsCard([ask, row('Location', 'granted', 'Allowed')])).toEqual({
		on: true,
		text: 'Location allowed'
	});
	expect(permissionsCard([ask, row('Location', 'denied', 'Blocked for this site')])).toEqual({
		on: false,
		text: 'Location: Blocked for this site'
	});
});

it('counts reading and saving as halves of an archive import, then says what was added', () => {
	const phase = (done: number, total = 10) => ({ done, total });
	expect(importCard(null, null).text).toBe('Strava ZIP, FIT or GPX');
	expect(importCard({ reading: null, saving: null }, null)).toEqual({
		on: true,
		text: 'Importing 0%'
	});
	expect(importCard({ reading: phase(10), saving: phase(5) }, null).text).toBe('Importing 75%');
	expect(importCard({ reading: null, saving: phase(1, 2) }, null).text).toBe('Importing 50%');
	expect(importCard({ reading: phase(0, 0), saving: null }, null).text).toBe('Importing 0%');
	expect(importCard(null, 3)).toEqual({ on: false, text: '3 imported' });
});

it('says what goes out while a connection is on, and Off when it is not', () => {
	const link = {} as IntervalsConnection;
	const sync = (lastError: string | null, refused = false) =>
		({ lastError, refused }) as SyncStatus;
	expect(intervalsCard(null, null).text).toBe('--');
	expect(intervalsCard(ok(null), null)).toEqual({ on: false, text: 'Off' });
	expect(intervalsCard(ok(link), sync(null))).toMatchObject({
		on: true,
		text: expect.stringContaining('both ways')
	});
	expect(aiCard(ok(null))).toEqual({ on: false, text: 'Off' });
	expect(aiCard(ok({} as never)).text).toContain('Your question');
	expect(tilesCard(ok({ choice: 'none', tiles: null }))).toEqual({ on: false, text: 'Off' });
	expect(tilesCard(ok({ choice: 'openstreetmap', tiles: {} as never }))).toEqual({
		on: true,
		text: 'Map area and IP address'
	});
});

it('shows a failure reason on the card itself', () => {
	const sync = { lastError: 'No connection.', refused: false } as SyncStatus;
	const link = ok({} as IntervalsConnection);
	expect(intervalsCard(link, sync)).toEqual({ on: true, text: 'No connection.', problem: true });
	// A refused key stops every sync, so nothing flows any more.
	expect(intervalsCard(link, { ...sync, refused: true }).on).toBe(false);
	expect(tilesCard(err('Storage is blocked.'))).toEqual({
		on: false,
		text: 'Storage is blocked.',
		problem: true
	});
});

const saved = (id: string, protocol: string, lastConnectedAt: number) =>
	({ id: id as ID, name: id, kind: 'hr', protocol, protocols: [], lastConnectedAt }) as SavedDevice;
const live = (id: string, state: ConnectionDto['state'], more: Partial<ConnectionDto> = {}) =>
	({
		protocol: 'ftms',
		state,
		device: { id: id as ID, name: id, kind: 'trainer', protocols: [] },
		error: null,
		notice: null,
		...more
	}) as ConnectionDto;

it('lists live devices first, then remembered ones, newest first and each once', () => {
	const { cards, more } = deviceCards(
		[live('kickr', 'connected')],
		[saved('old', 'hrs', 1), saved('kickr', 'ftms', 9), saved('new', 'hrs', 5)]
	);
	expect(cards.map(({ id, on, text }) => [id, on, text])).toEqual([
		['kickr', true, 'Trainer, connected'],
		['new', false, 'Heart rate'],
		['old', false, 'Heart rate']
	]);
	expect(more).toBe(0);
});

it('counts the devices that do not fit', () => {
	const many = Array.from({ length: 6 }, (_, i) => saved(`d${i}`, 'hrs', i));
	expect(deviceCards([], many)).toMatchObject({ cards: { length: 4 }, more: 2 });
});

it('marks trouble, lost links, the simulator and retired devices in words', () => {
	const only = (rows: ConnectionDto[], known: SavedDevice[] = []) =>
		deviceCards(rows, known).cards[0];
	expect(only([live('t', 'connected', { notice: 'Start refused.' })])).toMatchObject({
		on: true,
		text: 'Start refused.',
		problem: true
	});
	expect(only([live('t', 'reconnecting')])).toMatchObject({
		on: false,
		text: 'Trainer, reconnecting'
	});
	expect(only([live('t', 'connected', { protocol: 'simulator' })])!.text).toBe(
		'Simulated, connected'
	);
	expect(
		only([live('hr', 'disconnected', { error: 'Out of range.' })], [saved('hr', 'hrs', 1)])
	).toMatchObject({ on: false, text: 'Out of range.', problem: true });
	expect(only([], [saved('kickr', 'wcps', 1)])).toMatchObject({
		usable: false,
		text: 'No longer supported'
	});
});
