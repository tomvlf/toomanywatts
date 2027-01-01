// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	fakeFitEncoder,
	fixedOAuthPkce,
	memoryConnectionStore,
	memoryOAuthConfigSource,
	memoryOAuthExchange,
	memoryPendingOAuthStore,
	memoryPlanSource,
	memoryUploadLedger,
	memoryActivityImporter,
	memoryImportState,
	memoryUploadSources,
	scriptedIntervalsGateway
} from './memory';
import type { PlanSyncDto } from './plan-sync';
import { err, ok } from '$lib/shared-kernel/types';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 1,
	keyHint: 'abcd',
	credential: { kind: 'apiKey', key: 'abcd' } as const
};

it('stores and clears a connection in memory', () => {
	const store = memoryConnectionStore();
	expect(store.read()).toEqual({ ok: true, value: null });
	store.write(connection);
	expect(store.read()).toEqual({ ok: true, value: connection });
	store.clear();
	expect(store.read()).toEqual({ ok: true, value: null });
});

it('replaces the stored plan in memory', async () => {
	const source = memoryPlanSource();
	expect(await source.latest()).toEqual(ok(null));
	const dto: PlanSyncDto = {
		id: 'p1',
		revision: 1,
		goal: { id: 'g1', name: 'G', date: '2027-06-01', priority: 'A' },
		startDate: '2026-12-01',
		phase: 'base',
		periodization: 'linear',
		generatedAt: 1,
		sessions: []
	};
	source.set(dto);
	expect(await source.latest()).toEqual(ok(dto));
	source.set(null);
	expect(await source.latest()).toEqual(ok(null));
});

it('keeps one upload per activity and athlete', () => {
	const ledger = memoryUploadLedger([
		{ activityId: 'a', athleteId: 'i1', remoteId: 'r1', uploadedAt: 1 }
	]);
	ledger.record({ activityId: 'a', athleteId: 'i1', remoteId: 'r2', uploadedAt: 2 });
	ledger.record({ activityId: 'a', athleteId: 'i2', remoteId: 'r3', uploadedAt: 3 });
	const rows = ledger.list();
	expect(rows.ok && rows.value.map((row) => row.remoteId)).toEqual(['r2', 'r3']);
});

it('finds sources, encodes and answers without a network', async () => {
	expect(await memoryUploadSources([]).get('x')).toEqual({ ok: true, value: null });
	const empty = { sport: 'ride', startedAt: 0, samples: [], laps: [] };
	expect((await fakeFitEncoder.encode(empty)).ok).toBe(false);
	const { gateway, calls } = scriptedIntervalsGateway();
	const credential = { kind: 'apiKey', key: 'k' } as const;
	expect(await gateway.athlete(credential)).toEqual({
		ok: true,
		value: { id: 'i1', name: 'Athlete' }
	});
	const file = { filename: 'a.fit', bytes: new Uint8Array(1), name: 'n', externalId: 'e' };
	expect((await gateway.upload(connection, file)).ok).toBe(true);
	expect(calls).toMatchObject({ athlete: ['k'], upload: [{ athleteId: 'i1', file }] });
});

it('revokes OAuth tokens but never sends a request for API keys', async () => {
	const { gateway, calls } = scriptedIntervalsGateway();
	expect(await gateway.revoke(connection)).toEqual(ok(undefined));
	expect(calls.revoke).toEqual([]);
	const oauth = {
		...connection,
		credential: { kind: 'oauth', accessToken: 'test-token-never-real' } as const
	};
	expect(await gateway.revoke(oauth)).toEqual(ok(undefined));
	expect(calls.revoke).toEqual(['i1']);
	const refused = scriptedIntervalsGateway({ revoke: err('down') }).gateway;
	expect(await refused.revoke(oauth)).toEqual(err('down'));
});

