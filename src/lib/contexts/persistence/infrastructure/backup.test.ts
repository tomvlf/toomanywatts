// SPDX-License-Identifier: Apache-2.0
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import type { BackupV3 } from '../domain/model';
import { backupSizeLimit, backupStores } from '../domain/model';
import { encodeRoute, encodeTrack } from '../../outdoor/infrastructure/acl/polyline';
import type { AuditEntry, Plan } from '../../coaching/domain/model';
import { pendingJob, type AnalysisKind } from '../../analysis/domain/jobs';
import { addExportSnapshots, browserBackupStore, writeBackup } from './backup';
import type { Snapshot } from '../domain/model';
import { withTrainingDB } from './db';
import { captureSnapshot } from './snapshot-data';
import { browserSnapshotStore } from './snapshots';
import { restored } from './__fixtures__/restored';
import { decodeBackup, decodeSnapshot, openBackupEncoder } from './workers/backup.codec.worker';

/** A climb as the analysis stores it. */
const climb = {
	id: 'x:10-90',
	trackId: 'x',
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
};
const exportedAt = '2026-01-01T00:00:00.000Z';
afterEach(async () => deleteDB('tmw'));
const capture: typeof captureSnapshot = (db, at, reason) =>
	captureSnapshot(db, at, reason, openBackupEncoder);

it('exports all stores, base64-encodes snapshot bytes and excludes nested credentials', async () => {
	const conversation = {
		id: 'chat',
		messages: [
			{ role: 'user' as const, text: 'Question', 'tmw.ai-chat.api-key': 'never-export-this' }
		]
	};
	await withTrainingDB(async (db) => {
		await db.put('ai-chat.conversations', conversation);
		await db.put('persistence.snapshots', {
			id: 'snapshot',
			at: exportedAt,
			bytes: Uint8Array.of(5, 9),
			sha256: 'example',
			reason: 'manual'
		});
	});

	let saved = '';
	const save = vi.fn(async (content: Response) => {
		saved = gunzipSync(await content.arrayBuffer()).toString();
		return null;
	});
	const result = await browserBackupStore({ openEncoder: openBackupEncoder, save }).exportBackup(
		exportedAt
	);
	expect(save).toHaveBeenCalledOnce();
	expect(saved).not.toContain('never-export-this');
	const { checksum, ...backup }: BackupV3 = JSON.parse(saved);
	const records = Object.values(backup.stores).reduce((total, rows) => total + rows.length, 0);
	expect(result).toMatchObject({ ok: true, value: { records, savedToFile: false } });
	expect(backup).toMatchObject({
		version: 3,
		exportedAt,
		stores: {
			'ai-chat.conversations': [{ id: 'chat', messages: [{ role: 'user', text: 'Question' }] }],
			'persistence.snapshots': [{ id: 'snapshot', bytes: 'BQk=' }]
		}
	});
	expect(Object.keys(backup.stores).sort()).toEqual([...backupStores].sort());
	expect(checksum).toBe(createHash('sha256').update(JSON.stringify(backup)).digest('hex'));
});

async function backupFixture(): Promise<Omit<BackupV3, 'checksum'>> {
	const { bytes } = await writeBackup(exportedAt, undefined, openBackupEncoder);
	const {
		version,
		exportedAt: at,
		device,
		stores
	}: BackupV3 = JSON.parse(gunzipSync(bytes).toString('utf8'));
	return { version, exportedAt: at, device, stores };
}

function signedFile(value: object, checksumOverride?: string) {
	const checksum =
		checksumOverride ?? createHash('sha256').update(JSON.stringify(value)).digest('hex');
	const bytes = gzipSync(JSON.stringify({ ...value, checksum }));
	return new File([new Uint8Array(bytes)], 'fixture.json.gz', { type: 'application/gzip' });
}

