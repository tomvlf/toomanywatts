// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import { addDays, localDay } from '../../domain/history';
import type { PlannedWorkout } from '../../domain/planned';
import type { PlanSyncDto } from '../../domain/plan-sync';
import { PLAN_ELSEWHERE } from '../../domain/sync';
import { parseManifestPayload } from '../../domain/plan-sync';
import type { WorkoutExportDto } from '../../domain/workout-file';
import {
	type ConnectionStore,
	type ItemResult,
	type PlanSource,
	type PlanSyncState,
	type PlanSyncStore,
	type WorkoutExportSource
} from '../../domain/ports';
import {
	memoryConnectionStore,
	memoryPlanSource,
	memoryPlanSyncStore,
	memoryWorkoutExportSource,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { SyncPlanToIntervals } from './SyncPlanToIntervals';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
const now = 1_700_000_000_000;
const today = '2026-12-17';

const rideWorkout: WorkoutExportDto = {
	id: 'w1',
	name: 'Sweet spot',
	sport: 'ride',
	steps: [{ minutes: 60, percent: 80, kind: 'percent' }]
};
const runWorkout: WorkoutExportDto = {
	id: 'w2',
	name: 'Easy run',
	sport: 'run',
	steps: [{ minutes: 30, percent: 60, kind: 'percent' }]
};

const plan: PlanSyncDto = {
	id: 'p1',
	revision: 2,
	goal: { id: 'g1', name: 'Gran fondo', date: '2027-06-01', priority: 'A' },
	startDate: '2026-12-01',
	phase: 'base',
	periodization: 'linear',
	generatedAt: 1,
	sessions: [
		{
			id: 's-past',
			date: '2026-12-10',
			workoutId: 'w1',
			sport: 'ride',
			minutes: 60,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 60,
			status: 'completed'
		},
		{
			id: 's-today',
			date: '2026-12-17',
			workoutId: 'w1',
			sport: 'ride',
			minutes: 60,
			intensity: 'hard',
			phase: 'base',
			estimatedTss: 75,
			status: 'planned'
		},
		{
			id: 's-null',
			date: '2026-12-18',
			workoutId: 'w2',
			sport: 'run',
			minutes: 30,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: null,
			status: 'planned'
		}
	]
};

/** One remote calendar event; foreign events carry no TMW prefix. */
const remote = (id: string, externalId: string | null, day: string = today): PlannedWorkout => ({
	id,
	day,
	name: 'Remote',
	type: 'Ride',
	movingSeconds: 60,
	load: null,
	externalId,
	description: null
});

function setup(
	options: {
		plan?: PlanSyncDto | null;
		workouts?: readonly WorkoutExportDto[];
		remote?: readonly PlannedWorkout[];
		notes?: readonly PlannedWorkout[];
		state?: PlanSyncState | null;
		riding?: boolean | (() => boolean);
		connected?: boolean;
		upsert?: ItemResult<void>;
		remove?: ItemResult<void>;
		plannedError?: string;
		notesError?: string;
		store?: ConnectionStore;
		planSyncStore?: PlanSyncStore;
		planSource?: PlanSource;
		workoutExport?: WorkoutExportSource;
	} = {}
) {
	const fake = scriptedIntervalsGateway({
		planned: options.plannedError ? err(options.plannedError) : ok(options.remote ?? []),
		plannedNotes: options.notesError ? err(options.notesError) : ok(options.notes ?? []),
		upsert: options.upsert,
		remove: options.remove
	});
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('IntervalsPlanSynced', (data) => events.push(data));
	const syncStore = options.planSyncStore ?? memoryPlanSyncStore(options.state ?? null);
	const sync = SyncPlanToIntervals({
		gateway: fake.gateway,
		store: options.store ?? memoryConnectionStore(options.connected === false ? null : connection),
		planSource:
			options.planSource ?? memoryPlanSource(options.plan === undefined ? plan : options.plan),
		workoutExport:
			options.workoutExport ??
			memoryWorkoutExportSource(options.workouts ?? [rideWorkout, runWorkout]),
		planSync: syncStore,
		clock: { now: () => now },
		riding: () =>
			typeof options.riding === 'function' ? options.riding() : (options.riding ?? false),
		bus
	});
	return { sync, calls: fake.calls, syncStore, events };
}

it('pushes future planned sessions with files and a manifest, and reports every skip', async () => {
	const { sync, calls, syncStore, events } = setup();
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value).toMatchObject({ pushed: 3, deleted: 0 });
	expect(result.value?.skipped).toHaveLength(2);
	expect(calls.upsert).toHaveLength(1);
	const [first, second, manifest] = calls.upsert[0].events;
	expect(first).toMatchObject({
		externalId: 'toomanywatts:plan:p1:session:s-today',
		name: 'Sweet spot',
		type: 'Ride',
		movingSeconds: 3600,
		load: 75
	});
	expect(first.filename?.endsWith('.zwo')).toBe(true);
	expect(first.fileContents).toContain('<workout_file>');
	expect(first.description).toContain('Too Many Watts coach plan');
	expect(first.description).not.toContain('---tmw-plan---');
	expect(second).toMatchObject({
		externalId: 'toomanywatts:plan:p1:session:s-null',
		load: null
	});
	expect(second).not.toHaveProperty('filename');
	// The manifest rides in the same bulk upsert as a NOTE event and carries the full plan JSON.
	expect(manifest).toMatchObject({
		externalId: 'toomanywatts:plan:p1:manifest',
		category: 'NOTE',
		name: 'TMW plan data',
		load: null
	});
	const parsed = parseManifestPayload(manifest.description ?? null);
	expect(parsed.ok).toBe(true);
	if (!parsed.ok || !parsed.value) return;
	expect(parsed.value.plan.id).toBe('p1');
	expect(parsed.value.plan.revision).toBe(2);
	expect(parsed.value.sessions.map((session) => session.id)).toEqual(['s-today', 's-null']);
	expect(parsed.value.sessions[0].workoutName).toBe('Sweet spot');
	expect(parsed.value.sessions[1].estimatedTss).toBe(null);
	expect(syncStore.read()).toEqual(
		ok({
			athleteId: 'i1',
			planId: 'p1',
			revision: 2,
			syncedAt: now,
			oldestDay: today,
			newestDay: '2026-12-18'
		})
	);
	expect(events).toHaveLength(1);
});

