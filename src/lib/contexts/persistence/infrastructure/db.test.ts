// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { backupStores, localOnlyStores, migrationsStore } from '../domain/model';
import {
	VERSION,
	migrationLog,
	onUpgradeBlocked,
	openTrainingDB,
	upgradeNeedsCheckpoint,
	withTrainingDB,
	type Schema
} from './db';
import { captureSnapshot } from './snapshot-data';
import { openBackupEncoder } from './workers/backup.codec.worker';
import { gunzipSync } from 'node:zlib';

const appliedAt = '2026-01-01T00:00:00.000Z';
const open = () =>
	openTrainingDB(fixedClock(Date.parse(appliedAt)), (db, at, reason) =>
		captureSnapshot(db, at, reason, openBackupEncoder)
	);
const legacyMigrations = import.meta.glob<{ migrate(db: Awaited<ReturnType<typeof open>>): void }>(
	'../migrations/*-001.ts',
	{ eager: true }
);

afterEach(async () => deleteDB('tmw'));

it('applies append-only migrations in filename order and timestamps each one', async () => {
	const create = vi.spyOn(IDBDatabase.prototype, 'createObjectStore');
	try {
		await withTrainingDB(async (db) => {
			expect([...db.objectStoreNames].sort()).toEqual([...backupStores, ...localOnlyStores].sort());
			expect([...db.transaction('coaching.audit').store.indexNames]).toContain('planId');
			expect([...db.transaction('coaching.plan').store.indexNames]).toContain('generatedAt');
			expect([...db.transaction('outdoor.tracks').store.indexNames]).toContain('identity');
			expect([...db.transaction('analysis.namedAttempts').store.indexNames]).toContain('trackId');
			expect([...db.transaction('analysis.namedAttempts').store.indexNames]).toContain(
				'namedClimbId'
			);
			expect([...db.transaction('analysis.climbs').store.indexNames]).toContain('groupId');
			expect([...db.transaction('analysis.jobs').store.indexNames]).toContain('state');
			expect([...db.transaction('analysis.recordings').store.indexNames]).toContain('trackId');
			expect([...db.transaction('riding.sessions').store.indexNames]).toContain('recordingId');
			expect([...db.transaction('riding.sessions').store.indexNames]).toContain('workoutId');
		}, open);
		expect(create.mock.calls.map(([name]) => name)).toEqual([
			'ai-chat.conversations',
			'analysis.recordings',
			'analysis.wellness',
			'analysis.coverage',
			'analysis.climbs',
			'analysis.segments',
			'analysis.heatmap',
			'analysis.thresholds',
			'analysis.jobs',
			'analysis.samples',
			'analysis.heatmapLines',
			'analysis.namedAttempts',
			'analysis.athleteClimbs',
			'analysis.morning',
			'analysis.heatmapMaps',
			'analysis.digests',
			'analysis.wishes',
			'analysis.deleted',
			'coaching.plan',
			'coaching.audit',
			'devices.saved',
			'outdoor.tracks',
			'outdoor.routes',
			'persistence.snapshots',
			migrationsStore,
			'riding.sessions',
			'riding.checkpoints',
			'workouts.items',
			'workouts.saved'
		]);
		const entries = await migrationLog(open).list();
		expect(entries).toMatchObject({
			ok: true,
			value: expect.arrayContaining([
				{ name: 'analysis-002.ts', appliedAt },
				{ name: 'coaching-002.ts', appliedAt },
				{ name: 'coaching-003.ts', appliedAt },
				{ name: 'coaching-004.ts', appliedAt },
				{ name: 'persistence-002.ts', appliedAt }
			])
		});
	} finally {
		create.mockRestore();
	}
});

