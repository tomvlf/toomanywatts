// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok, type ID } from '$lib/shared-kernel/types';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import {
	memoryClimbRepository,
	memorySegmentRepository,
	type SegmentRepository,
	type StoredSegment
} from '$lib/contexts/analysis/domain/ports';
import {
	ANALYSIS_VERSION,
	PERFORMANCE_VERSION,
	pendingJob,
	type AnalysisJob
} from '$lib/contexts/analysis/domain/jobs';
import { MemoryRecordingRepository } from '$lib/contexts/analysis/domain/memory';
import { analyzeTrackTerrain } from '$lib/contexts/analysis/domain/terrain/analyze';
import {
	AnalyzeTrackTerrain,
	type TerrainCompute
} from '$lib/contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain';
import { RunAnalysisQueue } from '$lib/contexts/analysis/application/use-cases/jobs/RunAnalysisQueue';
import { migrationsStore } from '../domain/model';
import { openTrainingDB, withTrainingDB, type Schema } from './db';
import { captureSnapshot } from './snapshot-data';
import { openBackupEncoder } from './workers/backup.codec.worker';
import { analysisJobRepository } from './repositories/analysis-jobs.idb';
import { climbRepository, segmentRepository } from './repositories/terrain.idb';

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

/** The database as the last release before the ledger rebuild left it (v19). */
async function openBeforeRebuild() {
	const before = Object.keys(migrations)
		.sort()
		.map((path) => migrations[path])
		.filter((migration) => (migration.version ?? 8) <= 19);
	return openDB<Schema>('tmw', 19, {
		upgrade(db, _from, _to, tx) {
			void (async () => {
				for (const migration of before) await migration.migrate(db, tx);
			})();
		}
	});
}

const LAT = 51;
const M_PER_DEGREE = (Math.PI * 6_371_000) / 180;
const north = (metres: number) => metres / M_PER_DEGREE;
const east = (metres: number) => metres / (M_PER_DEGREE * Math.cos((LAT * Math.PI) / 180));

/** A saved, flat, 1 km east-west ride at 51°N, `offsetM` north of the reference road. */
function road(id: ID, startedAt: number, offsetM: number, secondsPerFix: number): Track {
	return {
		id,
		sport: 'ride',
		startedAt,
		status: 'saved',
		segments: [
			{
				points: Array.from({ length: 101 }, (_, i) => ({
					lat: LAT + north(offsetM),
					lng: 4 + east(i * 10),
					at: startedAt + i * secondsPerFix * 1000,
					elevation: 10,
					accuracy: null,
					speedMps: null,
					grade: null,
					paused: false
				}))
			}
		]
	};
}

// Track IDs sort against start order, so a ledger built in ID order would differ.
const first = road('track-z', Date.parse('2026-03-01T08:00:00Z'), 0, 2);
// A parallel road 40 m north: before the fix it read as ~25 m and joined the first segment.
const parallel = road('track-m', Date.parse('2026-04-01T08:00:00Z'), 40, 2);
// The first road again, 8 m off and slower: a real repeat of the first segment.
const repeat = road('track-a', Date.parse('2026-05-01T08:00:00Z'), -8, 3);
const tracks = [first, parallel, repeat];

/** The production compute is the same domain function, in a worker holding the segments. */
const computeWith =
	(segments: SegmentRepository): TerrainCompute =>
	async (request) =>
		analyzeTrackTerrain(
			request.points,
			(await segments.list()).map(({ id, points }) => ({ id, points }))
		);

/** Segment IDs are random: compare geometry, length and rides in a stable order. */
const ledger = (segments: readonly StoredSegment[]) =>
	segments
		.map(({ points, lengthM, rides }) => ({
			points,
			lengthM,
			rides: [...rides].sort((a, b) => a.startedAt - b.startedAt)
		}))
		.sort((a, b) => a.rides[0].startedAt - b.rides[0].startedAt);

