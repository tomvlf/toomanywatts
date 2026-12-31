// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	memoryConnectionStore,
	memoryImportState,
	memorySyncStatus,
	memoryUploadCandidates,
	memoryUploadLedger
} from '../../domain/ports';
import { KEY_REFUSED, nextLocalDayStart } from '../../domain/sync';
import { SYNC_BUDGET_EXHAUSTED } from '../../domain/sync-budget';
import type { StoredConnection } from '../../domain/model';
import { SyncIntervals } from './SyncIntervals';

const now = Date.parse('2026-12-19T10:00:00Z');
const connection: StoredConnection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: Date.parse('2026-12-10T08:00:00Z'),
	keyHint: 'abcd',
	credential: { kind: 'apiKey', key: 'secret-abcd' }
};
const finished = {
	imported: 2,
	duplicates: 0,
	skipped: 0,
	failed: 0,
	reasons: [],
	through: '2026-12-19',
	complete: true,
	stopped: null
};

function setup(over: { riding?: () => boolean; connected?: boolean } = {}) {
	const store = memoryConnectionStore(over.connected === false ? null : connection);
	const ledger = memoryUploadLedger([
		{ activityId: 'sent', athleteId: 'i1', remoteId: 'r0', uploadedAt: 1 }
	]);
	const status = memorySyncStatus();
	const bus = new EventBus();
	const synced = vi.fn();
	bus.on('IntervalsSynced', synced);
	const ops = {
		importHistory: vi.fn(async () => ok(finished)),
		syncPlan: vi.fn(async () => ok({ pushed: 2, deleted: 1, skipped: [] })),
		refreshPlanned: vi.fn(async () => ok({ workouts: [1, 2, 3] })),
		importThresholds: vi.fn(async () => ok({})),
		upload: vi.fn(async () => ok({}))
	};
	const sync = SyncIntervals(
		{
			store,
			state: memoryImportState(),
			status,
			ledger,
			candidates: memoryUploadCandidates([
				{ id: 'before-connect', at: Date.parse('2026-12-01T08:00:00Z') },
				{ id: 'sent', at: Date.parse('2026-12-11T08:00:00Z') },
				{ id: 'new', at: Date.parse('2026-12-18T08:00:00Z') }
			]),
			bus,
			clock: fixedClock(now),
			riding: over.riding ?? (() => false)
		},
		ops
	);
	return { sync, ops, status, synced };
}

it('imports the last week, pushes the plan, refreshes, then uploads only new activities recorded since connecting', async () => {
	const { sync, ops, status, synced } = setup();
	expect(await sync()).toEqual(
		ok({ imported: 2, uploaded: 1, plannedWorkouts: 3, planPushed: 2, planDeleted: 1 })
	);
	expect(ops.importHistory).toHaveBeenCalledWith({ from: '2026-12-13' });
	expect(ops.syncPlan).toHaveBeenCalled();
	expect(ops.refreshPlanned).toHaveBeenCalled();
	expect(ops.importThresholds).toHaveBeenCalled();
	expect(ops.upload.mock.calls).toEqual([['new']]);
	// The plan push runs after the history import and before the planned-workout refresh.
	expect(ops.syncPlan.mock.invocationCallOrder[0]).toBeGreaterThan(
		ops.importHistory.mock.invocationCallOrder[0]
	);
	expect(ops.syncPlan.mock.invocationCallOrder[0]).toBeLessThan(
		ops.refreshPlanned.mock.invocationCallOrder[0]
	);
	expect(status.read()).toEqual(
		ok({ athleteId: 'i1', lastRunAt: now, lastOkAt: now, lastError: null, refused: false, deferredUntil: null })
	);
	expect(synced).toHaveBeenCalledWith({
		imported: 2,
		uploaded: 1,
		plannedWorkouts: 3,
		planPushed: 2,
		planDeleted: 1
	});
	// Within the hour nothing runs again unless forced.
	expect(await sync()).toEqual(ok(null));
	expect(ops.importHistory).toHaveBeenCalledTimes(1);
	await sync({ force: true });
	expect(ops.importHistory).toHaveBeenCalledTimes(2);
});

it('sends nothing without a key or during a ride', async () => {
	for (const over of [{ connected: false }, { riding: () => true }]) {
		const { sync, ops } = setup(over);
		expect(await sync()).toEqual(ok(null));
		expect(ops.importHistory).not.toHaveBeenCalled();
	}
});