it('replaces aggregates in one import, restoring snapshot history and keeping a rollback checkpoint', async () => {
	await withTrainingDB((db) => db.put('riding.sessions', { id: 'old' }));
	const saved = await withTrainingDB((db) => capture(db, exportedAt, 'manual'));
	await withTrainingDB((db) => db.put('persistence.snapshots', saved));
	const payload = await backupFixture();
	await withTrainingDB(async (db) => {
		await db.clear('riding.sessions');
		await db.put('riding.sessions', { id: 'new' });
	});
	const choose = async () => signedFile(payload);
	const result = await browserBackupStore({ choose, decode: decodeBackup, capture }).importBackup(
		exportedAt
	);
	expect(result).toMatchObject({ ok: true, value: { records: 1, snapshots: 1 } });
	if (!result.ok) throw Error(result.error);
	await withTrainingDB(async (db) => {
		expect(await db.getAll('riding.sessions')).toEqual([{ id: 'old', sport: 'ride' }]);
		expect(await db.get('persistence.snapshots', saved.id)).toBeDefined();
		const snapshot = await db.get('persistence.snapshots', result.value.checkpointId);
		expect(snapshot?.reason).toBe('restore');
		if (!snapshot) throw Error('Missing pre-restore checkpoint.');
		const checkpoint = await restored(await decodeBackup(new Blob([snapshot.bytes])));
		expect(checkpoint.data['riding.sessions']).toEqual([{ id: 'new', sport: 'ride' }]);
	});
});

it('verifies original bytes before defaulting legacy workouts and preserves future IDs', async () => {
	const payload = await backupFixture();
	const steps = [{ minutes: 3, target: { kind: 'pace', min: 250, max: 310 } }];
	const future = { id: 'f', name: 'Future', sport: 'snowshoe', steps };
	const decode = async () => restored(await decodeBackup(signedFile(payload)));
	payload.stores['workouts.items'] = [
		{ id: 'old', name: 'Legacy', steps: [{ minutes: 3, percent: 80 }] },
		future
	];
	expect((await decode()).data['workouts.items']).toMatchObject([{ sport: 'ride' }, future]);
	payload.stores['workouts.items'] = [{ ...future, sport: '' }];
	await expect(decode()).rejects.toThrow(/invalid records/);
	payload.stores['workouts.items'] = [
		{ ...future, steps: [{ minutes: 1, target: { kind: 'pace', min: 320, max: 200 } }] }
	];
	await expect(decode()).rejects.toThrow(/invalid records/);
});

it('restores a file from before the samples split with the samples in their own store', async () => {
	const payload = await backupFixture();
	const stores: Record<string, unknown> = payload.stores;
	const samples = [{ at: 1, power: 200, speedMps: null, grade: null, hr: null, cadence: null }];
	stores['analysis.recordings'] = [{ id: 'ride', sport: 'ride', recordedAt: 1, samples }];
	delete stores['analysis.samples'];
	const result = await restored(await decodeBackup(signedFile(payload)));
	expect(result.data['analysis.recordings']).toEqual([
		{ id: 'ride', sport: 'ride', recordedAt: 1 }
	]);
	expect(result.data['analysis.samples']).toEqual([{ id: 'ride', samples }]);
});

it('preserves typed swims and every pool-length field through backup and restore', async () => {
	const payload = await backupFixture();
	const swim = {
		id: 'typed-swim',
		typed: true,
		sport: 'swim',
		recordedAt: 1,
		sessionRpe: 7,
		tss: null,
		swim: {
			poolLength: 25,
			distanceM: 100,
			durationSeconds: 90,
			lengths: [
				{ startedAt: 1, endedAt: 61_000, seconds: 60, metres: 100, strokes: 40, rest: false },
				{ startedAt: 61_000, endedAt: 91_000, seconds: 30, metres: 0, strokes: 0, rest: true }
			]
		}
	};
	payload.stores['analysis.recordings'] = [swim];
	const result = await restored(await decodeBackup(signedFile(payload)));
	expect(result.data['analysis.recordings']).toEqual([swim]);
});