/** A fresh analysis: every track, in start order, against an initially empty ledger. */
async function freshLedger() {
	const segments = memorySegmentRepository();
	const analyze = AnalyzeTrackTerrain({
		readTrack: async (id) => tracks.find((track) => track.id === id),
		climbs: memoryClimbRepository(),
		segments,
		compute: computeWith(segments),
		newId: () => crypto.randomUUID()
	});
	for (const track of [...tracks].sort((a, b) => a.startedAt - b.startedAt)) {
		expect(await analyze(track.id)).toEqual(ok(undefined));
	}
	return ledger(segments.rows());
}

it('rebuilds a pre-fix segment ledger into the ledger a fresh analysis builds', async () => {
	const fresh = await freshLedger();
	// The fixed matcher keeps the parallel road apart and the repeat on the first road.
	expect(fresh.map(({ rides }) => rides.map((ride) => ride.trackId))).toEqual([
		['track-z', 'track-a'],
		['track-m']
	]);

	const db = await openBeforeRebuild();
	for (const track of tracks) await db.put('outdoor.tracks', track);
	await db.put('analysis.recordings', { id: 'ride', sport: 'ride', recordedAt: 1 });
	const performanceDone: AnalysisJob = {
		...pendingJob('performance', 'ride', 1),
		state: 'done',
		version: PERFORMANCE_VERSION,
		sport: 'ride',
		recordedAt: 1,
		thresholdSource: 'none'
	};
	await db.put('analysis.jobs', performanceDone);
	for (const track of tracks) {
		await db.put('analysis.jobs', {
			...pendingJob('terrain', track.id, 1),
			state: 'done',
			version: ANALYSIS_VERSION
		});
	}
	// What the loose matcher stored: one segment holding all three rides, parallel included.
	const [stale] = fresh;
	await db.put('analysis.segments', {
		id: 'stale',
		points: stale.points,
		lengthM: stale.lengthM,
		rides: tracks.map((track) => ({ trackId: track.id, startedAt: track.startedAt, elapsedMs: 1 }))
	});
	db.close();

	// Upgrading clears the ledger and the terrain jobs, and keeps everything else.
	await withTrainingDB(async (current) => {
		expect(current.version).toBeGreaterThanOrEqual(20);
		expect(await current.getAll('analysis.segments')).toEqual([]);
		expect(await current.getAll('analysis.jobs')).toEqual([performanceDone]);
		expect(await current.count('outdoor.tracks')).toBe(3);
		expect(await current.get(migrationsStore, 'analysis-008.ts')).toEqual({
			name: 'analysis-008.ts',
			appliedAt
		});
		// Only derived rows were cleared: no full-history checkpoint, which can exceed the
		// browser's string limit on a large history.
		expect(await current.getAll('persistence.snapshots')).toEqual([]);
	}, open);

	// The background queue then reruns every track and rebuilds the ledger.
	const segments = segmentRepository();
	const analyze = AnalyzeTrackTerrain({
		readTrack: (id) => withTrainingDB((db) => db.get('outdoor.tracks', id)) as Promise<Track>,
		climbs: climbRepository(),
		segments,
		compute: computeWith(segments),
		newId: () => crypto.randomUUID()
	});
	const performance = vi.fn(async () => err('performance must not rerun'));
	const queue = RunAnalysisQueue({
		jobs: analysisJobRepository(),
		recordings: new MemoryRecordingRepository(),
		run: {
			performance,
			terrain: async (id) => {
				const analyzed = await analyze(id);
				return analyzed.ok ? ok('analyzed' as const) : analyzed;
			},
			named: async () => ok('analyzed' as const)
		},
		clock,
		bus: new EventBus(),
		pauseBetween: async () => {}
	});
	await queue.kick();

	expect(performance).not.toHaveBeenCalled();
	expect(ledger(await segments.list())).toEqual(fresh);
	expect(await queue.status()).toEqual(ok({ pending: 0, failed: [] }));
	const jobs = await analysisJobRepository().list();
	expect(jobs.ok && jobs.value.every((job) => job.state === 'done')).toBe(true);
});
