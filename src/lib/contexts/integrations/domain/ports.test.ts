// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	fakeFitEncoder,
	memoryConnectionStore,
	memoryUploadLedger,
	memoryUploadSources,
	scriptedIntervalsGateway
} from './ports';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 1,
	keyHint: 'abcd',
	key: 'abcd'
};

it('stores and clears a connection in memory', () => {
	const store = memoryConnectionStore();
	expect(store.read()).toEqual({ ok: true, value: null });
	store.write(connection);
	expect(store.read()).toEqual({ ok: true, value: connection });
	store.clear();
	expect(store.read()).toEqual({ ok: true, value: null });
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
	expect(await gateway.athlete('k')).toEqual({ ok: true, value: { id: 'i1', name: 'Athlete' } });
	const file = { filename: 'a.fit', bytes: new Uint8Array(1), name: 'n', externalId: 'e' };
	expect((await gateway.upload(connection, file)).ok).toBe(true);
	expect(calls).toEqual({ athlete: ['k'], upload: [{ athleteId: 'i1', file }] });
});
