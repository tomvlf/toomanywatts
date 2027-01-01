// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import {
	MemoryAnalysisJobRepository,
	MemoryRecordingRepository,
	MemoryThresholdHistoryRepository
} from '../../../domain/memory';
import type { AnalysisJob } from '../../../domain/jobs';
import type { Recording } from '../../../domain/model';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { EstimateFtpHistory, RaiseFtpFromRecording } from './EstimateFtp';

const now = Date.parse('2026-12-14T09:00:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const at = (date: string) => Date.parse(`${date}T09:00:00Z`);
const ride = (id: string, date: string, twenty: number | null, over: Partial<Recording> = {}) =>
	({
		id,
		sport: 'ride',
		recordedAt: at(date),
		performance: {
			tss: null,
			loadMethod: 'none',
			powerCurve: twenty === null ? [] : [{ seconds: 1200, value: twenty }]
		},
		analysis: { version: 1, analyzedAt: 0, thresholdSource: 'none', thresholdEntryIds: [] },
		...over
	}) satisfies Recording;
/** Rowing has watts too, and nothing to estimate from here. */
const noRows = { sport: 'row', changed: 0, ftp: null };
const typed = (date: string, ftp: number): ThresholdEntry => ({
	id: `ride:${date}`,
	sport: 'ride',
	effectiveFrom: day(date),
	ftp,
	paceSeconds: null,
	hr: null,
	enteredAt: 1
});

function setup(recordings: Recording[], entries: ThresholdEntry[] = [], jobs: AnalysisJob[] = []) {
	const thresholds = new MemoryThresholdHistoryRepository(entries);
	const bus = new EventBus();
	const changed = vi.fn();
	const estimated = vi.fn();
	bus.on('ThresholdsChanged', changed);
	bus.on('FtpEstimated', estimated);
	const deps = {
		recordings: new MemoryRecordingRepository(recordings),
		thresholds,
		clock: fixedClock(now),
		bus,
		jobs: new MemoryAnalysisJobRepository(undefined, jobs)
	};
	return {
		recordings: deps.recordings,
		thresholds,
		changed,
		estimated,
		estimate: EstimateFtpHistory(deps),
		raise: RaiseFtpFromRecording(deps)
	};
}

it('estimates from stored and freshly imported rides before the analysis, newest as current', async () => {
	const imported: Recording = { id: 'new', sport: 'ride', recordedAt: at('2025-06-10') };
	const { thresholds, changed, estimated, estimate } = setup([
		ride('old', '2025-01-10', 260),
		imported
	]);
	const efforts = [
		// Decoded on import, not analyzed yet: its stored summary has no curve.
		{ recordingId: 'new', sport: 'ride', at: at('2025-06-10'), watts: 300 },
		// Not a watts sport, so no FTP is estimated for it.
		{ recordingId: 'run', sport: 'run', at: at('2025-06-11'), watts: 400 }
	];
	const result = await estimate({ efforts });
	expect(result).toEqual(ok([{ sport: 'ride', changed: 2, ftp: 285 }, noRows]));
	expect((await thresholds.list()).map(({ id, ftp, ftpOrigin }) => [id, ftp, ftpOrigin])).toEqual([
		['ride:2025-01-01', 247, 'estimate'],
		['ride:2025-06-01', 285, 'estimate']
	]);
	expect(changed).toHaveBeenCalledExactlyOnceWith({ sport: 'ride', from: day('2025-01-01') });
	expect(estimated).toHaveBeenCalledWith({ sport: 'ride', changed: 2, ftp: 285, raised: false });

	// Running again on the same rides changes nothing and announces nothing.
	changed.mockClear();
	expect(await estimate({ efforts })).toEqual(
		ok([{ sport: 'ride', changed: 0, ftp: 285 }, noRows])
	);
	expect(changed).not.toHaveBeenCalled();
	// Without its decoded effort, the unanalyzed ride is unknown: nothing is replaced.
	expect(await estimate({})).toEqual({
		ok: false,
		error: '1 ride is not analyzed yet. Estimate FTP again once the analysis has finished.'
	});
	expect(await thresholds.list()).toHaveLength(2);
});

it('counts a ride whose analysis failed as one without a 20-minute effort', async () => {
	const failedJob: AnalysisJob = {
		id: 'performance:broken',
		kind: 'performance',
		targetId: 'broken',
		state: 'failed',
		version: 0,
		attempts: 3,
		lastError: 'corrupt file',
		updatedAt: 0
	};
	const broken: Recording = { id: 'broken', sport: 'ride', recordedAt: at('2025-03-10') };
	const blocked = setup([ride('old', '2025-01-10', 260), broken]);
	expect((await blocked.estimate()).ok).toBe(false);
	const { thresholds, estimate } = setup([ride('old', '2025-01-10', 260), broken], [], [failedJob]);
	expect(await estimate()).toEqual(ok([{ sport: 'ride', changed: 1, ftp: 247 }, noRows]));
	expect((await thresholds.list()).map(({ ftp }) => ftp)).toEqual([247]);
});

it('keeps a typed FTP and only raises after it', async () => {
	const { thresholds, estimate } = setup(
		[
			ride('before', '2025-01-10', 240),
			ride('easy', '2025-04-10', 200),
			ride('hard', '2025-05-10', 300)
		],
		[typed('2025-03-01', 260)]
	);
	expect(await estimate()).toEqual(ok([{ sport: 'ride', changed: 2, ftp: 285 }, noRows]));
	expect((await thresholds.list()).map(({ id, ftp }) => [id, ftp])).toEqual([
		['ride:2025-03-01', 260],
		['ride:2025-01-01', 228],
		['ride:2025-05-10', 285]
	]);
});

it('raises the current FTP after a ride only when the ride supports a higher one', async () => {
	const { thresholds, changed, estimated, raise } = setup(
		[
			ride('hard', '2026-12-13', 290),
			ride('easy', '2026-12-12', 200),
			ride('sim', '2026-12-11', 400, { simulated: true }),
			ride('run', '2026-12-10', 400, { sport: 'run' })
		],
		[typed('2026-01-01', 260)]
	);
	expect(await raise('easy')).toEqual(ok(null));
	expect(await raise('sim')).toEqual(ok(null));
	expect(await raise('run')).toEqual(ok(null));
	expect(await raise('missing')).toEqual(ok(null));
	expect(changed).not.toHaveBeenCalled();
	expect(await raise('hard')).toEqual(ok({ sport: 'ride', changed: 1, ftp: 276 }));
	expect(await thresholds.get('ride:2026-12-13')).toMatchObject({
		ftp: 276,
		ftpOrigin: 'estimate'
	});
	expect(changed).toHaveBeenCalledWith({ sport: 'ride', from: day('2026-12-13') });
	expect(estimated).toHaveBeenCalledWith({ sport: 'ride', changed: 1, ftp: 276, raised: true });
	// The same ride again is no longer higher than the FTP in effect.
	expect(await raise('hard')).toEqual(ok(null));
});

it('reports unreadable storage instead of estimating from nothing', async () => {
	const { estimate } = setup([]);
	const recordings = new MemoryRecordingRepository();
	recordings.list = () => Promise.reject(new Error('closed'));
	const broken = EstimateFtpHistory({
		recordings,
		thresholds: new MemoryThresholdHistoryRepository(),
		clock: fixedClock(now),
		bus: new EventBus(),
		jobs: new MemoryAnalysisJobRepository()
	});
	expect((await broken()).ok).toBe(false);
	expect((await estimate()).ok).toBe(true);
});

it('comes down again once the faulty ride behind an estimate is deleted', async () => {
	const { recordings, thresholds, estimate } = setup([
		ride('normal', '2026-12-01', 260),
		ride('faulty', '2026-12-05', 600)
	]);
	const highest = async () => Math.max(...(await thresholds.list()).map(({ ftp }) => ftp ?? 0));
	expect((await estimate()).ok).toBe(true);
	expect(await highest()).toBe(570);
	await recordings.delete('faulty');
	expect((await estimate()).ok).toBe(true);
	expect(await highest()).toBe(247);
});

it('takes no FTP from a ride dated in a year that is still to come', async () => {
	const { thresholds, estimate } = setup([ride('odd', '2031-06-01', 400)]);
	await estimate();
	expect(await thresholds.list()).toEqual([]);
});
