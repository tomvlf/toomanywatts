// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { AuditEntry, PlanDto } from '../../../coaching/application/dto';
import type { PlanRepository } from '../../../coaching/domain/ports';
import { planRepository } from './plan.idb';

afterEach(async () => deleteDB('tmw'));

const plan: PlanDto = {
	id: 'plan',
	goal: { id: 'goal', name: 'Club ride', date: '2026-03-01', priority: 'B' },
	startDate: '2026-01-01',
	generatedAt: 0,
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

function generatedAudit(
	id: string,
	planId: string
): Parameters<PlanRepository['saveGenerated']>[1] {
	return {
		id,
		planId,
		at: 1,
		kind: 'plan-generated',
		confidence: 'low',
		explanation: 'Initial plan.',
		appliedRules: []
	};
}

it('atomically creates a plan and audit, and makes audit writes idempotent and plan-scoped', async () => {
	const repo = planRepository();
	expect(await repo.saveGenerated(plan, generatedAudit('generated', plan.id))).toEqual(
		ok(undefined)
	);
	expect(
		await repo.recordDecision({
			id: 'decision',
			planId: plan.id,
			at: 3,
			kind: 'coach-decision-made',
			confidence: 'low',
			explanation: 'Rest day.',
			appliedRules: []
		})
	).toEqual(ok(true));
	expect(
		await repo.recordDecision({
			id: 'decision',
			planId: plan.id,
			at: 3,
			kind: 'coach-decision-made',
			confidence: 'low',
			explanation: 'Rest day.',
			appliedRules: []
		})
	).toEqual(ok(false));
	expect(
		await repo.recordDecision({
			id: 'missing-plan-decision',
			planId: 'missing',
			at: 4,
			kind: 'coach-decision-made',
			confidence: 'low',
			explanation: 'Not written.',
			appliedRules: []
		})
	).toEqual(err('Plan missing does not exist.'));

	const otherPlan = { ...plan, id: 'other' };
	expect(
		await repo.saveGenerated(otherPlan, generatedAudit('other-generated', otherPlan.id))
	).toEqual(ok(undefined));
	expect(await repo.listAudit(plan.id)).toEqual(
		ok([
			generatedAudit('generated', plan.id),
			{
				id: 'decision',
				planId: plan.id,
				at: 3,
				kind: 'coach-decision-made',
				confidence: 'low',
				explanation: 'Rest day.',
				appliedRules: []
			}
		])
	);
	expect(await repo.listAudit('other')).toEqual(ok([generatedAudit('other-generated', 'other')]));
});

it('commits the reviewed revision once and rejects stale writes without appending an audit', async () => {
	const repo = planRepository();
	await repo.saveGenerated(plan, generatedAudit('generated', plan.id));
	const review = {
		id: 'review',
		planId: plan.id,
		plannedSessionId: 'session',
		recordingId: 'recording',
		at: 2,
		kind: 'session-reviewed' as const,
		plannedMinutes: 30,
		actualMinutes: null,
		minutesDelta: null,
		plannedTss: null,
		actualTss: null,
		tssDelta: null,
		explanation: 'Duration is unavailable.',
		confidence: 'low' as const,
		appliedRules: []
	};
	const reviewed = { ...plan, revision: 2 };
	expect(await repo.recordSessionReview(review, reviewed, 1)).toEqual(ok(true));
	expect(await repo.recordSessionReview(review, reviewed, 1)).toEqual(ok(false));
	expect(await repo.recordSessionReview({ ...review, id: 'stale' }, reviewed, 1)).toEqual(
		err('Plan plan changed before the session review could be saved.')
	);
	expect(await repo.get(plan.id)).toEqual(ok(reviewed));
	expect(await repo.listAudit(plan.id)).toEqual(ok([generatedAudit('generated', plan.id), review]));
});

it('updates the plan and audit atomically only at the expected revision', async () => {
	const repo = planRepository();
	await repo.saveGenerated(plan, generatedAudit('generated', plan.id));
	const adapted = { ...plan, revision: 2 };
	const audit: AuditEntry = {
		id: 'adapted',
		planId: plan.id,
		at: 2,
		kind: 'plan-adapted',
		fromRevision: 1,
		toRevision: 2,
		missedSessionIds: [],
		changedSessionIds: [],
		unavailableRules: [],
		confidence: 'low',
		explanation: 'No additional work added.',
		appliedRules: []
	};
	expect(await repo.saveAdapted(adapted, audit, 1)).toEqual(ok(true));
	expect(await repo.get(plan.id)).toEqual(ok(adapted));
	expect(await repo.saveAdapted(adapted, audit, 1)).toEqual(ok(false));
	expect(await repo.saveAdapted(adapted, { ...audit, id: 'stale' }, 1)).toEqual(
		err('Plan plan changed before adaptation could be saved.')
	);
	expect(await repo.get(plan.id)).toEqual(ok(adapted));
	expect(await repo.listAudit(plan.id)).toEqual(ok([generatedAudit('generated', plan.id), audit]));
});

it('does not create a plan when its generated audit ID is already in use', async () => {
	const repo = planRepository();
	await repo.saveGenerated(plan, generatedAudit('generated', plan.id));
	expect(
		await repo.saveGenerated({ ...plan, id: 'other' }, generatedAudit('generated', 'other'))
	).toEqual(err('Audit entry generated already exists.'));
	expect(await repo.get('other')).toEqual(ok(null));
});

it('atomically imports a plan and its audit, and rejects duplicate IDs', async () => {
	const repo = planRepository();
	const imported: Parameters<PlanRepository['saveImported']>[1] = {
		id: 'plan:imported:1',
		planId: plan.id,
		at: 1,
		kind: 'plan-imported',
		source: 'intervals.icu',
		remoteRevision: 4,
		confidence: 'low',
		explanation: 'Imported from Intervals.icu (remote revision 4).',
		appliedRules: []
	};
	expect(await repo.saveImported(plan, imported)).toEqual(ok(undefined));
	expect(await repo.get(plan.id)).toEqual(ok(plan));
	expect(await repo.listAudit(plan.id)).toEqual(ok([imported]));
	// A second import of the same plan ID is refused, and so is a reused audit ID.
	expect(await repo.saveImported(plan, { ...imported, id: 'other-audit' })).toEqual(
		err('Plan plan already exists.')
	);
	const other = { ...plan, id: 'other' };
	expect(await repo.saveImported(other, { ...imported, planId: 'other' })).toEqual(
		err('Audit entry plan:imported:1 already exists.')
	);
	expect(await repo.get('other')).toEqual(ok(null));
	// An audit belonging to a different plan is refused before anything is written.
	expect(
		await repo.saveImported(
			{ ...plan, id: 'third' },
			{ ...imported, id: 'third-audit', planId: 'elsewhere' }
		)
	).toEqual(err('Audit entry does not belong to the plan.'));
	expect(await repo.get('third')).toEqual(ok(null));
});

it('returns the newest plan and resolves generation-time ties by descending ID', async () => {
	const repo = planRepository();
	const older = { ...plan, id: 'older', generatedAt: 1 };
	const firstTie = { ...plan, id: 'tie-a', generatedAt: 2 };
	const secondTie = { ...plan, id: 'tie-b', generatedAt: 2 };
	await repo.saveGenerated(older, generatedAudit('older-generated', older.id));
	await repo.saveGenerated(firstTie, generatedAudit('tie-a-generated', firstTie.id));
	await repo.saveGenerated(secondTie, generatedAudit('tie-b-generated', secondTie.id));

	expect(await repo.getLatest()).toEqual(ok(secondTie));
});

it('deletes every plan and audit and reports the number of plans removed', async () => {
	const repo = planRepository();
	const other = { ...plan, id: 'other', generatedAt: 2 };
	await repo.saveGenerated(plan, generatedAudit('generated', plan.id));
	await repo.saveGenerated(other, generatedAudit('other-generated', other.id));
	await repo.recordDecision({
		id: 'decision',
		planId: plan.id,
		at: 3,
		kind: 'coach-decision-made',
		confidence: 'low',
		explanation: 'Rest day.',
		appliedRules: []
	});

	expect(await repo.deleteAll()).toEqual(ok(2));
	expect(await repo.getLatest()).toEqual(ok(null));
	expect(await repo.get(plan.id)).toEqual(ok(null));
	expect(await repo.get(other.id)).toEqual(ok(null));
	expect(await repo.listAudit(plan.id)).toEqual(ok([]));
	expect(await repo.listAudit(other.id)).toEqual(ok([]));
	expect(await repo.deleteAll()).toEqual(ok(0));
});

it('accepts session reviews and plan-adapted revisions on goal-directed plans', async () => {
	const repo = planRepository();
	const goal = { ...plan, planningMode: 'goal-directed' as const };
	await repo.saveGenerated(goal, generatedAudit('generated', goal.id));
	const review = {
		id: 'review',
		planId: goal.id,
		plannedSessionId: 'session',
		recordingId: 'recording',
		at: 2,
		kind: 'session-reviewed' as const,
		plannedMinutes: 30,
		actualMinutes: null,
		minutesDelta: null,
		plannedTss: null,
		actualTss: null,
		tssDelta: null,
		explanation: 'Duration is unavailable.',
		confidence: 'low' as const,
		appliedRules: []
	};
	const reviewed = { ...goal, revision: 2 };
	expect(await repo.recordSessionReview(review, reviewed, 1)).toEqual(ok(true));
	expect(await repo.get(goal.id)).toEqual(ok(reviewed));
	const adaptation: Parameters<PlanRepository['saveAdapted']>[1] = {
		id: 'adapted-write',
		planId: goal.id,
		at: 3,
		kind: 'plan-adapted',
		fromRevision: 2,
		toRevision: 3,
		missedSessionIds: [],
		changedSessionIds: [],
		unavailableRules: [],
		confidence: 'low',
		explanation: 'Goal adaptation replanned the remaining weeks.',
		appliedRules: []
	};
	// Phase C: plan-adapted writes are allowed on goal plans; legacy adaptation
	// use cases guard at the use-case level instead.
	expect(await repo.saveAdapted({ ...reviewed, revision: 3 }, adaptation, 2)).toEqual(ok(true));
	expect(await repo.get(goal.id)).toEqual(ok({ ...reviewed, revision: 3 }));
});

it('appends goal warnings without a plan write and accepts plan-adapted revisions', async () => {
	const repo = planRepository();
	const goal = { ...plan, planningMode: 'goal-directed' as const };
	await repo.saveGenerated(goal, generatedAudit('generated', goal.id));
	const warning: Parameters<PlanRepository['recordGoalWarnings']>[0] = {
		id: 'warnings',
		planId: goal.id,
		at: 2,
		kind: 'goal-warnings',
		planRevision: 1,
		confidence: 'low',
		explanation: 'Warning only.',
		appliedRules: [{ id: 'goal-warning-only', explanation: 'No mutation.' }],
		warnings: [
			{
				id: 'warning',
				ruleId: 'guardrail-soreness',
				status: 'warning',
				explanation: 'Soreness is high.',
				planId: goal.id,
				planRevision: 1
			}
		]
	};
	expect(await repo.recordGoalWarnings(warning)).toEqual(ok(true));
	expect(await repo.recordGoalWarnings(warning)).toEqual(ok(false));
	expect(await repo.get(goal.id)).toEqual(ok(goal));
	expect(await repo.listAudit(goal.id)).toEqual(
		ok([generatedAudit('generated', goal.id), warning])
	);
	expect(
		await repo.recordGoalWarnings({
			...warning,
			id: 'stale',
			planRevision: 2,
			warnings: warning.warnings.map((item) => ({ ...item, planRevision: 2 }))
		})
	).toEqual(err('Goal warnings must match the stored goal-directed plan revision.'));

	const adaptation: Parameters<PlanRepository['saveAdapted']>[1] = {
		id: 'adapted-write',
		planId: goal.id,
		at: 3,
		kind: 'plan-adapted',
		fromRevision: 1,
		toRevision: 2,
		missedSessionIds: [],
		changedSessionIds: [],
		unavailableRules: [],
		confidence: 'low',
		explanation: 'Goal adaptation replanned the remaining weeks.',
		appliedRules: []
	};
	// Phase C: plan-adapted writes are allowed on goal plans; legacy adaptation
	// use cases guard at the use-case level instead.
	expect(await repo.saveAdapted({ ...goal, revision: 2 }, adaptation, 1)).toEqual(ok(true));
	expect(await repo.get(goal.id)).toEqual(ok({ ...goal, revision: 2 }));
});

it('rejects warning audits for a stored legacy plan', async () => {
	const repo = planRepository();
	await repo.saveGenerated(plan, generatedAudit('generated', plan.id));
	const warning: Parameters<PlanRepository['recordGoalWarnings']>[0] = {
		id: 'warnings',
		planId: plan.id,
		at: 2,
		kind: 'goal-warnings',
		planRevision: 1,
		confidence: 'low',
		explanation: 'Not allowed.',
		appliedRules: [],
		warnings: []
	};
	expect(await repo.recordGoalWarnings(warning)).toEqual(
		err('Goal warnings must match the stored goal-directed plan revision.')
	);
	expect(await repo.listAudit(plan.id)).toEqual(ok([generatedAudit('generated', plan.id)]));
});
