// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { addDays, localDay } from '../../domain/history';
import type { PlannedWorkout } from '../../domain/planned';
import {
	encodeManifestPayload,
	planManifestExternalId,
	type PlanSyncDto,
	type PlanSyncSession
} from '../../domain/plan-sync';
import { type PlanImporter, type PlanSyncStore } from '../../domain/ports';
import {
	memoryConnectionStore,
	memoryPlanImporter,
	memoryPlanSource,
	memoryPlanSyncStore,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { ImportPlanFromIntervals } from './ImportPlanFromIntervals';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
const now = Date.parse('2026-12-19T10:00:00Z');

const plan: PlanSyncDto = {
	id: 'p1',
	revision: 2,
	goal: { id: 'g1', name: 'Gran fondo', date: '2027-06-01', priority: 'A' },
	startDate: '2026-12-01',
	phase: 'base',
	periodization: 'linear',
	generatedAt: 1,
	sessions: []
};
const session: PlanSyncSession = {
	id: 's1',
	date: '2026-12-20',
	workoutId: 'w1',
	workoutName: 'Sweet spot',
	sport: 'ride',
	minutes: 60,
	intensity: 'hard',
	phase: 'base',
	estimatedTss: 75
};

/**
 * One NOTE-category manifest event. The description is the encoded plan payload unless one is
 * given explicitly (damaged or missing descriptions).
 */
const manifestEvent = (
	id: string,
	p: PlanSyncDto,
	sessions: readonly PlanSyncSession[],
	description?: string | null
): PlannedWorkout => ({
	id,
	day: '2026-12-20',
	name: 'TMW plan data',
	type: null,
	movingSeconds: null,
	load: null,
	externalId: planManifestExternalId(p.id),
	description: description === undefined ? encodeManifestPayload(p, sessions) : description
});

function setup(
	options: {
		remote?: readonly PlannedWorkout[];
		existing?: PlanSyncDto | null;
		riding?: boolean;
		connected?: boolean;
		importer?: PlanImporter;
		planSync?: PlanSyncStore;
	} = {}
) {
	// Only the NOTE-category answer is scripted: a use case that forgot the category would read
	// the empty WORKOUT answer and every import test would fail.
	const fake = scriptedIntervalsGateway({ plannedNotes: ok(options.remote ?? []) });
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('IntervalsPlanImported', (data) => events.push(data));
	const memory = memoryPlanImporter();
	const planSync = options.planSync ?? memoryPlanSyncStore();
	const importPlan = ImportPlanFromIntervals({
		gateway: fake.gateway,
		store: memoryConnectionStore(options.connected === false ? null : connection),
		planSource: memoryPlanSource(options.existing ?? null),
		planImporter: options.importer ?? memory.importer,
		planSync,
		clock: fixedClock(now),
		riding: () => options.riding ?? false,
		bus
	});
	return { importPlan, calls: fake.calls, drafts: memory.drafts, events, planSync };
}

it('imports the plan from its manifest event and marks the revision as already synced', async () => {
	const second = { ...session, id: 's2', date: '2026-12-21' };
	const { importPlan, drafts, events, planSync } = setup({
		remote: [manifestEvent('e1', plan, [session, second])]
	});
	const result = await importPlan();
	expect(result).toEqual(ok({ planId: 'p1', sessions: 2, skipped: [] }));
	expect(drafts).toHaveLength(1);
	expect(drafts[0].planId).toBe('p1');
	expect(drafts[0].remoteRevision).toBe(2);
	expect(drafts[0].sessions.map((row) => row.id)).toEqual(['s1', 's2']);
	expect(drafts[0].sessions.every((row) => row.status === 'planned')).toBe(true);
	expect(events).toEqual([{ planId: 'p1', sessions: 2, skipped: [] }]);
	// The marker stops the next background sync from re-pushing (and wiping) the imported plan,
	// and records the listed day range so a later reset cleanup finds every event seen here.
	const marked = localDay(now);
	expect(planSync.read()).toEqual(
		ok({
			athleteId: 'i1',
			planId: 'p1',
			revision: 1,
			syncedAt: now,
			oldestDay: addDays(marked, -370),
			newestDay: addDays(marked, 370)
		})
	);
});

it('reads manifests up to a year back, because the manifest dates from its last push', async () => {
	const { importPlan, calls } = setup({ remote: [manifestEvent('e1', plan, [session])] });
	await importPlan();
	const today = localDay(now);
	expect(calls.planned[0]).toEqual([addDays(today, -370), addDays(today, 370)]);
});

it('refuses during a ride, without a key, and when a local plan exists', async () => {
	const remote = [manifestEvent('e1', plan, [session])];
	const riding = setup({ riding: true, remote });
	expect(await riding.importPlan()).toEqual(err('Intervals.icu waits until the ride ends.'));
	const unlinked = setup({ connected: false, remote });
	expect(await unlinked.importPlan()).toEqual(err('Connect Intervals.icu in Settings first.'));
	const existing = setup({ existing: plan, remote });
	expect(await existing.importPlan()).toEqual(
		err('A coaching plan already exists on this device. Reset it before importing.')
	);
	expect(existing.calls.planned).toHaveLength(0);
});

it('reports when no plan manifest is on the calendar', async () => {
	const { importPlan } = setup({ remote: [] });
	expect(await importPlan()).toEqual(
		err('No Too Many Watts plan was found on the Intervals.icu calendar.')
	);
});

it('ignores NOTE events that are not TMW manifests', async () => {
	const foreign: PlannedWorkout = {
		...manifestEvent('e1', plan, [session]),
		externalId: 'someone-elses-note'
	};
	const { importPlan } = setup({ remote: [foreign] });
	expect(await importPlan()).toEqual(
		err('No Too Many Watts plan was found on the Intervals.icu calendar.')
	);
});

it('reports a damaged manifest and imports the readable ones', async () => {
	const damaged = manifestEvent('e2', plan, [session], '{not json}');
	const { importPlan } = setup({
		remote: [manifestEvent('e1', plan, [session]), damaged]
	});
	const result = await importPlan();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.sessions).toBe(1);
	expect(result.value.skipped.join(' ')).toContain('is damaged');
});