it('restores an older file without the later athlete-input stores as empty, but validates them when present', async () => {
	const payload = await backupFixture();
	const decode = async () => restored(await decodeBackup(signedFile(payload)));
	const stores: Record<string, unknown> = payload.stores;
	delete stores['analysis.wellness'];
	delete stores['analysis.coverage'];
	const result = await decode();
	expect(result.data['analysis.wellness']).toEqual([]);
	expect(result.data['analysis.coverage']).toEqual([]);
	stores['analysis.wellness'] = [
		{ id: '2026-01-01', at: 0, sleep: 8, fatigue: null, stress: null, soreness: null }
	];
	await expect(decode()).rejects.toThrow(/invalid records in analysis.wellness/);
	delete stores['analysis.wellness'];
	// Morning readings round-trip, are empty when a file predates them, and are validated.
	delete stores['analysis.morning'];
	expect((await decode()).data['analysis.morning']).toEqual([]);
	const morning = {
		id: '2026-01-01',
		source: 'intervals.icu',
		at: 1,
		restingHr: 48,
		hrv: 62,
		sleepSeconds: 27_000,
		sleepScore: 80
	};
	stores['analysis.morning'] = [morning];
	expect((await decode()).data['analysis.morning']).toEqual([morning]);
	stores['analysis.morning'] = [{ ...morning, id: 'yesterday' }];
	await expect(decode()).rejects.toThrow(/invalid records in analysis.morning/);
	delete stores['analysis.morning'];
	delete stores['analysis.thresholds'];
	expect((await decode()).data['analysis.thresholds']).toEqual([]);
	const entry = {
		id: 'ride:2026-03-01',
		sport: 'ride',
		effectiveFrom: Date.parse('2026-03-01T00:00:00Z'),
		ftp: 250,
		paceSeconds: null,
		hr: null,
		enteredAt: 1
	};
	stores['analysis.thresholds'] = [entry];
	expect((await decode()).data['analysis.thresholds']).toEqual([entry]);
	// An estimated FTP keeps its marker through a backup and restore.
	stores['analysis.thresholds'] = [{ ...entry, ftpOrigin: 'estimate' }];
	expect((await decode()).data['analysis.thresholds']).toEqual([
		{ ...entry, ftpOrigin: 'estimate' }
	]);
	// So does an estimated threshold pace.
	stores['analysis.thresholds'] = [{ ...entry, paceSeconds: 250, paceOrigin: 'estimate' }];
	expect((await decode()).data['analysis.thresholds']).toEqual([
		{ ...entry, paceSeconds: 250, paceOrigin: 'estimate' }
	]);
	stores['analysis.thresholds'] = [{ ...entry, paceOrigin: 'guess' }];
	await expect(decode()).rejects.toThrow(/invalid records in analysis.thresholds/);
	stores['analysis.thresholds'] = [{ ...entry, ftpOrigin: 'guess' }];
	await expect(decode()).rejects.toThrow(/invalid records in analysis.thresholds/);
	stores['analysis.thresholds'] = [{ ...entry, ftp: -1 }];
	await expect(decode()).rejects.toThrow(/invalid records in analysis.thresholds/);
	delete stores['analysis.thresholds'];
	// A session keeps the workout it followed; a malformed record is rejected, never repaired.
	const workout = {
		workoutId: 'library:x',
		ftp: 200,
		laps: [{ index: 0, startedAt: 0, seconds: 30, extendedBy: 0, status: 'skipped' }],
		intensity: [{ at: 0, bias: 100 }],
		targetWatts: [150, null]
	};
	const ride = { id: 'ride-w', recordingId: 'r', mode: 'indoor', sport: 'ride' };
	stores['riding.sessions'] = [{ ...ride, workout }];
	expect((await decode()).data['riding.sessions']).toEqual([{ ...ride, workout }]);
	stores['riding.sessions'] = [{ ...ride, workout: { ...workout, targetWatts: [-5] } }];
	await expect(decode()).rejects.toThrow(/invalid records in riding.sessions/);
	stores['riding.sessions'] = [
		{ ...ride, workout: { ...workout, laps: [{ ...workout.laps[0], status: 'maybe' }] } }
	];
	await expect(decode()).rejects.toThrow(/invalid records in riding.sessions/);
	// Per-sample step indexes round-trip; a fractional or negative index is rejected.
	stores['riding.sessions'] = [{ ...ride, workout: { ...workout, steps: [0, null] } }];
	expect((await decode()).data['riding.sessions']).toEqual([
		{ ...ride, workout: { ...workout, steps: [0, null] } }
	]);
	stores['riding.sessions'] = [{ ...ride, workout: { ...workout, steps: [0.5, -1] } }];
	await expect(decode()).rejects.toThrow(/invalid records in riding.sessions/);
	stores['riding.sessions'] = [];
	delete stores['analysis.recordings'];
	await expect(decode()).rejects.toThrow(/missing store: analysis.recordings/);
});

