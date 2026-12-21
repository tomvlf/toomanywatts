// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryPlanRepository } from '../../domain/memory';
import type { Plan, PlanGeneratedAuditEntry } from '../../domain/model';
import type { PlanRepository } from '../../domain/ports';
import { ResetCoachingPlan } from './ResetCoachingPlan';

const plan: Plan = {
	id: 'first',
	goal: { id: 'goal', name: 'Event', date: '2027-03-01', priority: 'B' },
	startDate: '2026-01-01',
	generatedAt: 1,
	revision: 1,
	phase: 'base',
	periodization: 'linear',
	volumeTier: 'low',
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

function generatedAudit(value: Plan): PlanGeneratedAuditEntry {
	return {
		id: `${value.id}-generated`,
		planId: value.id,
		at: value.generatedAt,
		kind: 'plan-generated',
		confidence: 'low',
		explanation: 'Plan generated.',
		appliedRules: []
	};
}

it('requires exact confirmation and deletes every plan and audit before emitting', async () => {
	const repo = new MemoryPlanRepository();
	const second = { ...plan, id: 'second', generatedAt: 2 };
	await repo.saveGenerated(plan, generatedAudit(plan));
	await repo.saveGenerated(second, generatedAudit(second));
	const bus = new EventBus();
	const emitted: unknown[] = [];
	bus.on('PlanReset', (event) => emitted.push(event));
	const reset = ResetCoachingPlan(repo, bus);

	expect(await reset('reset')).toEqual(err('Type RESET to reset the coaching plan.'));
	expect(await repo.getLatest()).toEqual(ok(second));
	expect(emitted).toEqual([]);

	expect(await reset('RESET')).toEqual(ok(2));
	expect(await repo.getLatest()).toEqual(ok(null));
	expect(await repo.listAudit(plan.id)).toEqual(ok([]));
	expect(await repo.listAudit(second.id)).toEqual(ok([]));
	expect(emitted).toEqual([{ plans: 2 }]);
});

it('reports storage failure without emitting', async () => {
	const repo: Pick<PlanRepository, 'deleteAll'> = {
		deleteAll: vi.fn(async () => err('storage unavailable'))
	};
	const bus = new EventBus();
	const listener = vi.fn();
	bus.on('PlanReset', listener);

	expect(await ResetCoachingPlan(repo, bus)('RESET')).toEqual(
		err('Cannot reset coaching plans: storage unavailable')
	);
	expect(listener).not.toHaveBeenCalled();
});
