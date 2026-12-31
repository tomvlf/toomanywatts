// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	firstSyncDay,
	nextLocalDayStart,
	RETRY_AFTER_MS,
	SYNC_INTERVAL_MS,
	syncDue,
	type SyncStatus
} from './sync';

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

it('defers background runs until next local midnight after a budget exhaustion', () => {
	const later = 1000 + 10 * SYNC_INTERVAL_MS;
	const deferred = status({ deferredUntil: later + 1000, lastError: 'budget used up' });
	// Background triggers stay quiet while the deferral lasts, even after the usual hour.
	expect(syncDue(deferred, 'i1', 0, later, false)).toBe(false);
	expect(syncDue(deferred, 'i1', 0, later + 999, false)).toBe(false);
	// Once it has passed, the normal due rules apply again.
	expect(syncDue(deferred, 'i1', 0, later + 1000, false)).toBe(true);
	// A forced run still goes; the gateway refuses its requests without network I/O.
	expect(syncDue(deferred, 'i1', 0, 1001, true)).toBe(true);
	// A deferral of another account does not apply.
	expect(syncDue(deferred, 'other', 0, 1001, false)).toBe(true);
});

it('starts the next local day at local midnight', () => {
	// 2026-12-29 10:00 UTC; the result is the next local midnight, whatever the zone.
	const at = Date.parse('2026-12-29T10:00:00Z');
	const next = nextLocalDayStart(at);
	const date = new Date(next);
	expect(date.getHours()).toBe(0);
	expect(date.getMinutes()).toBe(0);
	expect(date.getDate()).toBe(new Date(at).getDate() + 1);
	expect(next).toBeGreaterThan(at);
	// Month boundaries roll over.
	const endOfMonth = nextLocalDayStart(Date.parse('2026-12-31T23:00:00Z'));
	expect(new Date(endOfMonth).getMonth()).toBe(0); // January
});