it.each([
	[
		'bad checksum',
		/checksum does not match/,
		(payload: Omit<BackupV3, 'checksum'>) => signedFile(payload, '0'.repeat(64))
	],
	[
		'future version',
		/only version 3/i,
		(payload: Omit<BackupV3, 'checksum'>) => signedFile({ ...payload, version: 4 })
	],
	[
		'unknown store',
		/unknown store: unknown.items/,
		(payload: Omit<BackupV3, 'checksum'>) =>
			signedFile({ ...payload, stores: { ...payload.stores, 'unknown.items': [] } })
	],
	[
		'secret',
		/prohibited credential field/,
		(payload: Omit<BackupV3, 'checksum'>) =>
			signedFile({
				...payload,
				stores: {
					...payload.stores,
					'ai-chat.conversations': [{ id: 'chat', nested: { apiKey: 'not-real' } }]
				}
			})
	],
	[
		'malformed workout',
		/invalid records in workouts.items/,
		(payload: Omit<BackupV3, 'checksum'>) =>
			signedFile({
				...payload,
				stores: { ...payload.stores, 'workouts.items': [{ id: 'workout', steps: null }] }
			})
	]
])(
	'rejects a backup with %s without opening a storage writer',
	async (_name, message, makeFile) => {
		await withTrainingDB((db) => db.put('riding.sessions', { id: 'keep' }));
		const payload = await backupFixture();
		const open = vi.fn();
		const choose = async () => makeFile(payload);
		const result = await browserBackupStore({ choose, open, decode: decodeBackup }).importBackup(
			exportedAt
		);
		expect(result).toEqual({ ok: false, error: expect.stringMatching(message) });
		expect(open).not.toHaveBeenCalled();
		await withTrainingDB(async (db) => {
			expect(await db.getAll('riding.sessions')).toEqual([{ id: 'keep' }]);
			expect(await db.count('persistence.snapshots')).toBe(0);
		});
	}
);

it('rolls back every store and the checkpoint if a write in the restore transaction fails', async () => {
	await withTrainingDB(async (db) => {
		await db.put('outdoor.tracks', { id: 'track', points: [] });
		await db.put('riding.sessions', { id: 'keep' });
	});
	const payload = await backupFixture();
	const original = IDBObjectStore.prototype.add;
	const add = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (
		this: IDBObjectStore,
		value,
		key
	) {
		if (this.name === 'outdoor.tracks')
			throw new DOMException('Disk is full.', 'QuotaExceededError');
		return original.call(this, value, key);
	});
	try {
		const result = await browserBackupStore({
			choose: async () => signedFile(payload),
			decode: decodeBackup,
			capture
		}).importBackup(exportedAt);
		expect(result).toEqual({ ok: false, error: expect.stringContaining('Disk is full') });
	} finally {
		add.mockRestore();
	}
	await withTrainingDB(async (db) => {
		expect(await db.getAll('outdoor.tracks')).toEqual([{ id: 'track', points: [] }]);
		expect(await db.getAll('riding.sessions')).toEqual([{ id: 'keep' }]);
		expect(await db.count('persistence.snapshots')).toBe(0);
	});
});

/** A heatmap this device made from the tracks a restore is about to replace. */
async function staleHeatmap() {
	await withTrainingDB(async (db) => {
		await db.put('analysis.heatmapLines', { id: 'lines:v1:all:old' } as never);
		await db.put('analysis.heatmapMaps', { id: 'overview:v1:all:old' } as never);
	});
	return () =>
		withTrainingDB(async (db) => [
			await db.count('analysis.heatmapLines'),
			await db.count('analysis.heatmapMaps')
		]);
}

