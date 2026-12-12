import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { withTrainingDB } from './db';
import { captureSnapshot } from './snapshot-data';
import { browserSnapshotStore } from './snapshots';
import { encodeSnapshot } from './workers/backup.codec.worker';

afterEach(async () => deleteDB('tmw'));

it('retains the new snapshot even with identical timestamps, without nesting prior snapshots', async () => {
	const capture: typeof captureSnapshot = (db, at, reason) =>
		captureSnapshot(db, at, reason, encodeSnapshot);
	const store = browserSnapshotStore(undefined, capture);
	const at = '2026-01-01T00:00:00.000Z';
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'ride' }));
	for (let i = 0; i < 10; ++i) expect((await store.create(at, 'manual')).ok).toBe(true);
	const created = await store.create(at, 'restore');
	if (!created.ok) throw Error(created.error);

	await withTrainingDB(async (db) => {
		const snapshots = await db.getAll('persistence.snapshots');
		expect(snapshots).toHaveLength(10);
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
	const capture: typeof captureSnapshot = (db, at, reason) =>
		captureSnapshot(db, at, reason, encodeSnapshot);
	const store = browserSnapshotStore(undefined, capture);
	const later = await store.create('2026-02-01T00:00:00.000Z', 'migration');
	const earlier = await store.create('2026-01-01T00:00:00.000Z', 'manual');
	if (!later.ok || !earlier.ok) throw Error('Could not prepare snapshot fixtures.');
	expect(await store.list()).toEqual({ ok: true, value: [later.value, earlier.value] });
});
