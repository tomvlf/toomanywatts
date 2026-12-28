// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok, type Result } from '$lib/shared-kernel/types';
import { MemoryPlanRepository } from '../../domain/memory';
import type { Plan, PlanGeneratedAuditEntry, PlanImportedAuditEntry } from '../../domain/model';
import { ImportPlan, type ImportPlanInput } from './ImportPlan';

const importedAt = Date.parse('2026-12-28T10:00:00Z');
const clock = fixedClock(importedAt);

const input: ImportPlanInput = {
	planId: 'plan-1',
	remoteRevision: 3,
	importedAt,
	goal: { id: 'goal-1', name: 'Gran Fondo', date: '2027-06-01', priority: 'A' },
	startDate: '2026-01-28',
	phase: 'base',
	periodization: 'linear',
	generatedAt: Date.parse('2026-01-20T09:00:00Z'),
	// Deliberately out of order: the reconstruction sorts by date, then id.
	sessions: [
		{
			id: 's5',
			date: '2026-02-08',
			workoutId: 'w-endurance',
			sport: 'ride',
			minutes: 90,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 80
		},
		{
			id: 's3',
			date: '2026-02-02',
			workoutId: 'w-intervals',
			sport: 'ride',
			minutes: 30,
			intensity: 'hard',
			phase: 'build',
			estimatedTss: 35
		},
		{
			id: 's1',
			date: '2026-01-28',
			workoutId: 'w-endurance',
			sport: 'ride',
			minutes: 60,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 55
		},
		{
			id: 's4',
			date: '2026-02-04',
			workoutId: 'w-intervals',
			sport: 'run',
			minutes: 20,
			intensity: 'hard',
			phase: 'build',
			estimatedTss: null
		},
		{
			id: 's2b',
			date: '2026-01-30',
			workoutId: 'w-mobility',
			sport: 'ride',
			minutes: 15,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 10
		},
		{
			id: 's2',
			date: '2026-01-30',
			workoutId: 'w-endurance',
			sport: 'ride',
			minutes: 45,
			intensity: 'easy',
			phase: 'base',
			estimatedTss: 40
		}
	]
};

const rule = {
	id: 'imported-from-intervals',
	explanation:
		'Imported from Intervals.icu on 2026-12-28; weekly targets, evidence and availability were not carried over.'
};

const existingPlan: Plan = {
	id: 'existing',
	goal: { id: 'goal', name: 'Club ride', date: '2026-03-01', priority: 'B' },
	startDate: '2026-01-01',
	generatedAt: 0,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	availability: [],
	polarizationTargets: null,
	evidence: {
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	},
	confidence: 'low',
	weeks: [],
	workoutIds: [],
	appliedRules: []
};

const generatedAudit: PlanGeneratedAuditEntry = {
	id: 'existing:generated:1',
	planId: 'existing',
	at: 1,
	kind: 'plan-generated',
	confidence: 'low',
	explanation: 'Initial plan.',
	appliedRules: []
};

it('reconstructs the imported plan: sorted sessions, 7-day weeks, scheduled sums, missing evidence', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	let persistedAtEvent: Promise<Result<Plan | null>> | undefined;
	bus.on('PlanImported', (event) => {
		emitted(event);
		// The plan is already saved when the event fires.
		persistedAtEvent = repo.get(event.planId);
	});
	const result = await ImportPlan({ plans: repo, clock, bus })(input);
	expect(result).toEqual(ok({ planId: 'plan-1', revision: 1 }));
	const saved = await repo.get('plan-1');
	if (!saved.ok || !saved.value) throw Error('expected the imported plan');
	const plan = saved.value;
	expect(plan.id).toBe('plan-1');
	expect(plan.revision).toBe(1);
	expect(plan.generatedAt).toBe(importedAt);
	expect(plan.goal).toEqual(input.goal);
	expect(plan.startDate).toBe('2026-01-28');
	expect(plan.phase).toBe('base');
	expect(plan.periodization).toBe('linear');
	expect(plan.confidence).toBe('low');
	expect(plan.evidence).toEqual({
		asOf: null,
		sufficiency: 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	});
	expect(plan.availability).toEqual([]);
	expect(plan.polarizationTargets).toBeNull();
	expect(plan.appliedRules).toEqual([rule]);
	expect(plan.workoutIds).toEqual(['w-endurance', 'w-mobility', 'w-intervals']);
	expect(plan.weeks).toHaveLength(2);
	const [first, second] = plan.weeks;
	// The first microcycle spans 2026-01-28..2026-02-03 across the month boundary.
	expect(first.id).toBe('imported-week-2026-01-28');
	expect(first.startDate).toBe('2026-01-28');
	expect(first.endDate).toBe('2026-02-03');
	expect(first.phase).toBe('base');
	expect(first.targetMinutes).toBe(150);
	expect(first.scheduledMinutes).toBe(150);
	expect(first.targetTss).toBe(140);
	expect(first.scheduledTss).toBe(140);
	expect(first.rampRate).toBe(0);
	expect(first.sportLoads).toBeUndefined();
	expect(first.appliedRules).toEqual([rule]);
	expect(first.sessions.map((session) => session.id)).toEqual(['s1', 's2', 's2b', 's3']);
	for (const session of first.sessions) {
		expect(session.status).toBe('planned');
		expect(session.appliedRules).toEqual([rule]);
	}
	// The last microcycle ends at the last session; one null load nulls both targets.
	expect(second.id).toBe('imported-week-2026-02-04');
	expect(second.startDate).toBe('2026-02-04');
	expect(second.endDate).toBe('2026-02-08');
	expect(second.phase).toBe('build');
	expect(second.targetMinutes).toBe(110);
	expect(second.scheduledMinutes).toBe(110);
	expect(second.targetTss).toBeNull();
	expect(second.scheduledTss).toBeNull();
	expect(second.sessions.map((session) => session.id)).toEqual(['s4', 's5']);
	expect(second.sessions[0].estimatedTss).toBeNull();
	expect(second.sessions[0].sport).toBe('run');
	expect(emitted).toHaveBeenCalledExactlyOnceWith({ planId: 'plan-1' });
	const atEvent = await persistedAtEvent;
	expect(atEvent?.ok && atEvent.value?.id).toBe('plan-1');
});

