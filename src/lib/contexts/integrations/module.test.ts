// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import {
	fakeFitEncoder,
	memoryConnectionStore,
	memoryUploadLedger,
	memoryUploadSources,
	memoryActivityImporter,
	memoryImportState,
	memoryMorningReadings,
	memoryPastWeights,
	memoryPlannedStore,
	memoryPlanImporter,
	memoryPlanSource,
	memoryPlanSyncStore,
	memoryRemoteFtp,
	memoryRideThresholds,
	memorySyncStatus,
	memoryUploadCandidates,
	memoryWeightImport,
	memoryWorkoutExportSource,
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
		state: memoryImportState(),
		importer: memoryActivityImporter().importer,
		planned: memoryPlannedStore(),
		thresholds: memoryRideThresholds().thresholds,
		bus: new EventBus(),
		clock: fixedClock(1),
		riding: () => false,
		status: memorySyncStatus(),
		candidates: memoryUploadCandidates(),
		morning: memoryMorningReadings().readings,
		pastWeights: memoryPastWeights().weights,
		weightImport: memoryWeightImport(),
		remoteFtp: memoryRemoteFtp(),
		planSource: memoryPlanSource(),
		workoutExport: memoryWorkoutExportSource(),
		planImporter: memoryPlanImporter().importer,
		planSync: memoryPlanSyncStore()
	});
	await app.connect('key');
	expect(app.connection()).toMatchObject(ok({ athleteId: 'i1' }));
	expect(app.uploadStatus('a')).toEqual(ok(null));
	expect((await app.upload('a')).ok).toBe(false);
	expect(app.importStatus()).toEqual(ok(null));
	expect((await app.importHistory({ from: '1970-01-01' })).ok).toBe(true);
	expect((await app.refreshPlanned()).ok).toBe(true);
	expect(await app.importWellness()).toEqual(ok([]));
	expect(await app.importPastWeights()).toEqual(ok(0));
	expect(app.planned('1970-01-01', '1970-01-31')).toMatchObject(ok({ workouts: [] }));
	expect(await app.importThresholds()).toEqual(
		ok({ ftp: { kind: 'missing' }, weight: { kind: 'missing' } })
	);
	expect(app.syncStatus()).toEqual(ok(null));
	expect((await app.sync()).ok).toBe(true);
	expect(app.syncStatus()).toMatchObject(ok({ athleteId: 'i1' }));
	expect(app.disconnect()).toEqual(ok(undefined));
	// Without a key nothing syncs.
	expect(await app.sync({ force: true })).toEqual(ok(null));
});
