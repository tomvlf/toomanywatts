// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { type ConnectionStore, type UploadLedger } from '../../domain/ports';
import {
	fakeFitEncoder,
	memoryConnectionStore,
	memoryUploadLedger,
	memoryUploadSources,
	scriptedIntervalsGateway
} from '../../domain/memory';
import type { UploadSource } from '../../domain/upload';
import { UploadActivity } from './UploadActivity';

const connection = {
	athleteId: 'i9',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'abcd',
	credential: { kind: 'apiKey', key: 'k-abcd' } as const
};
const ride: UploadSource = {
	id: 'ride-1',
	sport: 'ride',
	startedAt: 1_000,
	simulated: false,
	samples: [{ at: 1_000, power: 200, hr: null, cadence: 90, speedMps: null }],
	positions: []
};

function setup(
	options: {
		answer?: Parameters<typeof scriptedIntervalsGateway>[0];
		store?: ConnectionStore;
		ledger?: UploadLedger;
		riding?: boolean;
		sources?: UploadSource[];
	} = {}
) {
	const { gateway, calls } = scriptedIntervalsGateway(options.answer);
	const ledger = options.ledger ?? memoryUploadLedger();
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('IntervalsActivityUploaded', (data) => events.push(data));
	const upload = UploadActivity({
		store: options.store ?? memoryConnectionStore(connection),
		sources: memoryUploadSources(options.sources ?? [ride]),
		encoder: fakeFitEncoder,
		gateway,
		ledger,
		bus,
		clock: fixedClock(7),
		riding: () => options.riding ?? false
	});
	return { upload, calls, ledger, events };
}

describe('UploadActivity', () => {
	it('sends one FIT file with the stable external ID and notes the upload', async () => {
		const { upload, calls, ledger, events } = setup();
		const result = await upload('ride-1');
		expect(result).toEqual(
			ok({ activityId: 'ride-1', athleteId: 'i9', remoteId: 'r1', uploadedAt: 7, created: true })
		);
		expect(calls.upload).toEqual([
			{
				athleteId: 'i9',
				file: {
					filename: 'ride-1.fit',
					bytes: new Uint8Array(1),
					name: 'Too Many Watts ride',
					externalId: 'toomanywatts:ride-1'
				}
			}
		]);
		expect(ledger.list()).toMatchObject({ ok: true, value: [{ activityId: 'ride-1' }] });
		expect(events).toEqual([{ activityId: 'ride-1', remoteId: 'r1' }]);
	});

	it('reports a file Intervals.icu already had as not created', async () => {
		const { upload } = setup({ answer: { upload: ok({ remoteId: null, created: false }) } });
		expect(await upload('ride-1')).toMatchObject({ ok: true, value: { created: false } });
	});

	it('notes nothing when the upload fails', async () => {
		const { upload, ledger, events } = setup({ answer: { upload: err('offline') } });
		expect(await upload('ride-1')).toEqual(err('offline'));
		expect(ledger.list()).toEqual(ok([]));
		expect(events).toEqual([]);
	});

	it('sends nothing during a ride, without a link or for a missing activity', async () => {
		for (const options of [
			{ riding: true },
			{ store: memoryConnectionStore() },
			{ store: { ...memoryConnectionStore(), read: () => err('blocked') } },
			{ sources: [] },
			{ sources: [{ ...ride, simulated: true }] }
		]) {
			const { upload, calls } = setup(options);
			expect((await upload('ride-1')).ok).toBe(false);
			expect(calls.upload).toEqual([]);
		}
	});

	it('passes source and encoder failures through', async () => {
		const { gateway, calls } = scriptedIntervalsGateway();
		const deps = {
			store: memoryConnectionStore(connection),
			sources: { get: async () => err('storage') },
			encoder: fakeFitEncoder,
			gateway,
			ledger: memoryUploadLedger(),
			bus: new EventBus(),
			clock: fixedClock(0),
			riding: () => false
		};
		expect(await UploadActivity(deps)('ride-1')).toEqual(err('storage'));
		const encoder = { sports: ['ride'], encode: async () => err('too long') };
		expect(
			await UploadActivity({ ...deps, sources: memoryUploadSources([ride]), encoder })('ride-1')
		).toEqual({ ...err('too long'), scope: 'activity' });
		expect(calls.upload).toEqual([]);
	});

	it('says the upload happened even when the device could not note it', async () => {
		const ledger = { ...memoryUploadLedger(), record: () => err('quota') };
		const result = await setup({ ledger }).upload('ride-1');
		expect(result.ok).toBe(false);
		expect(!result.ok && result.error).toMatch(/Intervals.icu has the activity/);
	});
});
