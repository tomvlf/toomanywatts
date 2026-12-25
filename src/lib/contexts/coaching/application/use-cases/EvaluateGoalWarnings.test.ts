// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import type {
	AdaptationEvidence,
	Plan,
	PlanAdaptedAuditEntry,
	PlanGeneratedAuditEntry
} from '../../domain/model';
import { MemoryPlanRepository } from '../../domain/memory';
import type { AdaptationEvidenceReader } from '../../domain/ports';
import '../../domain/events';
import { EvaluateGoalWarnings } from './EvaluateGoalWarnings';

const NOW = Date.parse('2026-01-08T10:00:00Z');
const noEvidence: AdaptationEvidence = {
	recordings: [],
	wellness: [],
	recordingsComplete: false,
	wellnessComplete: false
};
const plan: Plan = {
	id: 'goal-plan',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'B' },
	startDate: '2026-01-01',
	generatedAt: 1,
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
	appliedRules: [],
	planningMode: 'goal-directed',
	dateFrame: 'local',
	timeZone: 'UTC'
};
const generated: PlanGeneratedAuditEntry = {
	id: 'generated',
	planId: plan.id,
	at: 1,
	kind: 'plan-generated',
	confidence: 'low',
	explanation: 'Generated.',
	appliedRules: []
};

async function seed(value: Plan = plan) {
	const repo = new MemoryPlanRepository();
	await repo.saveGenerated(value, { ...generated, planId: value.id });
	return repo;
}

function evidenceReader(onRead?: () => void): AdaptationEvidenceReader {
	return {
		async get() {
			onRead?.();
			return ok(structuredClone(noEvidence));
		}
	};
}

