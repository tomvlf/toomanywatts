// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { addDays, localDay } from './history';
import {
	encodeManifestPayload,
	eventDayRange,
	isManifestExternalId,
	manifestToPlanDraft,
	newestManifest,
	planDeleteWindow,
	planExternalId,
	planManifestExternalId,
	planToEvents,
	parseManifestPayload,
	staleRemoteIds,
	type PlanManifestPayload,
	type PlanSyncDto,
	type PlanSyncSession,
	type PlanSyncSessionDraft
} from './plan-sync';

const plan = (sessions: readonly PlanSyncSessionDraft[] = [dtoSession()]): PlanSyncDto => ({
	id: 'p1',
	revision: 2,
	goal: { id: 'g1', name: 'Gran fondo', date: '2027-06-01', priority: 'A' },
	startDate: '2026-12-01',
	phase: 'base',
	periodization: 'linear',
	generatedAt: 1,
	sessions
});

const dtoSession = (over: Partial<PlanSyncSessionDraft> = {}): PlanSyncSessionDraft => ({
	id: 's1',
	date: '2026-12-20',
	workoutId: 'w1',
	sport: 'ride',
	minutes: 60,
	distanceM: null,
	intensity: 'hard',
	phase: 'base',
	estimatedTss: 75,
	status: 'planned',
	...over
});

const markedSession = (over: Partial<PlanSyncSession> = {}): PlanSyncSession => ({
	id: 's1',
	date: '2026-12-20',
	workoutId: 'w1',
	workoutName: 'Sweet spot',
	sport: 'ride',
	minutes: 60,
	distanceM: null,
	intensity: 'hard',
	phase: 'base',
	estimatedTss: 75,
	...over
});

const names = new Map([['w1', 'Sweet spot']]);

/** The manifest JSON of one plan with the given sessions. */
const encode = (p = plan(), sessions: readonly PlanSyncSession[] = [markedSession()]) =>
	encodeManifestPayload(p, sessions);

/** One valid parsed payload, as `parseManifestPayload` returns it. */
const payload = (p = plan()): PlanManifestPayload => ({
	v: 1,
	plan: {
		id: p.id,
		revision: p.revision,
		goal: p.goal,
		startDate: p.startDate,
		phase: p.phase,
		periodization: p.periodization,
		generatedAt: p.generatedAt
	},
	sessions: [markedSession()]
});

describe('external ids', () => {
	it('builds session and manifest ids under the plan prefix', () => {
		expect(planExternalId('p1', 's1')).toBe('toomanywatts:plan:p1:session:s1');
		expect(planManifestExternalId('p1')).toBe('toomanywatts:plan:p1:manifest');
	});

	it('recognizes only manifest ids', () => {
		expect(isManifestExternalId('toomanywatts:plan:p1:manifest')).toBe(true);
		expect(isManifestExternalId('toomanywatts:plan:p1:session:s1')).toBe(false);
		expect(isManifestExternalId('someone-elses-event')).toBe(false);
	});
});