it('round-trips real encoded track and route rows through a file restore and a recovery snapshot', async () => {
	const track = encodeTrack({
		id: 'track-1',
		sport: 'ride',
		startedAt: 1_700_000_000_000,
		status: 'saved',
		segments: [
			{
				points: [
					{
						lat: 50.1,
						lng: 8.6,
						at: 1_700_000_000_000,
						elevation: 120,
						accuracy: 5,
						speedMps: 8.3,
						paused: false,
						grade: 2.5
					},
					{
						lat: 50.2,
						lng: 8.7,
						at: 1_700_000_001_000,
						elevation: null,
						accuracy: null,
						speedMps: null,
						paused: true,
						grade: null,
						split: true
					}
				]
			}
		]
	});
	const route = encodeRoute({
		id: 'route-1',
		name: 'Home loop',
		sport: 'ride',
		segments: [
			[
				{ lat: 50.1, lng: 8.6, alt: 120, time: 1_700_000_000_000 },
				{ lat: 50.2, lng: 8.7, alt: null, time: null }
			]
		]
	});
	await withTrainingDB(async (db) => {
		await db.put('outdoor.tracks', track);
		await db.put('outdoor.routes', route);
	});
	// A recovery copy taken while the encoded rows are live must validate on restore.
	const snapshot = await withTrainingDB((db) => capture(db, exportedAt, 'manual'));
	await withTrainingDB((db) => db.put('persistence.snapshots', snapshot));

	// Export the file, wipe the live rows and restore the file over them.
	const payload = await backupFixture();
	await withTrainingDB(async (db) => {
		await db.clear('outdoor.tracks');
		await db.clear('outdoor.routes');
	});
	const heatmaps = await staleHeatmap();
	const imported = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(imported.ok).toBe(true);
	expect(await heatmaps()).toEqual([0, 0]);
	await withTrainingDB(async (db) => {
		expect(await db.getAll('outdoor.tracks')).toEqual([track]);
		expect(await db.getAll('outdoor.routes')).toEqual([route]);
		// The file's embedded recovery copy survives the round trip as well.
		expect(await db.get('persistence.snapshots', snapshot.id)).toBeDefined();
	});

	// The pre-erase snapshot restores through the same decoder after another wipe.
	await withTrainingDB(async (db) => {
		await db.clear('outdoor.tracks');
		await db.clear('outdoor.routes');
	});
	await staleHeatmap();
	const restored = await browserSnapshotStore(undefined, capture, decodeSnapshot).restore(
		snapshot.id,
		exportedAt
	);
	expect(restored.ok).toBe(true);
	expect(await heatmaps()).toEqual([0, 0]);
	await withTrainingDB(async (db) => {
		expect(await db.getAll('outdoor.tracks')).toEqual([track]);
		expect(await db.getAll('outdoor.routes')).toEqual([route]);
	});
});

it('accepts both track and route row generations and refuses rows with both or neither geometry', async () => {
	const payload = await backupFixture();
	const decode = async () => restored(await decodeBackup(signedFile(payload)));
	const stores: Record<string, unknown> = payload.stores;
	// Legacy point and path rows still restore, with the sport defaulted.
	stores['outdoor.tracks'] = [{ id: 'legacy-track', points: [{ lat: 50.1, lng: 8.6 }, null] }];
	stores['outdoor.routes'] = [{ id: 'legacy-route', path: [{ lat: 50.1, lng: 8.6 }] }];
	const legacy = await decode();
	expect(legacy.data['outdoor.tracks']).toEqual([
		{ id: 'legacy-track', sport: 'ride', points: [{ lat: 50.1, lng: 8.6 }, null] }
	]);
	expect(legacy.data['outdoor.routes']).toEqual([
		{ id: 'legacy-route', sport: 'ride', path: [{ lat: 50.1, lng: 8.6 }] }
	]);
	// A row carrying both geometries is refused.
	stores['outdoor.tracks'] = [{ id: 'both', points: [], segments: [] }];
	await expect(decode()).rejects.toThrow(/invalid records in outdoor\.tracks/);
	// A row carrying neither geometry is refused.
	stores['outdoor.tracks'] = [{ id: 'neither' }];
	await expect(decode()).rejects.toThrow(/invalid records in outdoor\.tracks/);
	// A compact segment without its polyline is refused.
	stores['outdoor.tracks'] = [{ id: 'bad-segment', segments: [{ at: [], paused: [] }] }];
	await expect(decode()).rejects.toThrow(/invalid records in outdoor\.tracks/);
	// The same holds for routes.
	stores['outdoor.routes'] = [{ id: 'both-route', path: [], segments: [] }];
	await expect(decode()).rejects.toThrow(/invalid records in outdoor\.routes/);
});