describe('EvaluateGoalWarnings', () => {
	it('appends only a standalone audit, preserves plan JSON and emits no PlanAdapted', async () => {
		const repo = await seed();
		const before = JSON.stringify(await repo.get(plan.id));
		const bus = new EventBus();
		const adapted = vi.fn();
		bus.on('PlanAdapted', adapted);
		const evaluate = EvaluateGoalWarnings(repo, evidenceReader(), fixedClock(NOW));
		const result = await evaluate({ evaluationId: 'wellness:1', planId: plan.id });
		expect(result.ok).toBe(true);
		if (!result.ok || !result.value) throw Error('evaluation did not run');
		expect(result.value).toMatchObject({
			planId: plan.id,
			planRevision: 1,
			checkedAt: NOW,
			recorded: true
		});
		expect(result.value.warnings.length).toBeGreaterThan(0);
		expect(JSON.stringify(await repo.get(plan.id))).toBe(before);
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value).toHaveLength(2);
		expect(audit.value[1]).toMatchObject({
			kind: 'goal-warnings',
			planRevision: 1,
			appliedRules: [{ id: 'goal-warning-only' }]
		});
		expect(adapted).not.toHaveBeenCalled();
	});

	it('replays the same evaluation ID without rereading evidence or appending another audit', async () => {
		const repo = await seed();
		let reads = 0;
		const evaluate = EvaluateGoalWarnings(
			repo,
			evidenceReader(() => {
				reads += 1;
			}),
			fixedClock(NOW)
		);
		const first = await evaluate({ evaluationId: 'analysis:1' });
		if (!first.ok || !first.value) throw Error('first evaluation did not run');
		const replay = await evaluate({ evaluationId: 'analysis:1' });
		expect(replay).toEqual(ok({ ...first.value, recorded: false }));
		expect(reads).toBe(1);
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value).toHaveLength(2);
	});

	it('de-duplicates automatic rechecks on the plan revision and local day', async () => {
		const repo = await seed();
		const evaluate = EvaluateGoalWarnings(repo, evidenceReader(), fixedClock(NOW));
		const first = await evaluate({ automatic: true });
		if (!first.ok || !first.value) throw Error('first evaluation did not run');
		expect(first.value.recorded).toBe(true);
		// Same plan revision and same local day: the original audit is replayed.
		const replay = await evaluate({ automatic: true });
		expect(replay).toEqual(ok({ ...first.value, recorded: false }));
		let audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value).toHaveLength(2);

		// A new local day keys a fresh audit even on the same plan revision.
		const nextDay = EvaluateGoalWarnings(repo, evidenceReader(), fixedClock(NOW + 86_400_000));
		const later = await nextDay({ automatic: true });
		expect(later.ok && later.value?.recorded).toBe(true);
		audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value).toHaveLength(3);

		// A new plan revision keys a fresh audit even on the same day.
		const adaptation: PlanAdaptedAuditEntry = {
			id: 'adapted-write',
			planId: plan.id,
			at: NOW,
			kind: 'plan-adapted',
			fromRevision: 1,
			toRevision: 2,
			missedSessionIds: [],
			changedSessionIds: [],
			unavailableRules: [],
			confidence: 'low',
			explanation: 'Goal adaptation replanned the remaining goal weeks.',
			appliedRules: []
		};
		expect(await repo.saveAdapted({ ...plan, revision: 2 }, adaptation, 1)).toEqual({
			ok: true,
			value: true
		});
		const revised = await nextDay({ automatic: true });
		expect(revised.ok && revised.value?.recorded).toBe(true);
		audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value.filter((entry) => entry.kind === 'goal-warnings')).toHaveLength(3);
	});

	it('requires a trigger id unless the recheck is automatic', async () => {
		const repo = await seed();
		const evaluate = EvaluateGoalWarnings(repo, evidenceReader(), fixedClock(NOW));
		const missing = await evaluate({});
		expect(missing.ok).toBe(false);
		if (!missing.ok) expect(missing.error).toContain('evaluation ID is required');
	});

	it('returns an evaluation failure without changing the saved plan or audit', async () => {
		const repo = await seed();
		const before = JSON.stringify(await repo.get(plan.id));
		const failing: AdaptationEvidenceReader = {
			get: () => Promise.reject(new Error('evidence evaluator failed'))
		};
		const result = await EvaluateGoalWarnings(
			repo,
			failing,
			fixedClock(NOW)
		)({
			evaluationId: 'broken'
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('evidence evaluator failed');
		expect(JSON.stringify(await repo.get(plan.id))).toBe(before);
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		expect(audit.value).toEqual([generated]);
	});

	it('derives the evidence window from the plan timezone, not UTC', async () => {
		// Pacific/Auckland (UTC+13): 2027-01-04T20:00:00Z is already the local day
		// 2027-01-05, so the 14-day evidence window starts at Auckland's midnight of 2026-12-22.
		const aucklandPlan: Plan = { ...plan, timeZone: 'Pacific/Auckland' };
		const repo = await seed(aucklandPlan);
		const at = Date.parse('2027-01-04T20:00:00Z');
		let evidenceFrom: number | null = null;
		const reader: AdaptationEvidenceReader = {
			async get(from) {
				evidenceFrom = from;
				return ok(structuredClone(noEvidence));
			}
		};
		const result = await EvaluateGoalWarnings(
			repo,
			reader,
			fixedClock(at)
		)({
			evaluationId: 'auckland:1',
			planId: aucklandPlan.id
		});
		expect(result.ok).toBe(true);
		expect(evidenceFrom).toBe(Date.parse('2026-12-21T11:00:00Z'));
	});

	it('does not evaluate a legacy plan or read its evidence', async () => {
		const legacy = { ...plan, planningMode: 'legacy' as const };
		const repo = await seed(legacy);
		let reads = 0;
		const result = await EvaluateGoalWarnings(
			repo,
			evidenceReader(() => {
				reads += 1;
			}),
			fixedClock(NOW)
		)({ evaluationId: 'legacy' });
		expect(result).toEqual(ok(null));
		expect(reads).toBe(0);
	});

	it('rejects stale warning audits but accepts plan-adapted revision writes on goal plans', async () => {
		const repo = await seed();
		const evaluate = EvaluateGoalWarnings(repo, evidenceReader(), fixedClock(NOW));
		const evaluated = await evaluate({ evaluationId: 'one' });
		if (!evaluated.ok || !evaluated.value) throw Error('evaluation did not run');
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw Error(audit.error);
		const warningAudit = audit.value[1];
		if (!warningAudit || warningAudit.kind !== 'goal-warnings')
			throw Error('warning audit missing');
		expect(
			await repo.recordGoalWarnings({
				...warningAudit,
				id: 'stale',
				planRevision: 2,
				warnings: warningAudit.warnings.map((warning) => ({ ...warning, planRevision: 2 }))
			})
		).toEqual({
			ok: false,
			error: 'Goal warnings must match the stored goal-directed plan revision.'
		});
		const adaptation: PlanAdaptedAuditEntry = {
			id: 'adapted-write',
			planId: plan.id,
			at: NOW,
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
		// Phase C: plan-adapted writes are now allowed on goal plans; the legacy
		// adaptation use cases guard at the use-case level instead.
		expect(await repo.saveAdapted({ ...plan, revision: 2 }, adaptation, 1)).toEqual({
			ok: true,
			value: true
		});
		expect(await repo.get(plan.id)).toEqual(ok({ ...plan, revision: 2 }));
	});
});
