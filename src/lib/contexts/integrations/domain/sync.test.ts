// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { firstSyncDay, RETRY_AFTER_MS, SYNC_INTERVAL_MS, syncDue, type SyncStatus } from './sync';

const status = (over: Partial<SyncStatus> = {}): SyncStatus => ({
	athleteId: 'i1',
	lastRunAt: 1000,
	lastOkAt: 1000,
	lastError: null,
	refused: false,
	...over
});

it('syncs once an hour, sooner after a failure, and at once when forced or newly connected', () => {
	expect(syncDue(null, 'i1', 0, 5, false)).toBe(true);
	expect(syncDue(status(), 'i1', 0, 1000 + SYNC_INTERVAL_MS - 1, false)).toBe(false);
	expect(syncDue(status(), 'i1', 0, 1000 + SYNC_INTERVAL_MS, false)).toBe(true);
	const stopped = status({ lastOkAt: null, lastError: 'Offline' });
	expect(syncDue(stopped, 'i1', 0, 1000 + RETRY_AFTER_MS, false)).toBe(true);
	// A run that reached its end but passed over one activity need not hurry.
	const partly = status({ lastError: '1 activity could not be imported.' });
	expect(syncDue(partly, 'i1', 0, 1000 + RETRY_AFTER_MS, false)).toBe(false);
	expect(syncDue(status(), 'i1', 0, 1001, true)).toBe(true);
	expect(syncDue(status(), 'i1', 2000, 2001, false)).toBe(true);
	expect(syncDue(status(), 'other', 0, 1001, false)).toBe(true);
});

it('stops after a refused key until the athlete connects again', () => {
	const refused = status({ refused: true, lastError: 'refused' });
	expect(syncDue(refused, 'i1', 0, 1000 + 10 * SYNC_INTERVAL_MS, true)).toBe(false);
	expect(syncDue(refused, 'i1', 5000, 5001, false)).toBe(true);
});

it('looks back one week on the first sync', () => {
	expect(firstSyncDay('2026-12-19')).toBe('2026-12-13');
});
