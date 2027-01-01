// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import {
	CONNECTION_KEY,
	FTP_KEY,
	SYNC_BUDGET_KEY,
	SYNC_KEY,
	UPLOADS_KEY,
	localConnectionStore,
	localRemoteFtp,
	localSyncBudget,
	localSyncStatus,
	localUploadLedger
} from './connection.local';

function memoryStorage(initial: Record<string, string> = {}) {
	const items = new Map(Object.entries(initial));
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	};
}
const stored = {
	athleteId: 'i1',
	athleteName: 'A',
	connectedAt: 1,
	keyHint: 'wxyz',
	credential: { kind: 'apiKey', key: 'k-wxyz' } as const
};

describe('localConnectionStore', () => {
	it('keeps the storage key stable so an update never loses a connection', () => {
		expect(CONNECTION_KEY).toBe('tmw.intervals.connection');
	});

	it('round-trips the link and clears it', () => {
		const storage = memoryStorage();
		const store = localConnectionStore(() => storage);
		expect(store.read()).toEqual(ok(null));
		expect(store.write(stored)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(stored));
		store.clear();
		expect(storage.items.has(CONNECTION_KEY)).toBe(false);
	});

	it('round-trips an OAuth credential', () => {
		const storage = memoryStorage();
		const store = localConnectionStore(() => storage);
		const oauth = {
			...stored,
			keyHint: 'real',
			credential: { kind: 'oauth', accessToken: 'test-token-never-real' } as const
		};
		expect(store.write(oauth)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(oauth));
	});

	it('reads a corrupt or partial entry as not connected, and fills a missing hint', () => {
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: '{' })).read()).toEqual(
			ok(null)
		);
		const partial = JSON.stringify({ key: 'k', connectedAt: 1 });
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: partial })).read()).toEqual(
			ok(null)
		);
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: '7' })).read()).toEqual(
			ok(null)
		);
		const badCredential = JSON.stringify({
			athleteId: 'i1',
			connectedAt: 1,
			credential: { kind: 'oauth', accessToken: 5 }
		});
		expect(
			localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: badCredential })).read()
		).toEqual(ok(null));
	});

	it('reads entries saved before the credential union as API-key connections', () => {
		const old = JSON.stringify({ key: 'k-1234', athleteId: 'i1', connectedAt: 1, athleteName: '' });
		expect(localConnectionStore(() => memoryStorage({ [CONNECTION_KEY]: old })).read()).toEqual(
			ok({
				athleteId: 'i1',
				athleteName: null,
				connectedAt: 1,
				keyHint: '1234',
				credential: { kind: 'apiKey', key: 'k-1234' }
			})
		);
	});

	it('reports unavailable or blocked storage', () => {
		const missing = localConnectionStore(() => undefined);
		expect(missing.read().ok).toBe(false);
		expect(missing.write(stored).ok).toBe(false);
		const blocked = localConnectionStore(() => ({
			getItem: () => {
				throw new DOMException('denied', 'SecurityError');
			},
			setItem: () => {
				throw new DOMException('full', 'QuotaExceededError');
			},
			removeItem: () => {}
		}));
		expect(blocked.read().ok).toBe(false);
		expect(blocked.write(stored).ok).toBe(false);
	});
});

describe('localUploadLedger', () => {
	it('keeps the newest upload per activity and athlete and drops malformed rows', () => {
		const storage = memoryStorage({
			[UPLOADS_KEY]: JSON.stringify([
				{ activityId: 'a', athleteId: 'i1', remoteId: 'r1', uploadedAt: 1 },
				{ activityId: 'b', athleteId: 'i1', remoteId: 5, uploadedAt: 1 },
				null
			])
		});
		const ledger = localUploadLedger(() => storage);
		expect(ledger.list()).toEqual(
			ok([{ activityId: 'a', athleteId: 'i1', remoteId: 'r1', uploadedAt: 1 }])
		);
		ledger.record({ activityId: 'a', athleteId: 'i1', remoteId: null, uploadedAt: 2 });
		expect(ledger.list()).toEqual(
			ok([{ activityId: 'a', athleteId: 'i1', remoteId: null, uploadedAt: 2 }])
		);
		expect(localUploadLedger(() => memoryStorage({ [UPLOADS_KEY]: '{}' })).list()).toEqual(ok([]));
	});

	it('reports storage it cannot read', () => {
		const ledger = localUploadLedger(() => undefined);
		expect(
			ledger.record({ activityId: 'a', athleteId: 'i', remoteId: null, uploadedAt: 0 }).ok
		).toBe(false);
	});
});