it('sends nothing when the revision is unchanged, unless forced', async () => {
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 };
	const quiet = setup({ state });
	expect(await quiet.sync({ today })).toEqual(ok(null));
	expect(quiet.calls.upsert).toHaveLength(0);
	expect(quiet.calls.planned).toHaveLength(0);
	const forced = setup({ state });
	expect((await forced.sync({ today, force: true })).ok).toBe(true);
	expect(forced.calls.upsert).toHaveLength(1);
});

it('refuses during a ride, without a key, and is quiet without a plan', async () => {
	const riding = setup({ riding: true });
	expect(await riding.sync({ today })).toEqual(err('Intervals.icu waits until the ride ends.'));
	expect(riding.calls.upsert).toHaveLength(0);
	const unlinked = setup({ connected: false });
	expect(await unlinked.sync({ today })).toEqual(err('Connect Intervals.icu in Settings first.'));
	const empty = setup({ plan: null });
	expect(await empty.sync({ today })).toEqual(ok(null));
	expect(empty.calls.upsert).toHaveLength(0);
});

it('deletes stale marked events and never touches foreign ones', async () => {
	const { sync, calls } = setup({
		remote: [
			remote('r1', 'toomanywatts:plan:p1:session:s-gone'),
			remote('r2', 'someone-elses-event'),
			remote('r3', null)
		],
		notes: [remote('r4', 'toomanywatts:plan:p2:manifest'), remote('r5', 'someone-elses-note')]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(2);
	expect(calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1', 'r4'] }]);
});

it('caps deletes per run and does not forget the rest', async () => {
	const stale = Array.from({ length: 25 }, (_, index) =>
		remote(`r${index}`, `toomanywatts:plan:p1:session:old-${index}`)
	);
	const { sync, calls, syncStore } = setup({ remote: stale });
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(calls.remove).toHaveLength(1);
	expect(calls.remove[0].eventIds).toHaveLength(20);
	expect(result.value?.deleted).toBe(20);
	expect(syncStore.read()).toMatchObject({ value: { unfinished: ['p1'] } });
	expect(result.value?.skipped.join(' ')).toContain('remain');
	// The same revision goes out again until the calendar is clean.
	expect((await sync({ today })).ok).toBe(true);
	expect(calls.remove).toHaveLength(2);
});

it('collects a delete failure and retries next time instead of forgetting', async () => {
	const { sync, syncStore } = setup({
		remote: [remote('r1', 'toomanywatts:plan:p1:session:s-gone')],
		remove: err('nope')
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(0);
	expect(result.value?.skipped.join(' ')).toContain('Could not delete 1 stale event(s)');
	expect(syncStore.read()).toMatchObject({ value: { unfinished: ['p1'] } });
});

it('stops on an upsert failure without deleting or writing the store', async () => {
	const { sync, calls, syncStore } = setup({
		remote: [remote('r1', 'toomanywatts:plan:p1:session:s-gone')],
		upsert: err('offline')
	});
	expect(await sync({ today })).toEqual(err('offline'));
	expect(calls.remove).toHaveLength(0);
	expect(syncStore.read()).toEqual(ok(null));
});

it('defers a session whose workout cannot be read and never deletes its remote event', async () => {
	const { sync, calls, syncStore } = setup({
		workouts: [rideWorkout],
		remote: [remote('r9', 'toomanywatts:plan:p1:session:s-null')],
		notes: [remote('r8', 'toomanywatts:plan:p1:manifest')]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	// Only the readable session is pushed; the manifest is not rewritten without the deferred one.
	expect(result.value?.pushed).toBe(1);
	expect(result.value?.deleted).toBe(0);
	expect(result.value?.skipped.join(' ')).toContain('Workout "w2" could not be read');
	expect(result.value?.skipped.join(' ')).toContain('left untouched');
	// The deferred session's event and the previous manifest stay desired, so nothing is deleted.
	expect(calls.remove).toHaveLength(0);
	expect(calls.upsert[0].events.map((event) => event.externalId)).toEqual([
		'toomanywatts:plan:p1:session:s-today'
	]);
	// The push is not finished while anything is deferred: the next run retries it.
	expect(syncStore.read()).toMatchObject({ value: { unfinished: ['p1'] } });
});

it('cleans every marked event off the calendar after a reset, then clears the marker', async () => {
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 };
	const { sync, calls, syncStore } = setup({
		plan: null,
		state,
		remote: [remote('r1', 'toomanywatts:plan:p1:session:s-today'), remote('r2', 'foreign-event')],
		notes: [remote('r3', 'toomanywatts:plan:p1:manifest')]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value).toMatchObject({ pushed: 0, deleted: 2 });
	expect(calls.upsert).toHaveLength(0);
	expect(calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1', 'r3'] }]);
	// Calendar clean: the marker is cleared, so the next run does nothing at all.
	expect(syncStore.read()).toEqual(ok(null));
	const again = await sync({ today });
	expect(again).toEqual(ok(null));
	expect(calls.remove).toHaveLength(1);
});

it('does nothing without a plan when this account never had a marker', async () => {
	const { sync, calls } = setup({ plan: null });
	expect(await sync({ today })).toEqual(ok(null));
	expect(calls.planned).toHaveLength(0);
	expect(calls.remove).toHaveLength(0);
});

it('keeps a marker of another athlete from triggering a cleanup', async () => {
	const state: PlanSyncState = { athleteId: 'i-other', planId: 'p1', revision: 2, syncedAt: 1 };
	const { sync, calls } = setup({ plan: null, state });
	expect(await sync({ today })).toEqual(ok(null));
	expect(calls.planned).toHaveLength(0);
});

it('clears stale events and the manifest when no session is pushable anymore', async () => {
	const done: PlanSyncDto = {
		...plan,
		revision: 3,
		sessions: plan.sessions.map((session) => ({ ...session, status: 'completed' as const }))
	};
	const { sync, calls } = setup({
		plan: done,
		remote: [remote('r1', 'toomanywatts:plan:p1:session:s-today')],
		notes: [remote('r2', 'toomanywatts:plan:p1:manifest')]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value).toMatchObject({ pushed: 0, deleted: 2 });
	expect(calls.upsert).toHaveLength(0);
	expect(calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1', 'r2'] }]);
});

it('shares one run between concurrent calls', async () => {
	const { sync, calls } = setup();
	const [first, second] = await Promise.all([sync({ today }), sync({ today, force: true })]);
	expect(second).toBe(first);
	expect(calls.upsert).toHaveLength(1);
});

it('reports a connection store read failure', async () => {
	const { sync } = setup({
		store: { read: () => err('disk'), write: () => ok(undefined), clear: () => ok(undefined) }
	});
	expect(await sync({ today })).toEqual(err('disk'));
});

it('reports a sync marker read failure', async () => {
	const { sync } = setup({
		planSyncStore: { read: () => err('disk'), write: () => ok(undefined) }
	});
	expect(await sync({ today })).toEqual(err('disk'));
});

it('reports a plan source failure', async () => {
	const { sync } = setup({ planSource: { latest: async () => err('coach broke') } });
	expect(await sync({ today })).toEqual(err('coach broke'));
});

it('reports a workout export failure', async () => {
	const { sync } = setup({ workoutExport: { get: async () => err('workouts broke') } });
	expect(await sync({ today })).toEqual(err('workouts broke'));
});

it('reports a workout listing failure', async () => {
	const { sync } = setup({ plannedError: 'offline' });
	expect(await sync({ today })).toEqual(err('offline'));
});

it('reports a note listing failure', async () => {
	const { sync } = setup({ notesError: 'offline' });
	expect(await sync({ today })).toEqual(err('offline'));
});

it('stops before the bulk delete when a ride starts mid-run and retries next time', async () => {
	let checks = 0;
	const { sync, calls, syncStore } = setup({
		remote: [
			remote('r1', 'toomanywatts:plan:p1:session:old-1'),
			remote('r2', 'toomanywatts:plan:p1:session:old-2'),
			remote('r3', 'toomanywatts:plan:p1:session:old-3')
		],
		// The first checks open the run; the third, just before the bulk delete, stops it.
		riding: () => ++checks >= 3
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(0);
	expect(calls.remove).toHaveLength(0);
	expect(result.value?.skipped.join(' ')).toContain('remain');
	// The marker says the push did not finish, so the next run retries.
	expect(syncStore.read()).toMatchObject({ value: { unfinished: ['p1'] } });
});

it('reports a marker write failure after a clean push', async () => {
	const { sync, calls } = setup({
		planSyncStore: { read: () => ok(null), write: () => err('disk') }
	});
	expect(await sync({ today })).toEqual(err('disk'));
	expect(calls.upsert).toHaveLength(1);
});

it('reports a listing failure during a reset cleanup', async () => {
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 };
	const { sync } = setup({ plan: null, state, plannedError: 'offline' });
	expect(await sync({ today })).toEqual(err('offline'));
});

it('reports a marker clear failure after a reset cleanup', async () => {
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 };
	const { sync } = setup({
		plan: null,
		planSyncStore: { read: () => ok(state), write: () => err('disk') }
	});
	expect(await sync({ today })).toEqual(err('disk'));
});

it('keeps the marker when a reset cleanup cannot finish within the delete cap', async () => {
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 };
	const stale = Array.from({ length: 25 }, (_, index) =>
		remote(`r${index}`, `toomanywatts:plan:p1:session:old-${index}`)
	);
	const { sync, calls, syncStore } = setup({ plan: null, state, remote: stale });
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(20);
	expect(calls.remove).toHaveLength(1);
	expect(calls.remove[0].eventIds).toHaveLength(20);
	expect(result.value?.skipped.join(' ')).toContain('remain');
	// The marker stays while events remain, so the next run retries the other five.
	expect(syncStore.read()).toEqual(ok(state));
});

it('turns an unexpected throw into a reported failure', async () => {
	const { sync } = setup({
		planSource: {
			latest: async () => {
				throw new Error('boom');
			}
		}
	});
	const result = await sync({ today });
	expect(result.ok).toBe(false);
	if (result.ok) return;
	expect(result.error).toContain('Intervals.icu plan sync failed');
});

it('deletes events older than the sliding window on a reset, anchored to the marker', async () => {
	// Pushed 60 days ago: the sliding 31-day back window would never list these events again.
	const oldDay = addDays(today, -60);
	const state: PlanSyncState = {
		athleteId: 'i1',
		planId: 'p1',
		revision: 2,
		syncedAt: now - 60 * 86_400_000,
		oldestDay: oldDay,
		newestDay: addDays(today, 30)
	};
	const { sync, calls, syncStore } = setup({
		plan: null,
		state,
		remote: [remote('r1', 'toomanywatts:plan:p1:session:s-old', oldDay)],
		notes: [remote('r2', 'toomanywatts:plan:p1:manifest', oldDay)]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(2);
	expect(calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1', 'r2'] }]);
	// The listing reached back to the marker's oldest day, not just 31 days.
	expect(calls.planned[0][0] <= oldDay).toBe(true);
	expect(syncStore.read()).toEqual(ok(null));
});

it('reaches back to the last push day for a marker saved without event days', async () => {
	const syncedAt = now - 60 * 86_400_000;
	const oldDay = localDay(syncedAt);
	const state: PlanSyncState = { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt };
	const { sync, calls } = setup({
		plan: null,
		state,
		notes: [remote('r2', 'toomanywatts:plan:p1:manifest', oldDay)]
	});
	const result = await sync({ today });
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value?.deleted).toBe(1);
	expect(calls.planned[0][0] <= oldDay).toBe(true);
});

it('records the furthest written day, so far-future sessions stay deletable', async () => {
	const far = addDays(today, 500);
	const farPlan: PlanSyncDto = {
		...plan,
		revision: 3,
		sessions: [{ ...plan.sessions[1], id: 's-far', date: far }]
	};
	const pushed = setup({ plan: farPlan });
	expect((await pushed.sync({ today })).ok).toBe(true);
	const marked = pushed.syncStore.read();
	expect(marked).toEqual(
		ok({
			athleteId: 'i1',
			planId: 'p1',
			revision: 3,
			syncedAt: now,
			oldestDay: today,
			newestDay: far
		})
	);
	if (!marked.ok || !marked.value) return;
	// A later reset lists far enough forward to find and delete that event.
	const reset = setup({
		plan: null,
		state: marked.value,
		remote: [remote('r9', 'toomanywatts:plan:p1:session:s-far', far)]
	});
	const cleaned = await reset.sync({ today });
	expect(cleaned.ok).toBe(true);
	if (!cleaned.ok) return;
	expect(cleaned.value?.deleted).toBe(1);
	expect(reset.calls.planned[0][1] >= far).toBe(true);
	expect(reset.calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r9'] }]);
});

const elsewhere = [
	remote('r1', 'toomanywatts:plan:p2:session:s1'),
	remote('r2', 'toomanywatts:plan:p2:session:s2', addDays(today, 3))
];

it('stops before writing when another device put its plan on the calendar', async () => {
	const { sync, calls, syncStore } = setup({ remote: elsewhere });
	expect(await sync({ today, force: true })).toEqual(err(PLAN_ELSEWHERE));
	expect(calls.upsert).toHaveLength(0);
	expect(calls.remove).toHaveLength(0);
	expect(syncStore.read()).toEqual(ok(null));
});

it('takes the place of the other plan when asked, and remembers it until all of it is gone', async () => {
	const many = Array.from({ length: 25 }, (_, index) =>
		remote(`r${index}`, `toomanywatts:plan:p2:session:s${index}`)
	);
	const { sync, calls, syncStore } = setup({ remote: many });
	expect((await sync({ today, replace: true })).ok).toBe(true);
	expect(syncStore.read()).toMatchObject({ value: { planId: 'p1', unfinished: ['p1', 'p2'] } });
	// The next background run goes on without asking again.
	expect((await sync({ today })).ok).toBe(true);
	expect(calls.remove).toHaveLength(2);
});

it('replaces the plan this device pushed before, and one that is over, without asking', async () => {
	const own = setup({
		remote: elsewhere,
		state: { athleteId: 'i1', planId: 'p2', revision: 4, syncedAt: 1 }
	});
	expect((await own.sync({ today })).ok).toBe(true);
	expect(own.calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1', 'r2'] }]);
	const over = setup({
		remote: [remote('r1', 'toomanywatts:plan:p2:session:s1', addDays(today, -1))]
	});
	expect((await over.sync({ today })).ok).toBe(true);
	expect(over.calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r1'] }]);
});

it('leaves the plan of another device on the calendar after a reset here', async () => {
	const { sync, calls, syncStore } = setup({
		plan: null,
		state: { athleteId: 'i1', planId: 'p1', revision: 2, syncedAt: 1 },
		remote: [...elsewhere, remote('r3', 'toomanywatts:plan:p1:session:s-today')],
		notes: [remote('r4', 'toomanywatts:plan:p2:manifest')]
	});
	expect((await sync({ today })).ok).toBe(true);
	expect(calls.remove).toEqual([{ athleteId: 'i1', eventIds: ['r3'] }]);
	expect(syncStore.read()).toEqual(ok(null));
});

it('sends how far a planned swim goes, and no distance for one in minutes', async () => {
	const swim = (id: string, steps: WorkoutExportDto['steps']): WorkoutExportDto => ({
		id,
		name: id,
		sport: 'swim',
		steps
	});
	const session = { ...plan.sessions[1], sport: 'swim' };
	const { sync, calls } = setup({
		plan: {
			...plan,
			sessions: [
				{ ...session, id: 's-metres', workoutId: 'metres' },
				{ ...session, id: 's-minutes', workoutId: 'minutes', date: '2026-12-18' }
			]
		},
		workouts: [
			swim('metres', [
				{ metres: 400, percent: 90, kind: 'percent', restSeconds: 45 },
				{ metres: 200, percent: 70, kind: 'percent' }
			]),
			swim('minutes', [{ minutes: 30, percent: 75, kind: 'percent' }])
		]
	});
	expect((await sync({ today })).ok).toBe(true);
	const manifest = calls.upsert[0].events.at(-1)!;
	const parsed = parseManifestPayload(manifest.description ?? null);
	if (!parsed.ok || !parsed.value) throw Error('no manifest');
	expect(parsed.value.sessions.map(({ id, distanceM }) => [id, distanceM ?? null])).toEqual([
		['s-metres', 600],
		['s-minutes', null]
	]);
});