describe('encodeManifestPayload and parseManifestPayload', () => {
	it('round-trips a plan with its sessions', () => {
		const result = parseManifestPayload(encode());
		expect(result).toEqual(okPayload(payload()));
	});

	it('writes a null load as null, never 0', () => {
		const encoded = encode(plan(), [markedSession({ estimatedTss: null })]);
		expect(encoded).toContain('"estimatedTss":null');
		const result = parseManifestPayload(encoded);
		expect(result.ok && result.value?.sessions[0].estimatedTss).toBe(null);
	});

	it('is byte-identical for the same input', () => {
		expect(encode()).toBe(encode());
	});

	it('accepts a null description as "no manifest"', () => {
		expect(parseManifestPayload(null)).toEqual({ ok: true, value: null });
	});

	it('rejects invalid JSON and non-objects', () => {
		expect(parseManifestPayload('{not json}').ok).toBe(false);
		expect(parseManifestPayload('[]').ok).toBe(false);
		expect(parseManifestPayload('"text"').ok).toBe(false);
	});

	it('rejects an unsupported version', () => {
		const result = parseManifestPayload(JSON.stringify({ ...payload(), v: 2 }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Unsupported plan manifest version');
	});

	it('rejects a missing plan or goal', () => {
		expect(parseManifestPayload(JSON.stringify({ v: 1, sessions: [] })).ok).toBe(false);
		const noGoal = payload() as unknown as Record<string, unknown>;
		(noGoal.plan as Record<string, unknown>).goal = null;
		expect(parseManifestPayload(JSON.stringify(noGoal)).ok).toBe(false);
	});

	it('rejects non-object plans, goals and sessions, and an empty plan id', () => {
		const broken = (mutate: (row: Record<string, unknown>) => void) => {
			const row = payload() as unknown as Record<string, unknown>;
			mutate(row);
			return parseManifestPayload(JSON.stringify(row)).ok;
		};
		expect(broken((row) => (row.plan = 'x'))).toBe(false);
		expect(broken((row) => ((row.plan as Record<string, unknown>).id = ''))).toBe(false);
		expect(broken((row) => ((row.plan as Record<string, unknown>).goal = 'x'))).toBe(false);
		expect(broken((row) => ((row.plan as Record<string, unknown>).goal = []))).toBe(false);
		expect(broken((row) => (row.sessions = [null]))).toBe(false);
		expect(broken((row) => (row.sessions = ['text']))).toBe(false);
	});

	it('rejects invalid plan fields', () => {
		const cases: [string, unknown][] = [
			['revision', 0],
			['startDate', '2026-02-30'],
			['phase', 'unknown'],
			['periodization', 'unknown'],
			['generatedAt', -1]
		];
		for (const [field, value] of cases) {
			const broken = payload() as unknown as Record<string, unknown>;
			(broken.plan as Record<string, unknown>)[field] = value;
			expect(parseManifestPayload(JSON.stringify(broken)).ok, field).toBe(false);
		}
		const badPriority = payload() as unknown as Record<string, unknown>;
		((badPriority.plan as Record<string, unknown>).goal as Record<string, unknown>).priority = 'D';
		expect(parseManifestPayload(JSON.stringify(badPriority)).ok).toBe(false);
	});

	it('rejects invalid sessions', () => {
		const cases: [string, unknown][] = [
			['id', ''],
			['date', 'not-a-day'],
			['workoutId', ''],
			['workoutName', ''],
			['sport', ''],
			['minutes', 0],
			['intensity', 'moderate'],
			['phase', 'unknown'],
			['estimatedTss', -5]
		];
		for (const [field, value] of cases) {
			const broken = payload();
			(broken.sessions[0] as unknown as Record<string, unknown>)[field] = value;
			expect(parseManifestPayload(JSON.stringify(broken)).ok, field).toBe(false);
		}
		expect(parseManifestPayload(JSON.stringify({ ...payload(), sessions: 'none' })).ok).toBe(false);
	});

	it('ignores unknown extra keys', () => {
		const extra = payload() as unknown as Record<string, unknown>;
		extra.future = true;
		expect(parseManifestPayload(JSON.stringify(extra)).ok).toBe(true);
	});
});

/** Wraps a payload in the ok result shape for comparisons. */
function okPayload(value: PlanManifestPayload) {
	return { ok: true as const, value };
}

describe('newestManifest', () => {
	it('returns null when there is none', () => {
		expect(newestManifest([])).toBe(null);
	});

	it('picks the latest generation time, even across plans with higher revisions', () => {
		// A superseded plan at revision 50 must not beat its replacement at revision 1:
		// revision counters are per-plan and never rank one plan against another.
		const superseded = payload({ ...plan(), id: 'p-old', revision: 50, generatedAt: 1 });
		const replacement = payload({ ...plan(), id: 'p-new', revision: 1, generatedAt: 2 });
		expect(newestManifest([superseded, replacement])).toEqual(replacement);
		expect(newestManifest([replacement, superseded])).toEqual(replacement);
	});

	it('breaks a generation-time tie by revision, then keeps the first', () => {
		const lower = payload({ ...plan(), revision: 2, generatedAt: 5 });
		const higher = payload({ ...plan(), revision: 3, generatedAt: 5 });
		expect(newestManifest([lower, higher])).toEqual(higher);
		const first = payload();
		expect(newestManifest([first, payload()])).toBe(first);
	});
});

describe('manifestToPlanDraft', () => {
	it('carries the plan fields and marks every session planned', () => {
		const draft = manifestToPlanDraft(payload(), 123);
		expect(draft.planId).toBe('p1');
		expect(draft.remoteRevision).toBe(2);
		expect(draft.importedAt).toBe(123);
		expect(draft.goal.name).toBe('Gran fondo');
		expect(draft.sessions).toHaveLength(1);
		expect(draft.sessions[0]).toMatchObject({
			id: 's1',
			workoutName: 'Sweet spot',
			status: 'planned'
		});
	});

	it('dedupes sessions by id, first keeps, and sorts by day then id', () => {
		const duplicated: PlanManifestPayload = {
			...payload(),
			sessions: [
				markedSession({ id: 'b', date: '2026-12-21', minutes: 30 }),
				markedSession({ id: 'a', date: '2026-12-21' }),
				markedSession({ id: 'b', date: '2026-12-21', minutes: 99 })
			]
		};
		const draft = manifestToPlanDraft(duplicated, 0);
		expect(draft.sessions.map((session) => session.id)).toEqual(['a', 'b']);
		expect(draft.sessions[1].minutes).toBe(30);
	});
});

describe('planToEvents', () => {
	it('maps a planned session to one event and one manifest session', () => {
		const result = planToEvents(plan(), names, '2026-12-17');
		expect(result.skipped).toHaveLength(0);
		expect(result.events).toHaveLength(1);
		expect(result.events[0]).toMatchObject({
			externalId: 'toomanywatts:plan:p1:session:s1',
			day: '2026-12-20',
			name: 'Sweet spot',
			type: 'Ride',
			movingSeconds: 3600,
			load: 75
		});
		expect(result.events[0].description).toContain('Too Many Watts coach plan');
		expect(result.events[0].description).not.toContain('---tmw-plan---');
		expect(result.sessions).toEqual([markedSession()]);
		expect(result.deferred).toEqual([]);
	});

	it('maps a run to a Run event and keeps a null load null', () => {
		const result = planToEvents(
			plan([dtoSession({ sport: 'run', estimatedTss: null })]),
			names,
			'2026-12-17'
		);
		expect(result.events[0].type).toBe('Run');
		expect(result.events[0].load).toBe(null);
	});

	it('maps a swim with its prescribed metres', () => {
		const result = planToEvents(
			plan([dtoSession({ sport: 'swim', estimatedTss: null })]),
			names,
			'2026-12-17',
			new Map([['w1', 1000]])
		);
		expect(result.events[0]).toMatchObject({ type: 'Swim', distanceM: 1000, load: null });
		expect(result.sessions[0].distanceM).toBe(1000);
	});

	it('skips every session that must not be synced, with a reason', () => {
		const result = planToEvents(
			plan([
				dtoSession({ id: 'done', status: 'completed' }),
				dtoSession({ id: 'past', date: '2026-12-01' }),
				dtoSession({ id: 'other', sport: 'weight' }),
				dtoSession({ id: 'unknown', workoutId: 'w9' }),
				dtoSession({ id: 'kept' })
			]),
			names,
			'2026-12-17'
		);
		expect(result.events.map((event) => event.externalId)).toEqual([
			'toomanywatts:plan:p1:session:kept'
		]);
		expect(result.sessions.map((session) => session.id)).toEqual(['kept']);
		expect(result.skipped).toHaveLength(4);
		expect(result.skipped.join(' ')).toContain('status is "completed"');
		expect(result.skipped.join(' ')).toContain('before today');
		expect(result.skipped.join(' ')).toContain('sport "weight" is not synced');
		expect(result.skipped.join(' ')).toContain('has no known title');
		// The unknown-title session is deferred, not dropped: its external ID is returned so the
		// use case can protect any existing remote event from stale deletion.
		expect(result.deferred).toEqual(['toomanywatts:plan:p1:session:unknown']);
	});

	it('defers only sessions that passed every other filter', () => {
		const result = planToEvents(
			plan([
				dtoSession({ id: 'done', status: 'completed', workoutId: 'w9' }),
				dtoSession({ id: 'past', date: '2026-12-01', workoutId: 'w9' }),
				dtoSession({ id: 'other', sport: 'weight', workoutId: 'w9' }),
				dtoSession({ id: 'unknown', workoutId: 'w9' })
			]),
			names,
			'2026-12-17'
		);
		expect(result.deferred).toEqual(['toomanywatts:plan:p1:session:unknown']);
	});
});

describe('staleRemoteIds', () => {
	it('returns only prefixed events missing from the desired set', () => {
		const remote = [
			{ id: 'r1', externalId: 'toomanywatts:plan:p1:session:gone' },
			{ id: 'r2', externalId: 'toomanywatts:plan:p2:manifest' },
			{ id: 'r3', externalId: 'toomanywatts:plan:p1:session:kept' },
			{ id: 'r4', externalId: 'someone-elses-event' },
			{ id: 'r5', externalId: null }
		];
		const desired = new Set(['toomanywatts:plan:p1:session:kept']);
		expect(staleRemoteIds(remote, desired)).toEqual(['r1', 'r2']);
	});
});

describe('planDeleteWindow', () => {
	const today = '2026-12-17';

	it('answers the standard sliding window without a marker', () => {
		expect(planDeleteWindow(today, null)).toEqual({
			oldest: addDays(today, -31),
			newest: addDays(today, 370)
		});
	});

	it('reaches the marker event days beyond the standard window', () => {
		expect(
			planDeleteWindow(today, {
				syncedAt: 1,
				oldestDay: addDays(today, -60),
				newestDay: addDays(today, 500)
			})
		).toEqual({ oldest: addDays(today, -60), newest: addDays(today, 500) });
	});

	it('never narrows the standard window when the marker range sits inside it', () => {
		expect(
			planDeleteWindow(today, {
				syncedAt: 1,
				oldestDay: addDays(today, -5),
				newestDay: addDays(today, 5)
			})
		).toEqual({ oldest: addDays(today, -31), newest: addDays(today, 370) });
	});

	it('falls back to the last push day for an old marker without event days', () => {
		const syncedAt = Date.UTC(2020, 0, 15, 12);
		expect(planDeleteWindow(today, { syncedAt })).toEqual({
			oldest: localDay(syncedAt),
			newest: addDays(today, 370)
		});
	});

	it('falls back to the manifest search window for a recent push without event days', () => {
		const syncedAt = Date.UTC(2026, 11, 1, 12);
		expect(planDeleteWindow(today, { syncedAt }).oldest).toBe(addDays(today, -370));
	});
});

describe('eventDayRange', () => {
	it('spans the written days, including today', () => {
		expect(eventDayRange('2026-12-17', ['2026-12-20', '2026-12-18'])).toEqual({
			oldestDay: '2026-12-17',
			newestDay: '2026-12-20'
		});
	});

	it('answers today for a push without events', () => {
		expect(eventDayRange('2026-12-17', [])).toEqual({
			oldestDay: '2026-12-17',
			newestDay: '2026-12-17'
		});
	});
});