it('bounds exported snapshots by bytes, newest first, and none when the newest is too large', async () => {
	const row = (id: string, at: string, size: number): Snapshot => ({
		id,
		at,
		reason: 'manual',
		bytes: new Uint8Array(size),
		sha256: 'x'
	});
	const exported = async (rows: Snapshot[]) => {
		const ids: string[] = [];
		await withTrainingDB(async (db) => {
			await db.clear('persistence.snapshots');
			for (const each of rows) await db.put('persistence.snapshots', each);
			const { store } = db.transaction('persistence.snapshots');
			const add = (_: string, added: readonly unknown[]) =>
				void ids.push(...(added as Snapshot[]).map(({ id }) => id));
			await addExportSnapshots(store, { add }, 90);
		});
		return ids;
	};
	// Newest first: 50 + 40 fit in a budget of 90, the oldest 60 does not.
	const rows = [
		row('old', '2026-01-01', 60),
		row('new', '2026-01-03', 50),
		row('mid', '2026-01-02', 40)
	];
	expect(await exported(rows)).toEqual(['new', 'mid']);
	// A copy of a large history must not stop the export of that history itself.
	expect(await exported([row('huge', '2026-01-01', 100)])).toEqual([]);
	expect(await exported([])).toEqual([]);
});

it('exports every row of a store once and in order, however many batches it takes', async () => {
	const ids = Array.from({ length: 700 }, (_, index) => `row-${String(index).padStart(4, '0')}`);
	await withTrainingDB(async (db) => {
		const tx = db.transaction('riding.sessions', 'readwrite');
		for (const id of ids) void tx.store.put({ id });
		await tx.done;
	});
	const { stores } = await backupFixture();
	expect((stores['riding.sessions'] as { id: string }[]).map(({ id }) => id)).toEqual(ids);
});

it('stops the encoder when a row cannot be read or written', async () => {
	await withTrainingDB((db) =>
		db.put('riding.sessions', { id: 'bad', watts: Number.NaN } as never)
	);
	const abort = vi.fn();
	const openEncoder = (at: string) => ({ ...openBackupEncoder(at), abort });
	await expect(writeBackup(exportedAt, undefined, openEncoder)).rejects.toThrow(
		/cannot be represented/
	);
	expect(abort).toHaveBeenCalledOnce();
});

it('round-trips a goal-directed plan with all optional goal fields through export and restore', async () => {
	const goalPlan: Plan = {
		id: 'goal-plan-1',
		goal: { id: 'goal-plan-1-goal', name: 'Gran Fondo', date: '2027-03-15', priority: 'B' },
		startDate: '2026-12-21',
		generatedAt: 1_700_000_000_000,
		revision: 1,
		phase: 'base',
		periodization: 'linear',
		evidence: {
			sport: 'ride',
			asOf: '2026-12-21',
			sufficiency: 'limited',
			ftpWatts: null,
			recentWeeklyMinutes: 180,
			recentWeeklyTss: 100,
			longestSessionMinutes: 150
		},
		confidence: 'medium',
		weeks: [],
		availability: [],
		polarizationTargets: null,
		workoutIds: [],
		appliedRules: [],
		// The optional goal fields that must survive a backup round-trip.
		planningMode: 'goal-directed',
		dateFrame: 'local',
		timeZone: 'Europe/Paris',
		goalRequirements: { sport: 'ride' },
		goalDays: [{ weekday: 2, sport: 'ride' }, { weekday: 4 }],
		goalTemplateId: 'gpx-route',
		goalRoute: {
			routeId: 'route-1',
			name: null,
			lengthM: 120_000,
			climbedM: 1500,
			estimatedMinutes: 385,
			required: { weeklyMinutes: 608, longestSessionMinutes: 263, intensityMinutes: 122 }
		},
		goalAssessment: {
			required: {
				weeklyMinutes: 540,
				longestSessionMinutes: 240,
				intensityMinutes: 108,
				loadByMethod: []
			},
			demonstrated: {
				weeklyMinutes: 180,
				longestSessionMinutes: 150,
				intensityMinutes: 20,
				loadByMethod: []
			},
			projectedSchedule: {
				weeklyMinutes: 540,
				longestSessionMinutes: 240,
				intensityMinutes: 108,
				loadByMethod: []
			},
			gaps: [],
			status: 'on-track',
			confidence: 'medium',
			assumptions: []
		}
	};
	await withTrainingDB((db) => db.put('coaching.plan', goalPlan));
	const payload = await backupFixture();
	await withTrainingDB((db) => db.clear('coaching.plan'));
	const imported = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(imported.ok).toBe(true);
	await withTrainingDB(async (db) => {
		const restored = await db.getAll('coaching.plan');
		expect(restored).toHaveLength(1);
		expect(restored[0]).toEqual(goalPlan);
	});
});

