// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { withTrainingDB } from './db';
import { captureSnapshot } from './snapshot-data';
import { browserSnapshotStore } from './snapshots';
import { snapshotLimit } from '../domain/model';
import { restored } from './__fixtures__/restored';
import { decodeSnapshot, openBackupEncoder } from './workers/backup.codec.worker';

afterEach(async () => deleteDB('tmw'));
const at = '2026-01-01T00:00:00.000Z';
const capture: typeof captureSnapshot = (db, at, reason) =>
	captureSnapshot(db, at, reason, openBackupEncoder);

it('retains the new snapshot even with identical timestamps, without nesting prior snapshots', async () => {
	const store = browserSnapshotStore(undefined, capture);
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'ride' }));
	for (let i = 0; i < snapshotLimit; ++i) expect((await store.create(at, 'manual')).ok).toBe(true);
	const created = await store.create(at, 'restore');
	if (!created.ok) throw Error(created.error);

	await withTrainingDB(async (db) => {
		const snapshots = await db.getAll('persistence.snapshots');
		expect(snapshots).toHaveLength(snapshotLimit);
		const last = await db.get('persistence.snapshots', created.value.id);
		expect(last).toBeDefined();
		if (!last) throw Error('The new snapshot was pruned.');
		expect(last.sha256).toBe(createHash('sha256').update(last.bytes).digest('hex'));
		expect(JSON.parse(gunzipSync(last.bytes).toString()).stores).toMatchObject({
			'riding.sessions': [{ id: 'ride' }],
			'persistence.snapshots': [],
			'persistence.migrations': []
		});
	});
});

it('lists the newest snapshot first without returning compressed bytes', async () => {
	const store = browserSnapshotStore(undefined, capture);
	const later = await store.create('2026-02-01T00:00:00.000Z', 'migration');
	const earlier = await store.create('2026-01-01T00:00:00.000Z', 'manual');
	if (!later.ok || !earlier.ok) throw Error('Could not prepare snapshot fixtures.');
	expect(await store.list()).toEqual({ ok: true, value: [later.value, earlier.value] });
});

it('restores the selected snapshot, retaining history and the previous current data', async () => {
	const store = browserSnapshotStore(undefined, capture, decodeSnapshot);
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'captured' }));
	const saved = await store.create(at, 'manual');
	if (!saved.ok) throw Error(saved.error);
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'new' }));

	const result = await store.restore(saved.value.id, '2026-02-01T00:00:00.000Z');
	expect(result).toMatchObject({ ok: true, value: { records: 1 } });
	if (!result.ok) throw Error(result.error);
	await withTrainingDB(async (db) => {
		expect(await db.getAll('riding.sessions')).toEqual([{ id: 'captured', sport: 'ride' }]);
		expect(await db.get('persistence.snapshots', saved.value.id)).toBeDefined();
		const checkpoint = await db.get('persistence.snapshots', result.value.checkpointId);
		if (!checkpoint) throw Error('Missing pre-restore checkpoint.');
		expect((await restored(await decodeSnapshot(checkpoint))).data['riding.sessions']).toEqual([
			{ id: 'captured', sport: 'ride' },
			{ id: 'new', sport: 'ride' }
		]);
	});
});

it('does not replace records or create a checkpoint if the snapshot digest is wrong', async () => {
	const store = browserSnapshotStore(undefined, capture, decodeSnapshot);
	const saved = await store.create(at, 'manual');
	if (!saved.ok) throw Error(saved.error);
	await withTrainingDB(async (db) => {
		const snapshot = await db.get('persistence.snapshots', saved.value.id);
		if (!snapshot) throw Error('Missing snapshot fixture.');
		await db.put('persistence.snapshots', { ...snapshot, sha256: '0'.repeat(64) });
		await db.put('outdoor.tracks', { id: 'keep', points: [] });
	});
	expect(await store.restore(saved.value.id, at)).toEqual({
		ok: false,
		error: expect.stringContaining('snapshot checksum does not match')
	});
	await withTrainingDB(async (db) => {
		expect(await db.getAll('outdoor.tracks')).toEqual([{ id: 'keep', points: [] }]);
		expect(await db.count('persistence.snapshots')).toBe(1);
	});
});

it('deletes the selected snapshot once and reports a stale selection', async () => {
	const store = browserSnapshotStore(undefined, capture);
	const kept = await store.create(at, 'manual');
	const removed = await store.create('2026-02-01T00:00:00.000Z', 'manual');
	if (!kept.ok || !removed.ok) throw Error('Could not prepare snapshot fixtures.');
	expect(await store.delete(removed.value.id)).toEqual({ ok: true, value: undefined });
	expect(await store.list()).toEqual({ ok: true, value: [kept.value] });
	expect(await store.delete(removed.value.id)).toEqual({
		ok: false,
		error: 'Recovery snapshot not found.'
	});
});
