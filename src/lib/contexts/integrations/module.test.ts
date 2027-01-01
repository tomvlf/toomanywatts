// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { IMPORT_BUSY, memoryImportLock } from '$lib/shared-kernel/import-lock';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	fakeFitEncoder,
	fixedOAuthPkce,
	memoryConnectionStore,
	memoryOAuthConfigSource,
	memoryOAuthExchange,
	memoryPendingOAuthStore,
	memoryUploadLedger,
	memoryUploadSources,
	memoryActivityImporter,
	memoryImportState,
	memoryLocalActivities,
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

/** The composition deps, with the OAuth ports faked. */
function deps() {
	return {
		gateway: scriptedIntervalsGateway().gateway,
		store: memoryConnectionStore(),
		ledger: memoryUploadLedger(),
		sources: memoryUploadSources([]),
		encoder: fakeFitEncoder,
		state: memoryImportState(),
		importer: memoryActivityImporter().importer,
		local: memoryLocalActivities(),
		lock: memoryImportLock(),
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
		planSync: memoryPlanSyncStore(),
		oauthConfig: memoryOAuthConfigSource(),
		oauthExchange: memoryOAuthExchange().exchange,
		pendingOAuth: memoryPendingOAuthStore(),
		pkce: fixedOAuthPkce({ state: 's', verifier: 'v', challenge: 'ch' })
	};
}

it('composes connect, status and upload over one store', async () => {
	const app = integrations(deps());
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
	expect(await app.disconnect()).toEqual(ok(undefined));
	// Without a key nothing syncs.
	expect(await app.sync({ force: true })).toEqual(ok(null));
});

it('composes the OAuth flow over the same ports', async () => {
	const app = integrations(deps());
	expect(await app.oauthConfig()).toEqual(ok({ clientId: '42' }));
	const begun = await app.beginOAuth('https://app.example');
	expect(begun.ok).toBe(true);
	const url = new URL(begun.ok ? begun.value : '');
	expect(url.searchParams.get('client_id')).toBe('42');
	expect(url.searchParams.get('state')).toBe('s');
	// The whole flow completes through the composed ports and stores the connection.
	const completed = await app.completeOAuth({ code: 'code-1', state: 's' });
	expect(completed).toMatchObject(ok({ athleteId: 'i1' }));
	expect(app.connection()).toMatchObject(ok({ athleteId: 'i1' }));
	// The connect kicks the sync at once: the callback page loads fresh, so the background
	// triggers may not be listening yet.
	await vi.waitFor(() =>
		expect(app.syncStatus()).toMatchObject(ok({ athleteId: 'i1', lastRunAt: 1 }))
	);
});

it('hides OAuth when the deployment has no configuration', async () => {
	const app = integrations({ ...deps(), oauthConfig: memoryOAuthConfigSource(null) });
	expect(await app.oauthConfig()).toEqual(ok(null));
	expect((await app.beginOAuth('https://app.example')).ok).toBe(false);
});

it('counts the requests one background sync run makes (phase 2b instrumentation)', async () => {
	const scripted = scriptedIntervalsGateway({ ftp: ok(250) });
	const app = integrations({ ...deps(), gateway: scripted.gateway });
	await app.connect('key');
	const count = () =>
		Object.values(scripted.calls).reduce((total, rows) => total + rows.length, 0);
	const before = count();
	expect((await app.sync()).ok).toBe(true);
	// The first run after connecting makes 6 requests through the real use cases over the
	// scripted gateway: 1 activity recheck, 1 planned workouts, 1 FTP, 1 weight, 1 wellness
	// and 1 past-weights span (ten years in one request). Steady-state runs make 2-3; heavy
	// runs add FIT files or bulk ZIPs, uploads and the bulk plan delete (see SyncIntervals.ts).
	expect(count() - before).toBe(6);
	// A second run straight away reuses the fresh planned copy and FTP marker: only the
	// activity recheck, the weight and the incremental wellness read remain.
	expect((await app.sync({ force: true })).ok).toBe(true);
	expect(count() - before).toBe(6 + 3);
});

it('says so when an import by hand cannot get its turn, and stops with the athlete', async () => {
	const lock = memoryImportLock(false);
	const app = integrations({ ...deps(), lock });
	await app.connect('key');
	const stop = new AbortController();
	stop.abort();
	expect(await app.importHistory({ from: '1970-01-01', signal: stop.signal })).toMatchObject(
		ok({ stopped: { why: 'stop' } })
	);
	void lock.attempt(() => new Promise(() => {}));
	expect(await app.importHistory({ from: '1970-01-01' })).toEqual(err(IMPORT_BUSY));
});
