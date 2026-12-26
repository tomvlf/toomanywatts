// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	ANALYSIS_VERSION,
	PERFORMANCE_VERSION,
	pendingJob,
	type AnalysisJob
} from '$lib/contexts/analysis/domain/jobs';
import { migrationsStore } from '../domain/model';
import { openTrainingDB, withTrainingDB, type Schema } from './db';
import { captureSnapshot } from './snapshot-data';
import { openBackupEncoder } from './workers/backup.codec.worker';

afterEach(async () => deleteDB('tmw'));

const appliedAt = '2026-12-14T00:00:00.000Z';
const clock = fixedClock(Date.parse(appliedAt));
const open = () =>
	openTrainingDB(clock, (db, at, reason) => captureSnapshot(db, at, reason, openBackupEncoder));

type Migration = {
	version?: number;
	migrate(
		db: IDBPDatabase<Schema>,
		tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
	): void | Promise<void>;
};
const migrations = import.meta.glob<Migration>('../migrations/*.ts', { eager: true });

/** The database as the last release before climbs were grouped by their own path (v20). */
async function openBeforeRegroup() {
	const before = Object.keys(migrations)
		.sort()
		.map((path) => migrations[path])
		.filter((migration) => (migration.version ?? 8) <= 20);
	return openDB<Schema>('tmw', 20, {
		upgrade(db, _from, _to, tx) {
			void (async () => {
				for (const migration of before) await migration.migrate(db, tx);
			})();
		}
	});
}

it('clears climbs linked to whole-ride segments so every track is analyzed again', async () => {
	const db = await openBeforeRegroup();
	const performanceDone: AnalysisJob = {
		...pendingJob('performance', 'ride', 1),
		state: 'done',
		version: PERFORMANCE_VERSION,
		sport: 'ride',
		recordedAt: 1,
		thresholdSource: 'none'
	};
	await db.put('analysis.jobs', performanceDone);
	await db.put('analysis.jobs', {
		...pendingJob('terrain', 'track-1', 1),
		state: 'done',
		version: ANALYSIS_VERSION
	});
	await db.put('analysis.segments', { id: 'route' });
	// What the old analysis stored: a climb carrying its ride's whole-route segment link.
	await db.put('analysis.climbs', {
		id: 'track-1:10-90',
		trackId: 'track-1',
		segmentId: 'route',
		startIdx: 10,
		endIdx: 90,
		startM: 100,
		endM: 900,
		lengthM: 800,
		gain: 40,
		loss: 0,
		avgGrade: 5,
		steepest100: null,
		steepest500: null,
		steepest1000: null,
		fiets: 0.2,
		category: null,
		polyline: []
	} as never);
	db.close();

	await withTrainingDB(async (current) => {
		expect(current.version).toBeGreaterThanOrEqual(21);
		expect(await current.getAll('analysis.climbs')).toEqual([]);
		// The segments themselves are gone: no page ever showed them.
		expect([...current.objectStoreNames]).not.toContain('analysis.segments');
		// Only derived rows were cleared: no checkpoint of the whole history.
		expect(await current.getAll('persistence.snapshots')).toEqual([]);
		expect(await current.getAll('analysis.jobs')).toEqual([performanceDone]);
		expect(await current.get(migrationsStore, 'analysis-009.ts')).toEqual({
			name: 'analysis-009.ts',
			appliedAt
		});
		// The later rebuild for new detection rules clears the same derived rows.
		expect(await current.get(migrationsStore, 'analysis-016.ts')).toBeDefined();
	}, open);
});