it('round-trips an analysis job of every kind, so a history with GPS rides can be restored', async () => {
	// A new kind of job fails to compile here until it is listed, and to restore until allowed.
	const kinds = { performance: true, terrain: true, named: true } satisfies Record<
		AnalysisKind,
		true
	>;
	const jobs = (Object.keys(kinds) as AnalysisKind[]).map((kind) => pendingJob(kind, 'ride-1', 1));
	await withTrainingDB(async (db) => {
		for (const job of jobs) await db.put('analysis.jobs', job);
	});
	const payload = await backupFixture();
	await withTrainingDB((db) => db.clear('analysis.jobs'));
	const imported = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(imported).toMatchObject({ ok: true });
	const restored = await withTrainingDB((db) => db.getAll('analysis.jobs'));
	expect(restored).toHaveLength(3);
	expect(restored).toEqual(expect.arrayContaining(jobs));
});

it('round-trips one audit entry of every kind through export and restore', async () => {
	const kinds = [
		'plan-generated',
		'coach-decision-made',
		'session-reviewed',
		'plan-adapted',
		'goal-warnings'
	] as const;
	const rows = kinds.map(
		(kind, index) =>
			({
				id: `audit-${index}`,
				planId: 'plan-1',
				at: 1_700_000_000_000 + index,
				kind,
				sport: 'ride',
				explanation: `entry ${kind}`,
				confidence: 'medium',
				appliedRules: []
			}) as unknown as AuditEntry
	);
	await withTrainingDB(async (db) => {
		for (const row of rows) await db.put('coaching.audit', row);
	});
	const payload = await backupFixture();
	await withTrainingDB((db) => db.clear('coaching.audit'));
	const imported = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(imported.ok).toBe(true);
	await withTrainingDB(async (db) => {
		const restored = await db.getAll('coaching.audit');
		expect(restored.map((row) => row.kind).sort()).toEqual([...kinds].sort());
	});
});

it('leaves room for ten thousand hours recorded every second', () => {
	const sample = {
		at: 1_798_000_000_000,
		power: 215,
		cadence: 88,
		hr: 145,
		speedMps: 8.333333333333334,
		grade: null
	};
	expect(JSON.stringify(sample).length * 3600 * 10_000).toBeLessThan(backupSizeLimit);
});

it('restores a history of many parts, waiting for each without losing the transaction', async () => {
	const payload = await backupFixture();
	const samples = Array.from({ length: 400 }, (_, i) => ({ at: i, note: 'x'.repeat(2000) }));
	const stores: Record<string, unknown> = payload.stores;
	stores['analysis.recordings'] = [
		{ id: 'both', sport: 'ride', recordedAt: 1, samples: [{ at: 9 }] },
		{ id: 'inline', sport: 'ride', recordedAt: 2, samples }
	];
	stores['analysis.samples'] = [
		{ id: 'both', samples },
		{ id: 'c', samples }
	];
	stores['riding.sessions'] = Array.from({ length: 700 }, (_, i) => ({ id: `s${i}` }));
	const result = await browserBackupStore({
		choose: async () => signedFile(payload),
		// A worker on a slow phone answers long after a database would commit an idle transaction.
		decode: async (file) => {
			const source = await decodeBackup(file);
			const next = async () => {
				await new Promise((resolve) => setTimeout(resolve, 5));
				return source.next();
			};
			return { ...source, next };
		},
		capture
	}).importBackup(exportedAt);
	expect(result).toMatchObject({ ok: true, value: { records: 705, snapshots: 0 } });
	await withTrainingDB(async (db) => {
		expect((await db.getAllKeys('analysis.samples')).sort()).toEqual(['both', 'c', 'inline']);
		// The samples row of the file wins over the older copy inside the recording.
		expect(await db.get('analysis.samples', 'both')).toEqual({ id: 'both', samples });
	});
});