it('reports a manifest without a description', async () => {
	const empty = manifestEvent('e2', plan, [session], null);
	const { importPlan } = setup({
		remote: [manifestEvent('e1', plan, [session]), empty]
	});
	const result = await importPlan();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.sessions).toBe(1);
	expect(result.value.skipped.join(' ')).toContain('no description');
});

it('fails when every manifest is damaged', async () => {
	const damaged = manifestEvent('e2', plan, [session], '{not json}');
	const { importPlan } = setup({ remote: [damaged] });
	const result = await importPlan();
	expect(result.ok).toBe(false);
	if (result.ok) return;
	expect(result.error).toContain('No readable Too Many Watts plan');
});

it('imports the highest-revision plan and reports the others as left out', async () => {
	const other: PlanSyncDto = { ...plan, id: 'p2', revision: 5 };
	const { importPlan } = setup({
		remote: [
			manifestEvent('e1', plan, [session]),
			manifestEvent('e2', other, [{ ...session, id: 's9' }])
		]
	});
	const result = await importPlan();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.planId).toBe('p2');
	expect(result.value.skipped.join(' ')).toContain('Plan "p1" (revision 2) was left out');
});

it('keeps a coaching command failure as an error and writes no marker', async () => {
	const importer: PlanImporter = { import: async () => err('refused') };
	const { importPlan, planSync } = setup({
		remote: [manifestEvent('e1', plan, [session])],
		importer
	});
	expect(await importPlan()).toEqual(err('refused'));
	expect(planSync.read()).toEqual(ok(null));
});

it('keeps the import when the sync marker cannot be saved, and says so', async () => {
	const planSync: PlanSyncStore = { read: () => ok(null), write: () => err('storage full') };
	const { importPlan, drafts } = setup({
		remote: [manifestEvent('e1', plan, [session])],
		planSync
	});
	const result = await importPlan();
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(drafts).toHaveLength(1);
	expect(result.value.skipped.join(' ')).toContain('sync marker could not be saved');
});

const baseDeps = () => ({
	gateway: scriptedIntervalsGateway().gateway,
	store: memoryConnectionStore(connection),
	planSource: memoryPlanSource(),
	planImporter: memoryPlanImporter().importer,
	planSync: memoryPlanSyncStore(),
	clock: fixedClock(now),
	riding: () => false,
	bus: new EventBus()
});

it('reports a store read failure', async () => {
	const run = ImportPlanFromIntervals({
		...baseDeps(),
		store: { read: () => err('disk'), write: () => ok(undefined), clear: () => ok(undefined) }
	});
	expect(await run()).toEqual(err('disk'));
});

it('reports a plan source failure', async () => {
	const run = ImportPlanFromIntervals({
		...baseDeps(),
		planSource: { latest: async () => err('coach broke') }
	});
	expect(await run()).toEqual(err('coach broke'));
});

it('reports a calendar read failure', async () => {
	const gateway = scriptedIntervalsGateway({ plannedNotes: err('offline') }).gateway;
	const run = ImportPlanFromIntervals({ ...baseDeps(), gateway });
	expect(await run()).toEqual(err('offline'));
});