it('upgrades v8 in place without rerunning or dating historical migrations', async () => {
	const db = await openDB<Schema>('tmw', 8, {
		upgrade(db) {
			const legacy = db.createObjectStore('migrations');
			for (const [path, migration] of Object.entries(legacyMigrations)) {
				migration.migrate(db);
				void legacy.add(path, path);
			}
		}
	});
	await db.put('devices.saved', { id: 'existing' });
	await db.put('riding.sessions', { id: 'legacy' });
	await db.put('analysis.recordings', { id: 'future', sport: 'hike' });
	const samples = [{ at: 1, power: 200, speedMps: null, grade: null, hr: null, cadence: null }];
	await db.put('analysis.recordings', { id: 'ride', sport: 'ride', recordedAt: 1, samples });
	await db.put('outdoor.tracks', { id: 'track', points: [] });
	await db.put('workouts.items', { id: 'tempo', name: 'Tempo', sport: 'Run', steps: [] });
	db.close();

	await withTrainingDB(async (current) => {
		expect(current.objectStoreNames.contains('migrations')).toBe(false);
		expect(await current.get('devices.saved', 'existing')).toEqual({ id: 'existing' });
		expect(await current.get('riding.sessions', 'legacy')).toEqual({ id: 'legacy', sport: 'ride' });
		expect(await current.get('analysis.recordings', 'future')).toMatchObject({ sport: 'hike' });
		// analysis-007 moves inline samples to their own store and leaves the summary row.
		expect(await current.get('analysis.recordings', 'ride')).toEqual({
			id: 'ride',
			sport: 'ride',
			recordedAt: 1
		});
		expect(await current.get('analysis.samples', 'ride')).toEqual({ id: 'ride', samples });
		expect(await current.get('analysis.samples', 'future')).toBeUndefined();
		expect(await current.get('outdoor.tracks', 'track')).toMatchObject({ sport: 'ride' });
		expect(await current.get('workouts.items', 'tempo')).toMatchObject({ sport: 'Run' });
		expect(await current.get(migrationsStore, 'persistence-003.ts')).toMatchObject({ appliedAt });
		expect(await current.get(migrationsStore, 'devices-001.ts')).toEqual({
			name: 'devices-001.ts',
			appliedAt: null
		});
		expect(await current.get(migrationsStore, 'persistence-002.ts')).toEqual({
			name: 'persistence-002.ts',
			appliedAt
		});
		const [checkpoint] = await current.getAll('persistence.snapshots');
		expect(checkpoint).toMatchObject({ reason: 'migration', at: appliedAt });
		expect(JSON.parse(gunzipSync(checkpoint.bytes).toString()).stores['devices.saved']).toEqual([
			{ id: 'existing' }
		]);
	}, open);
});

it('never reruns a migration whose version was renumbered after it applied', async () => {
	// A device upgraded while persistence-002 was still version 9: the log store and
	// its entry already exist, but the database version predates the renumber to 31.
	const db = await openDB<Schema>('tmw', 30, {
		upgrade(db) {
			db.createObjectStore(migrationsStore, { keyPath: 'name' });
			// Stores every device at this version has, which later migrations clear.
			for (const name of [
				'analysis.recordings',
				'analysis.climbs',
				'analysis.segments',
				'analysis.jobs'
			] as const)
				db.createObjectStore(name, { keyPath: 'id' });
		}
	});
	await db.put(migrationsStore, {
		name: 'persistence-002.ts',
		appliedAt: '2025-06-01T00:00:00.000Z'
	});
	db.close();

	const create = vi.spyOn(IDBDatabase.prototype, 'createObjectStore');
	try {
		await withTrainingDB(async (current) => {
			expect(current.version).toBe(VERSION);
			// The original entry keeps its date: the migration did not rerun.
			expect(await current.get(migrationsStore, 'persistence-002.ts')).toEqual({
				name: 'persistence-002.ts',
				appliedAt: '2025-06-01T00:00:00.000Z'
			});
		}, open);
		// Later migrations may add their own stores; this one is never created again.
		expect(create.mock.calls.map(([name]) => name)).not.toContain(migrationsStore);
	} finally {
		create.mockRestore();
	}
});

it('shares one connection across operations and reopens after another tab closes it', async () => {
	const opens = vi.spyOn(globalThis.indexedDB, 'open');
	try {
		for (let index = 0; index < 10; index++)
			await withTrainingDB((db) => db.put('devices.saved', { id: `device-${index}` }));
		expect(opens).toHaveBeenCalledOnce();
		// Deleting the database (another tab's erase or upgrade) closes it; the next use reopens.
		await deleteDB('tmw');
		expect(await withTrainingDB((db) => db.count('devices.saved'))).toBe(0);
		expect(opens).toHaveBeenCalledTimes(2);
	} finally {
		opens.mockRestore();
	}
});

it('says when an upgrade waits for another tab, and finishes once that tab lets go', async () => {
	// Another tab still runs an older build and holds its connection open.
	const older = await openDB<Schema>('tmw', 8, {
		upgrade(db) {
			const legacy = db.createObjectStore('migrations');
			for (const [path, migration] of Object.entries(legacyMigrations)) {
				migration.migrate(db);
				void legacy.add(path, path);
			}
		}
	});
	const heard = vi.fn();
	const stop = onUpgradeBlocked(heard);
	try {
		const pending = open();
		await vi.waitFor(() => expect(heard).toHaveBeenCalledOnce());
		older.close();
		const upgraded = await pending;
		expect(upgraded.version).toBeGreaterThan(8);
		upgraded.close();
	} finally {
		stop();
		older.close();
	}
});

it('skips the recovery checkpoint when no pending migration rewrites a kept row', async () => {
	// From version 18 on, migrations only add stores or indexes, or clear derived caches the
	// queue rebuilds from the tracks (analysis-008, analysis-009).
	for (const from of [18, 19, 20, 21, 22, 23, 24, 27, 33])
		expect(upgradeNeedsCheckpoint(from)).toBe(false);
	// analysis-007 (version 18) moves samples out of every recording row.
	expect(upgradeNeedsCheckpoint(17)).toBe(true);
	// A fresh database has nothing to protect.
	expect(upgradeNeedsCheckpoint(0)).toBe(false);
});