it('keeps the first failure, and a refused key stops syncing until reconnecting', async () => {
	const { sync, ops, status } = setup();
	ops.refreshPlanned.mockResolvedValueOnce(err('Offline') as never);
	expect(await sync()).toEqual(err('Offline'));
	expect(ops.upload).not.toHaveBeenCalled();
	expect(status.read()).toMatchObject(ok({ lastError: 'Offline', refused: false, lastOkAt: null }));

	ops.importHistory.mockResolvedValueOnce(
		ok({ ...finished, complete: false, stopped: { why: 'failure', message: KEY_REFUSED } }) as never
	);
	expect(await sync({ force: true })).toEqual(err(KEY_REFUSED));
	expect(status.read()).toMatchObject(ok({ refused: true }));
	expect(await sync({ force: true })).toEqual(ok(null));
	expect(ops.importHistory).toHaveBeenCalledTimes(2);
});

it('stops when the plan push fails, before the refresh', async () => {
	const { sync, ops, status } = setup();
	ops.syncPlan.mockResolvedValueOnce(err('Calendar refused') as never);
	expect(await sync()).toEqual(err('Calendar refused'));
	expect(ops.refreshPlanned).not.toHaveBeenCalled();
	expect(ops.upload).not.toHaveBeenCalled();
	expect(status.read()).toMatchObject(ok({ lastError: 'Calendar refused', lastOkAt: null }));
});

it('stops before the next request when a ride starts, and runs one sync at a time', async () => {
	let riding = false;
	const { sync, ops } = setup({ riding: () => riding });
	ops.importHistory.mockImplementationOnce(async () => {
		riding = true;
		return ok(finished);
	});
	const [first, second] = await Promise.all([sync(), sync()]);
	expect(first).toEqual(ok(null));
	expect(second).toBe(first);
	expect(ops.importHistory).toHaveBeenCalledTimes(1);
	expect(ops.refreshPlanned).not.toHaveBeenCalled();
});

it('runs extra steps after thresholds, and reports a step that throws', async () => {
	const { ops } = setup();
	const extra = vi.fn(async () => ok({}));
	const failing = vi.fn(async () => err('Wellness unavailable'));
	const sync = SyncIntervals(
		{
			store: memoryConnectionStore(connection),
			state: memoryImportState(),
			status: memorySyncStatus(),
			ledger: memoryUploadLedger(),
			candidates: memoryUploadCandidates(),
			bus: new EventBus(),
			clock: fixedClock(now),
			riding: () => false
		},
		{ ...ops, more: [extra, failing] }
	);
	expect(await sync()).toEqual(err('Wellness unavailable'));
	expect(extra).toHaveBeenCalled();
	ops.importHistory.mockRejectedValueOnce(new Error('boom'));
	expect(await sync({ force: true })).toEqual(err('Intervals.icu sync failed: Error: boom'));
});

it('passes over one activity that cannot be uploaded and says so', async () => {
	const { sync, ops, status } = setup();
	ops.upload.mockResolvedValueOnce({ ok: false, error: 'No samples.', scope: 'activity' } as never);
	expect(await sync()).toEqual(
		ok({ imported: 2, uploaded: 0, plannedWorkouts: 3, planPushed: 2, planDeleted: 1 })
	);
	expect(status.read()).toMatchObject(ok({ lastOkAt: now, lastError: 'No samples.' }));
	// The run reached its end, so the next one waits the usual hour.
	expect(await sync()).toEqual(ok(null));
});

it('stops uploading when Intervals.icu itself fails', async () => {
	const { sync, ops, status } = setup();
	ops.upload.mockResolvedValueOnce(err('Offline') as never);
	expect(await sync()).toEqual(err('Offline'));
	expect(status.read()).toMatchObject(ok({ lastOkAt: null, lastError: 'Offline' }));
});

it('defers until next local midnight when the OAuth budget is exhausted', async () => {
	const { sync, ops, status } = setup();
	ops.importHistory.mockResolvedValue(err(SYNC_BUDGET_EXHAUSTED) as never);
	expect(await sync()).toEqual(err(SYNC_BUDGET_EXHAUSTED));
	const deferred = status.read();
	expect(deferred).toMatchObject(ok({ lastError: SYNC_BUDGET_EXHAUSTED, refused: false }));
	expect(deferred.ok && deferred.value?.deferredUntil).toBe(nextLocalDayStart(now));
	// Background triggers stay quiet while the deferral lasts.
	expect(await sync()).toEqual(ok(null));
	expect(ops.importHistory).toHaveBeenCalledTimes(1);
	// A forced run (reconnect, "sync now") goes, but fails honestly again.
	expect(await sync({ force: true })).toEqual(err(SYNC_BUDGET_EXHAUSTED));
	expect(ops.importHistory).toHaveBeenCalledTimes(2);
	// A later successful run clears the deferral.
	ops.importHistory.mockResolvedValue(ok(finished) as never);
	expect((await sync({ force: true })).ok).toBe(true);
	expect(status.read()).toMatchObject(ok({ lastError: null, deferredUntil: null }));
});