it('fakes the OAuth exchange, pending attempt and PKCE pair', async () => {
	const { exchange, calls } = memoryOAuthExchange();
	const input = { code: 'c', verifier: 'v', redirectUri: 'https://app.example/cb', clientId: '42' };
	expect(await exchange.exchange(input)).toEqual(ok({ accessToken: 'test-token-never-real' }));
	expect(calls).toEqual([input]);
	const failing = memoryOAuthExchange(err('refused')).exchange;
	expect(await failing.exchange(input)).toEqual(err('refused'));
	const pending = memoryPendingOAuthStore();
	expect(pending.read()).toEqual(ok(null));
	const attempt = {
		state: 's',
		verifier: 'v',
		redirectUri: 'https://app.example/cb',
		createdAt: 1
	};
	pending.write(attempt);
	expect(pending.read()).toEqual(ok(attempt));
	pending.clear();
	expect(pending.read()).toEqual(ok(null));
	const pair = { state: 's', verifier: 'v', challenge: 'ch' };
	expect(await fixedOAuthPkce(pair).generate()).toEqual(pair);
	const config = memoryOAuthConfigSource({ clientId: '42' });
	expect(await config.read()).toEqual(ok({ clientId: '42' }));
	expect(await memoryOAuthConfigSource(null).read()).toEqual(ok(null));
});

it('scripts history: listing by window, files and failures', async () => {
	const row = {
		id: 'a',
		startLocal: '2026-12-02T08:00:00',
		type: 'Ride',
		name: null,
		externalId: null,
		source: null,
		fileType: 'fit'
	};
	const { gateway } = scriptedIntervalsGateway({
		activities: ok([row]),
		files: { a: ok(new Uint8Array(1)) }
	});
	expect(await gateway.activities(connection, '2026-12-01', '2026-12-02')).toEqual(ok([row]));
	expect(await gateway.activities(connection, '2026-12-03', '2026-12-04')).toEqual(ok([]));
	expect((await gateway.fitFile(connection, 'a')).ok).toBe(true);
	expect((await gateway.fitFile(connection, 'b')).ok).toBe(false);
	const failing = scriptedIntervalsGateway({ activities: err('down') }).gateway;
	expect(await failing.activities(connection, '2026-12-01', '2026-12-02')).toEqual(err('down'));
	expect(await scriptedIntervalsGateway().gateway.activities(connection, 'a', 'b')).toEqual(ok([]));
});

it('keeps import progress and counts repeated files as duplicates', async () => {
	const state = memoryImportState();
	const progress = { athleteId: 'i1', from: '2026-01-01', next: '2026-01-02', seen: [] };
	state.write(progress);
	expect(state.read()).toEqual(ok(progress));
	const { importer, names } = memoryActivityImporter();
	expect(await importer.importFile('x.fit', new Uint8Array())).toMatchObject(ok({ imported: 1 }));
	expect(await importer.importFile('x.fit', new Uint8Array())).toMatchObject(ok({ duplicates: 1 }));
	expect(names).toEqual(['x.fit', 'x.fit']);
});

it('fakes the calendar, thresholds and their requests', async () => {
	const { memoryPlannedStore, memoryRideThresholds } = await import('./memory');
	const planned = memoryPlannedStore();
	const calendar = { athleteId: 'i1', fetchedAt: 0, oldest: 'a', newest: 'b', workouts: [] };
	planned.write(calendar);
	expect(planned.read()).toEqual(ok(calendar));
	const { thresholds, entries } = memoryRideThresholds([], 70);
	expect(await thresholds.weightOn('2026-01-01')).toEqual(ok(70));
	const entry = { day: '2026-01-01', ftp: 200, paceSeconds: null, hr: null, weightKg: null };
	await thresholds.record(entry);
	expect(await thresholds.history()).toEqual(ok([entry]));
	expect(entries.size).toBe(1);
	const { gateway, calls } = scriptedIntervalsGateway();
	expect(await gateway.plannedWorkouts(connection, 'a', 'b')).toEqual(ok([]));
	expect(await gateway.rideFtp(connection)).toEqual(ok(null));
	expect(await gateway.latestWeight(connection, 'a', 'b')).toEqual(ok(null));
	expect(calls.planned).toEqual([['a', 'b']]);
	expect(calls.weight).toEqual([['a', 'b']]);
});
