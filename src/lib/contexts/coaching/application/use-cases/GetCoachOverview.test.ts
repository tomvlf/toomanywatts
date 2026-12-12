// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryPlanRepository } from '../../domain/memory';
import type { Plan, PlanGeneratedAuditEntry } from '../../domain/model';
import { GetCoachOverview } from './GetCoachOverview';

const today = '2026-12-12';
const at = Date.parse(`${today}T12:00:00Z`);

function makePlan(id: string, generatedAt: number, withSession = false): Plan {
	const session = {
		id: `${id}-session`,
		date: today,
		status: 'planned' as const,
		phase: 'base' as const,
		workoutId: 'easy-30',
		minutes: 30,
		intensity: 'easy' as const,
		estimatedTss: null,
		appliedRules: []
	};
	return {
		id,
		goal: { id: `${id}-goal`, name: `${id} event`, date: '2027-03-01', priority: 'B' },
		startDate: today,
		generatedAt,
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
		weeks: withSession
			? [
					{
						id: `${id}-week`,
						startDate: today,
						endDate: today,
						phase: 'base',
						targetMinutes: 30,
						scheduledMinutes: 30,
						targetTss: null,
						scheduledTss: null,
						rampRate: 0,
						sessions: [session],
						appliedRules: []
					}
				]
			: [],
		workoutIds: withSession ? ['easy-30'] : [],
		appliedRules: []
	};
}

function generatedAudit(plan: Plan): PlanGeneratedAuditEntry {
	return {
		id: `${plan.id}-generated`,
		planId: plan.id,
		at: plan.generatedAt,
		kind: 'plan-generated',
		explanation: 'Plan generated.',
		confidence: plan.confidence,
		appliedRules: []
	};
}

it('returns no overview when there is no saved plan', async () => {
	const bus = new EventBus();
	const emitted: unknown[] = [];
	bus.on('CoachDecisionMade', (event) => emitted.push(event));
	const getOverview = GetCoachOverview(new MemoryPlanRepository(), fixedClock(at), bus);

	expect(await getOverview()).toEqual(ok(null));
	expect(emitted).toEqual([]);
});

it('shows the newest plan, explains today, and includes its persisted decision audit', async () => {
	const repo = new MemoryPlanRepository();
	const oldPlan = makePlan('old', at - 1000);
	const latestPlan = makePlan('latest', at, true);
	expect(await repo.saveGenerated(oldPlan, generatedAudit(oldPlan))).toEqual(ok(undefined));
	expect(await repo.saveGenerated(latestPlan, generatedAudit(latestPlan))).toEqual(ok(undefined));
	const bus = new EventBus();
	const emitted: unknown[] = [];
	bus.on('CoachDecisionMade', (event) => emitted.push(event));
	const getOverview = GetCoachOverview(repo, fixedClock(at), bus);

	const result = await getOverview();
	expect(result.ok).toBe(true);
	if (!result.ok || !result.value) return;
	expect(result.value.plan.id).toBe('latest');
	expect(result.value.decision.session).toMatchObject({
		workoutId: 'easy-30',
		intensity: 'easy',
		estimatedTss: null
	});
	expect(result.value.decision.explanation).toContain('missing-or-limited-evidence');
	expect(result.value.audit.map((entry) => entry.kind)).toEqual([
		'plan-generated',
		'coach-decision-made'
	]);
	expect(emitted).toHaveLength(1);

	expect(await getOverview()).toEqual(result);
	expect(emitted).toHaveLength(1);
});