it('restores a file from before the road segments were removed, without them', async () => {
	await withTrainingDB((db) => db.put('devices.saved', { id: 'strap' }));
	const payload = await backupFixture();
	const stores: Record<string, unknown> = payload.stores;
	stores['analysis.segments'] = [{ id: 'road', points: [], lengthM: 900, rides: [] }];
	const result = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(result).toMatchObject({ ok: true, value: { records: 1 } });
	await withTrainingDB(async (db) => {
		expect(await db.getAllKeys('devices.saved')).toEqual(['strap']);
	});
});

it.each([
	['the workouts saved for later', 'workouts.saved', 'tempo-3x12'],
	['the climbs the athlete wants to ride', 'analysis.wishes', 'osm:paterberg']
] as const)('carries %s to another device', async (_, store, id) => {
	await withTrainingDB((db) => db.put(store, { id, savedAt: 5 }));
	const payload = await backupFixture();
	await withTrainingDB((db) => db.clear(store));
	const result = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(result).toMatchObject({ ok: true, value: { records: 1 } });
	await withTrainingDB(async (db) => {
		expect(await db.getAll(store)).toEqual([{ id, savedAt: 5 }]);
	});
});

it.each([
	['before climbs were found the present way', ['analysis-015.ts'], 0],
	['after that', ['analysis-015.ts', 'analysis-016.ts'], 1]
] as const)('handles the climbs of a file from %s', async (_, log, kept) => {
	const job = (kind: 'performance' | 'terrain') => ({
		...pendingJob(kind, 'x', 1),
		state: 'done' as const
	});
	await withTrainingDB(async (db) => {
		await db.put('analysis.jobs', job('performance'));
		await db.put('analysis.jobs', job('terrain'));
		await db.put('analysis.climbs', climb);
	});
	const payload = await backupFixture();
	payload.stores['persistence.migrations'] = log.map((name) => ({ name, appliedAt: null }));
	const result = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture
	}).importBackup(exportedAt);
	expect(result).toMatchObject({ ok: true });
	await withTrainingDB(async (db) => {
		expect(await db.count('analysis.climbs')).toBe(kept);
		// Without its job, the track is worked out again; the performance results stay.
		expect(await db.getAllKeys('analysis.jobs')).toEqual(
			kept ? ['performance:x', 'terrain:x'] : ['performance:x']
		);
	});
});

it('tells from its date whether a recovery copy has the old climbs', async () => {
	const copy = async (at: string) => {
		const saved = await withTrainingDB((db) => capture(db, at, 'manual'));
		return (await decodeSnapshot(saved)).oldClimbs;
	};
	expect(await copy('2026-12-20T10:00:00.000Z')).toBe(true);
	expect(await copy('2026-12-27T10:00:00.000Z')).toBe(false);
});

it('adds up deletions made before and after the backup, so a sync brings nothing back', async () => {
	const gone = (second: number) => ({
		id: `${second}:ride`,
		startedAt: second * 1000,
		sport: 'ride'
	});
	await withTrainingDB((db) => db.put('analysis.deleted', gone(1)));
	const payload = await backupFixture();
	await withTrainingDB(async (db) => {
		await db.clear('analysis.deleted');
		await db.put('analysis.deleted', gone(2));
	});
	const turns: string[] = [];
	const result = await browserBackupStore({
		choose: async () => signedFile(payload),
		decode: decodeBackup,
		capture,
		replacing: async (replace) => {
			turns.push('begin');
			const done = await replace();
			turns.push('end');
			return done;
		}
	}).importBackup(exportedAt);
	expect(result).toMatchObject({ ok: true, value: { records: 1 } });
	expect(turns).toEqual(['begin', 'end']);
	expect(await withTrainingDB((db) => db.getAll('analysis.deleted'))).toEqual([gone(1), gone(2)]);
});

it("leaves the recovery copies out of the file for Android's backup", async () => {
	await withTrainingDB((db) =>
		db.put('persistence.snapshots', {
			id: 'snapshot',
			at: exportedAt,
			bytes: Uint8Array.of(5, 9),
			sha256: 'example',
			reason: 'manual'
		})
	);
	const { bytes } = await writeBackup(exportedAt, undefined, openBackupEncoder, 0);
	const document = JSON.parse(gunzipSync(bytes).toString()) as BackupV3;
	expect(document.stores['persistence.snapshots']).toEqual([]);
});