describe('localImportState', () => {
	it('round-trips progress and drops damaged entries', async () => {
		const { localImportState, IMPORT_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localImportState(() => storage);
		expect(store.read()).toEqual(ok(null));
		const state = { athleteId: 'i1', from: '2026-01-01', next: '2026-02-01', seen: ['a'] };
		store.write(state);
		expect(store.read()).toEqual(ok(state));
		// The initial catch-up flag round-trips both ways; a non-boolean is dropped.
		for (const initial of [true, false]) {
			const flagged = { ...state, initial };
			expect(
				localImportState(() => memoryStorage({ [IMPORT_KEY]: JSON.stringify(flagged) })).read()
			).toEqual(ok(flagged));
		}
		expect(
			localImportState(() =>
				memoryStorage({ [IMPORT_KEY]: JSON.stringify({ ...state, initial: 'yes' }) })
			).read()
		).toEqual(ok(state));
		// Without these two a restart would forget which swims must still be fetched.
		const swims = { ...state, rules: 3, retake: ['swim'], retaken: ['a'] };
		store.write(swims);
		expect(store.read()).toEqual(ok(swims));
		const mixed = JSON.stringify({ ...state, seen: ['a', 3, ''] });
		expect(localImportState(() => memoryStorage({ [IMPORT_KEY]: mixed })).read()).toEqual(
			ok({ ...state, seen: ['a'] })
		);
		for (const bad of [
			{ ...state, next: '2026-02-30' },
			{ ...state, seen: 'a' },
			{ ...state, from: 1 },
			5
		])
			expect(
				localImportState(() => memoryStorage({ [IMPORT_KEY]: JSON.stringify(bad) })).read()
			).toEqual(ok(null));
	});
});

describe('localPlannedStore', () => {
	it('round-trips the copy and drops damaged rows or entries', async () => {
		const { localPlannedStore, PLANNED_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localPlannedStore(() => storage);
		expect(store.read()).toEqual(ok(null));
		const workout = {
			id: 'e',
			day: '2026-12-18',
			name: 'Z2',
			type: 'Ride',
			movingSeconds: 60,
			load: 1,
			externalId: 'toomanywatts:plan:p1:session:s1',
			description: 'coach session'
		};
		const calendar = {
			athleteId: 'i1',
			fetchedAt: 5,
			oldest: '2026-12-10',
			newest: '2027-02-11',
			workouts: [workout]
		};
		store.write(calendar);
		expect(store.read()).toEqual(ok(calendar));
		const mixed = JSON.stringify({
			...calendar,
			workouts: [{ ...workout, type: 3, movingSeconds: -1, load: 'x' }, { id: 'bad' }, null]
		});
		expect(localPlannedStore(() => memoryStorage({ [PLANNED_KEY]: mixed })).read()).toEqual(
			ok({ ...calendar, workouts: [{ ...workout, type: null, movingSeconds: null, load: null }] })
		);
		for (const bad of [{ ...calendar, fetchedAt: 'x' }, { ...calendar, workouts: {} }, 3])
			expect(
				localPlannedStore(() => memoryStorage({ [PLANNED_KEY]: JSON.stringify(bad) })).read()
			).toEqual(ok(null));
	});
});

describe('localSyncStatus', () => {
	it('round-trips the last sync and reads a damaged entry as never synced', async () => {
		const { localSyncStatus, SYNC_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localSyncStatus(() => storage);
		expect(store.read()).toEqual(ok(null));
		const status = {
			athleteId: 'i1',
			lastRunAt: 5,
			lastOkAt: null,
			lastError: 'Offline',
			refused: false
		};
		expect(store.write(status)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(status));
		storage.items.set(
			SYNC_KEY,
			JSON.stringify({ athleteId: 'i1', lastRunAt: 5, lastOkAt: 9, refused: true })
		);
		expect(store.read()).toEqual(
			ok({ athleteId: 'i1', lastRunAt: 5, lastOkAt: 9, lastError: null, refused: true })
		);
		storage.items.set(SYNC_KEY, JSON.stringify({ lastRunAt: 'x' }));
		expect(store.read()).toEqual(ok(null));
	});
});

describe('localWeightImport', () => {
	it('round-trips the connection and reads a damaged entry as not done', async () => {
		const { localWeightImport, WEIGHTS_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localWeightImport(() => storage);
		expect(store.read()).toEqual(ok(null));
		expect(store.write({ athleteId: 'i1', connectedAt: 5 })).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok({ athleteId: 'i1', connectedAt: 5 }));
		for (const bad of [{ athleteId: 'i1' }, { connectedAt: 5 }, 3]) {
			storage.items.set(WEIGHTS_KEY, JSON.stringify(bad));
			expect(store.read()).toEqual(ok(null));
		}
	});
});

it('keeps the FTP last seen on Intervals.icu and drops a damaged one', () => {
	const storage = memoryStorage();
	const store = localRemoteFtp(() => storage);
	expect(store.read()).toEqual(ok(null));
	store.write({ athleteId: 'i1', watts: 250 });
	expect(store.read()).toEqual(ok({ athleteId: 'i1', watts: 250 }));
	storage.items.set(FTP_KEY, '{"athleteId":"i1","watts":"many"}');
	expect(store.read()).toEqual(ok(null));
});

describe('localPlanSyncStore', () => {
	it('round-trips the last push and reads a damaged entry as never pushed', async () => {
		const { localPlanSyncStore, PLAN_SYNC_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localPlanSyncStore(() => storage);
		expect(store.read()).toEqual(ok(null));
		const state = { athleteId: 'i1', planId: 'p1', revision: 3, syncedAt: 5 };
		expect(store.write(state)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(state));
		for (const bad of [
			{ ...state, revision: 0 },
			{ ...state, revision: 1.5 },
			{ ...state, syncedAt: 'x' },
			{ athleteId: 'i1', planId: 'p1' },
			3
		]) {
			storage.items.set(PLAN_SYNC_KEY, JSON.stringify(bad));
			expect(store.read()).toEqual(ok(null));
		}
	});

	it('clears the marker when null is written', async () => {
		const { localPlanSyncStore, PLAN_SYNC_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localPlanSyncStore(() => storage);
		store.write({ athleteId: 'i1', planId: 'p1', revision: 3, syncedAt: 5 });
		expect(store.write(null)).toEqual(ok(undefined));
		expect(storage.items.has(PLAN_SYNC_KEY)).toBe(false);
		expect(store.read()).toEqual(ok(null));
	});

	it('keeps the event-day range and drops a damaged optional day without voiding the marker', async () => {
		const { localPlanSyncStore, PLAN_SYNC_KEY } = await import('./connection.local');
		const storage = memoryStorage();
		const store = localPlanSyncStore(() => storage);
		const state = {
			athleteId: 'i1',
			planId: 'p1',
			revision: 3,
			syncedAt: 5,
			oldestDay: '2026-10-01',
			newestDay: '2027-06-01'
		};
		store.write(state);
		expect(store.read()).toEqual(ok(state));
		// A damaged optional day is dropped, not voiding the marker: the reset cleanup must still run.
		storage.items.set(PLAN_SYNC_KEY, JSON.stringify({ ...state, oldestDay: 'not-a-day' }));
		expect(store.read()).toEqual(
			ok({ athleteId: 'i1', planId: 'p1', revision: 3, syncedAt: 5, newestDay: '2027-06-01' })
		);
		storage.items.set(PLAN_SYNC_KEY, JSON.stringify({ ...state, newestDay: 42 }));
		expect(store.read()).toEqual(
			ok({ athleteId: 'i1', planId: 'p1', revision: 3, syncedAt: 5, oldestDay: '2026-10-01' })
		);
	});

	it('reports unavailable browser storage when constructed without one', async () => {
		const { localPlanSyncStore } = await import('./connection.local');
		// Node has no localStorage global, so the default browser storage is absent.
		expect(localPlanSyncStore().read().ok).toBe(false);
	});
});

describe('localSyncBudget', () => {
	it('keeps the storage key stable and round-trips the daily budget', () => {
		expect(SYNC_BUDGET_KEY).toBe('tmw.intervals.syncBudget');
		const storage = memoryStorage();
		const store = localSyncBudget(() => storage);
		expect(store.read()).toEqual(ok(null));
		const budget = { day: '2026-12-29', remaining: 79 };
		expect(store.write(budget)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(budget));
	});

	it('reads a damaged budget as missing so the day starts fresh', () => {
		expect(localSyncBudget(() => memoryStorage({ [SYNC_BUDGET_KEY]: '{' })).read()).toEqual(
			ok(null)
		);
		for (const damaged of [
			{ day: 'not-a-day', remaining: 3 },
			{ day: '2026-12-29', remaining: -1 },
			{ day: '2026-12-29', remaining: 1.5 }
		]) {
			expect(
				localSyncBudget(() => memoryStorage({ [SYNC_BUDGET_KEY]: JSON.stringify(damaged) })).read()
			).toEqual(ok(null));
		}
	});
});

describe('localSyncStatus deferral', () => {
	it('round-trips a budget deferral and reads older statuses without one', () => {
		const storage = memoryStorage();
		const store = localSyncStatus(() => storage);
		const status = {
			athleteId: 'i1',
			lastRunAt: 1,
			lastOkAt: null,
			lastError: 'budget used up',
			refused: false,
			deferredUntil: 999
		};
		expect(store.write(status)).toEqual(ok(undefined));
		expect(store.read()).toEqual(ok(status));
		// A status saved before deferrals existed reads without the field.
		storage.items.set(
			SYNC_KEY,
			JSON.stringify({
				athleteId: 'i1',
				lastRunAt: 1,
				lastOkAt: 1,
				lastError: null,
				refused: false
			})
		);
		expect(store.read()).toEqual(
			ok({ athleteId: 'i1', lastRunAt: 1, lastOkAt: 1, lastError: null, refused: false })
		);
	});
});
