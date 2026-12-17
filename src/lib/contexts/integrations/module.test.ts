// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import {
	fakeFitEncoder,
	memoryConnectionStore,
	memoryUploadLedger,
	memoryUploadSources,
	scriptedIntervalsGateway
} from './domain/ports';
import { integrations } from './module';

it('composes connect, status and upload over one store', async () => {
	const app = integrations({
		gateway: scriptedIntervalsGateway().gateway,
		store: memoryConnectionStore(),
		ledger: memoryUploadLedger(),
		sources: memoryUploadSources([]),
		encoder: fakeFitEncoder,
		bus: new EventBus(),
		clock: fixedClock(1),
		riding: () => false
	});
	await app.connect('key');
	expect(app.connection()).toMatchObject(ok({ athleteId: 'i1' }));
	expect(app.uploadStatus('a')).toEqual(ok(null));
	expect((await app.upload('a')).ok).toBe(false);
	expect(app.disconnect()).toEqual(ok(undefined));
});
