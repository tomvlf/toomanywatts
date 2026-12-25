// SPDX-License-Identifier: Apache-2.0
import { deleteDB, openDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import type { Recording } from '../../analysis/application/dto';
import { summarizeRecording, type StoredClimb } from '../../analysis/domain/ports';
import { finishedPerformanceJob } from '../../analysis/domain/jobs';
import { encodeTrack } from '../../outdoor/infrastructure/acl/polyline';
import { withTrainingDB } from './db';
import {
	rebuildOutlines,
	rebuildSummaries,
	storedOutlines,
	storedSummaries,
	type MonthDigest
} from './digests';
import { recordingAnalysisWriter } from './repositories/analysis-jobs.idb';
import { sessionEffortWriter } from './repositories/athlete-inputs.idb';
import { importedActivityStore } from './repositories/imported-activity.idb';
import { rideSessionRepository } from './repositories/ride-session.idb';
import { climbRepository } from './repositories/terrain.idb';
import { recordingRepository } from './repositories/training';

afterEach(async () => {
	vi.restoreAllMocks();
	await deleteDB('tmw');
});

const activity = (id: string, recordedAt: number | null, extra: Partial<Recording> = {}) =>
	({
		id,
		sport: 'ride',
		recordedAt,
		tss: 60,
		performance: {
			tss: 60,
			loadMethod: 'powerTSS',
			decoupling: 3,
			powerCurve: [
				{ seconds: 5, value: 800 },
				{ seconds: 1200, value: 250 }
			],
			hrPower: [{ watts: 200, hr: 140 }]
		},
		...extra
	}) as Recording;
const january = Date.UTC(2026, 0, 10);
const march = Date.UTC(2026, 2, 10);

/** The kept summaries are exactly what the stored activities would give, without a rebuild. */
async function expectCurrent(ids: string[]) {
	const stored = await storedSummaries();
	expect(stored?.map(({ id }) => id)).toEqual(ids);
	expect(stored).toEqual((await recordingRepository().list()).map(summarizeRecording));
}

it('keeps the summaries with every way an activity is written', async () => {
	const store = importedActivityStore(encodeTrack);
	expect(
		await store.saveAll([
			{ recording: activity('a', january) },
			{ recording: activity('b', march) },
			{ recording: activity('c', null) }
		])
	).toMatchObject({ ok: true });
	await expectCurrent(['a', 'b', 'c']);
	expect((await storedSummaries())?.[0]).toMatchObject({
		bestFiveSecondWatts: 800,
		bestTwentyMinuteWatts: 250,
		performance: { decoupling: 3 }
	});
	expect(JSON.stringify(await storedSummaries())).not.toContain('Curve');

	await rideSessionRepository({
		recording: activity('d', march, { samples: [] })
	}).save({ id: 's', recordingId: 'd', sport: 'ride', mode: 'indoor' });
	await expectCurrent(['a', 'b', 'c', 'd']);

	await sessionEffortWriter().rate('b', 7);
	expect((await storedSummaries())?.[1]).toMatchObject({ sessionRpe: 7 });
	await expectCurrent(['a', 'b', 'c', 'd']);

	const analysis = {
		performance: { tss: 90, loadMethod: 'powerTSS' as const },
		tss: 90,
		analysis: {
			version: 5,
			analyzedAt: 1,
			thresholdSource: 'none' as const,
			thresholdEntryIds: []
		}
	};
	const job = finishedPerformanceJob(
		'a',
		{ sport: 'ride', recordedAt: january, thresholdSource: 'none' },
		1
	);
	expect(await recordingAnalysisWriter().save('a', analysis, job)).toMatchObject({ ok: true });
	expect((await storedSummaries())?.[0]).toMatchObject({ tss: 90, bestTwentyMinuteWatts: null });
	await expectCurrent(['a', 'b', 'c', 'd']);
});

it('stores neither the activity nor its summary when a batch fails', async () => {
	const store = importedActivityStore(encodeTrack);
	await store.saveAll([{ recording: activity('a', january) }]);
	expect(
		await store.saveAll([
			{ recording: activity('b', january) },
			{ recording: activity('a', january) }
		])
	).toMatchObject({ ok: false });
	await expectCurrent(['a']);
});

it('makes the summaries again after titles were added all over the history', async () => {
	const store = importedActivityStore(encodeTrack);
	await store.saveAll([{ recording: activity('a', january) }]);
	await store.completeEarlier([{ startedAt: january, sport: 'ride', name: 'Morning' }] as never);
	expect(await storedSummaries()).toBeNull();
	// Meanwhile a page gets the right answer from the full rows, and starts the rebuild.
	expect(await recordingRepository().summaries()).toMatchObject([{ id: 'a', name: 'Morning' }]);
	await vi.waitFor(async () => expect(await storedSummaries()).not.toBeNull());
	await expectCurrent(['a']);
});

it('does not trust summaries of another shape or a store some writer bypassed', async () => {
	await importedActivityStore(encodeTrack).saveAll([{ recording: activity('a', january) }]);
	const db = await openDB('tmw');
	await db.put('analysis.recordings', activity('z', january));
	expect(await storedSummaries()).toBeNull();
	await rebuildSummaries();
	await expectCurrent(['a', 'z']);
	const [month] = (await db.getAll('analysis.digests')) as MonthDigest[];
	await db.put('analysis.digests', { ...month, shape: 0 });
	db.close();
	expect(await storedSummaries()).toBeNull();
	await rebuildSummaries();
	await expectCurrent(['a', 'z']);
});

it('reads a history longer than one page completely', async () => {
	await withTrainingDB(async (db) => {
		const tx = db.transaction('analysis.recordings', 'readwrite');
		for (let i = 0; i < 250; i++)
			void tx.store.put(activity(`r${String(i).padStart(3, '0')}`, january + i * 86_400_000));
		await tx.done;
	});
	await rebuildSummaries();
	expect(await storedSummaries()).toHaveLength(250);
});

it('reads only the asked activities in full, without the ones that are gone', async () => {
	await importedActivityStore(encodeTrack).saveAll([
		{ recording: activity('a', january) },
		{ recording: activity('b', march) }
	]);
	const rows = await recordingRepository().many(['b', 'gone']);
	expect(rows.map(({ id }) => id)).toEqual(['b']);
	expect(rows[0].performance?.powerCurve).toHaveLength(2);
});

const climb = (id: string, trackId: string, lengthM: number): StoredClimb => ({
	id,
	trackId,
	groupId: 'hill',
	startIdx: 0,
	endIdx: 10,
	startM: 0,
	endM: lengthM,
	lengthM,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.3,
	category: null,
	polyline: [
		{ lat: 50.123456789, lng: 4.1 },
		{ lat: 50.2, lng: 4.2 }
	]
});

it('keeps one path per hill and drops the outlines whenever climbs change', async () => {
	const climbs = climbRepository();
	expect(await climbs.outlines()).toEqual([]);
	await climbs.replaceForTrack('t1', [climb('a', 't1', 500)]);
	await climbs.replaceForTrack('t2', [climb('b', 't2', 510)]);
	await climbs.replaceForTrack('t3', [climb('c', 't3', 520)]);
	expect(await storedOutlines()).toBeNull();
	await rebuildOutlines();
	const stored = await storedOutlines();
	expect(stored?.filter((row) => row.line).map(({ id }) => id)).toEqual(['b']);
	expect([...stored!.find((row) => row.line)!.line!]).toEqual([50.123456789, 4.1, 50.2, 4.2]);
	expect(await climbs.outlines()).toEqual(stored);
	await climbs.replaceForTrack('t2', []);
	expect(await storedOutlines()).toBeNull();
	expect((await climbs.outlines()).map(({ id }) => id)).toEqual(['a', 'c']);
});

it('has no writer of activities or climbs that forgets the digests', () => {
	const sources = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], {
		query: '?raw',
		import: 'default',
		eager: true
	});
	const writers = Object.entries(sources)
		.filter(([, code]) =>
			/transaction\([^;]*?analysis\.(recordings|climbs)'[^;]*?'readwrite'/.test(code)
		)
		.map(([path]) => path);
	expect(writers.length).toBeGreaterThanOrEqual(5);
	for (const path of writers)
		expect(sources[path], path).toMatch(/keepSummaries|dropSummaries|dropOutlines/);
});