it('saves the plan-imported audit entry naming the import and the remote revision', async () => {
	const repo = new MemoryPlanRepository();
	const result = await ImportPlan({ plans: repo, clock, bus: new EventBus() })(input);
	expect(result.ok).toBe(true);
	const entries = await repo.listAudit('plan-1');
	if (!entries.ok) throw Error(entries.error);
	expect(entries.value).toHaveLength(1);
	expect(entries.value[0]).toEqual({
		id: 'plan-1:imported:1',
		planId: 'plan-1',
		at: importedAt,
		kind: 'plan-imported',
		source: 'intervals.icu',
		remoteRevision: 3,
		confidence: 'low',
		explanation:
			'Plan imported from Intervals.icu (remote revision 3); weekly targets, evidence and availability were not carried over.',
		appliedRules: [rule]
	});
});

it('same inputs produce the same saved plan and audit', async () => {
	const first = new MemoryPlanRepository();
	const second = new MemoryPlanRepository();
	expect(await ImportPlan({ plans: first, clock, bus: new EventBus() })(input)).toEqual(
		await ImportPlan({ plans: second, clock, bus: new EventBus() })(input)
	);
	expect(await first.listAudit('plan-1')).toEqual(await second.listAudit('plan-1'));
});

it('refuses to import while a local plan exists, without saving or emitting', async () => {
	const repo = new MemoryPlanRepository();
	await repo.saveGenerated(existingPlan, generatedAudit);
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanImported', emitted);
	const result = await ImportPlan({ plans: repo, clock, bus })(input);
	expect(result).toEqual(
		err('A coaching plan already exists on this device. Reset it before importing.')
	);
	expect(emitted).not.toHaveBeenCalled();
	expect(await repo.get('plan-1')).toEqual(ok(null));
	expect(await repo.listAudit('plan-1')).toEqual(ok([]));
});

it('surfaces a getLatest failure and emits nothing', async () => {
	const repo = new MemoryPlanRepository();
	vi.spyOn(repo, 'getLatest').mockResolvedValue(err('blocked'));
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanImported', emitted);
	const result = await ImportPlan({ plans: repo, clock, bus })(input);
	expect(result).toEqual({ ok: false, error: 'Cannot load plans: blocked' });
	expect(emitted).not.toHaveBeenCalled();
});

it('surfaces a save failure and emits nothing', async () => {
	const repo = new MemoryPlanRepository();
	vi.spyOn(repo, 'saveImported').mockResolvedValue(err('quota'));
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanImported', emitted);
	const result = await ImportPlan({ plans: repo, clock, bus })(input);
	expect(result).toEqual({ ok: false, error: 'Cannot save imported plan and audit: quota' });
	expect(emitted).not.toHaveBeenCalled();
	expect(await repo.get('plan-1')).toEqual(ok(null));
});

it('refuses inputs that would corrupt the saved aggregate', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanImported', emitted);
	const session = {
		workoutId: 'w',
		sport: 'ride',
		minutes: 30,
		intensity: 'easy' as const,
		phase: 'base' as const,
		estimatedTss: 20
	};
	expect(
		await ImportPlan({ plans: repo, clock, bus })({
			...input,
			sessions: [{ ...session, id: 'early', date: '2026-01-27' }]
		})
	).toEqual(err('Imported session early is dated before the plan start 2026-01-28.'));
	expect(
		await ImportPlan({ plans: repo, clock, bus })({
			...input,
			sessions: [{ ...session, id: 'bad', date: '2026-02-30' }]
		})
	).toEqual(err('Imported session bad has the invalid date 2026-02-30.'));
	expect(
		await ImportPlan({ plans: repo, clock, bus })({ ...input, startDate: '2026-13-01' })
	).toEqual(err('Imported plan start date 2026-13-01 is not a calendar day.'));
	expect(
		(await ImportPlan({ plans: repo, clock, bus })({ ...input, importedAt: Number.NaN })).ok
	).toBe(false);
	expect(emitted).not.toHaveBeenCalled();
	expect(await repo.getLatest()).toEqual(ok(null));
});

it('memory fake rejects a duplicate plan ID and a foreign audit on saveImported', async () => {
	const repo = new MemoryPlanRepository();
	await ImportPlan({ plans: repo, clock, bus: new EventBus() })(input);
	const saved = await repo.get('plan-1');
	if (!saved.ok || !saved.value) throw Error('expected the imported plan');
	const audit: PlanImportedAuditEntry = {
		id: 'plan-1:imported:1',
		planId: 'plan-1',
		at: importedAt,
		kind: 'plan-imported',
		source: 'intervals.icu',
		remoteRevision: 3,
		confidence: 'low',
		explanation: 'Imported.',
		appliedRules: []
	};
	expect(await repo.saveImported(saved.value, audit)).toEqual(err('Plan plan-1 already exists.'));
	expect(
		await repo.saveImported({ ...saved.value, id: 'plan-2' }, { ...audit, planId: 'elsewhere' })
	).toEqual(err('Audit entry does not belong to the plan.'));
	expect(await repo.get('plan-2')).toEqual(ok(null));
});
