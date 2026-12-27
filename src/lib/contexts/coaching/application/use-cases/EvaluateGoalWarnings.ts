// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks a goal plan for risks. It only warns; it never changes the plan.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { GoalWarningAuditEntry } from '../../domain/model';
import type { AdaptationEvidenceReader, Clock, PlanRepository } from '../../domain/ports';
import { evaluateGoalWarnings } from '../../domain/services/goal-warnings';
import { guardrailEvidenceFrom } from '../../domain/services/guardrails';
import { planCalendar } from '../../domain/services/plan-day';

/** Which plan to check, and why. */
export type EvaluateGoalWarningsInput = Readonly<{
	/** Omit to evaluate the newest saved plan. Legacy and absent plans return null. */
	planId?: ID;
	/**
	 * Stable trigger ID for a manual recheck; replaying it returns the original
	 * audit without evaluating again. Automatic rechecks omit it and are keyed
	 * on the plan revision and the plan's local day instead.
	 */
	evaluationId?: ID;
	/**
	 * Automatic recheck (for example a coach page visit): keyed on the plan
	 * revision and local day, so an unchanged plan on an unchanged day replays
	 * the original audit instead of appending an identical row.
	 */
	automatic?: boolean;
	/** Why it was checked, in words. */
	explanation?: string;
}>;

/** What came out of the check. */
export type EvaluateGoalWarningsResult = Readonly<{
	/** The plan. */
	planId: ID;
	/** The version of the plan that was checked. */
	planRevision: number;
	/** The entry in the coach's record. */
	auditId: ID;
	/** When, in Unix milliseconds. */
	checkedAt: number;
	/** The warnings. */
	warnings: readonly GuardrailWarning[];
	/** False when this evaluation was already present in the audit log. */
	recorded: boolean;
}>;

/**
 * Evaluate goal guardrails and append a standalone audit. This use case has no event
 * bus and calls no plan-revision write: failures are returned to a background caller
 * or the manual recheck button, never to the save that triggered the evaluation.
 */
export const EvaluateGoalWarnings =
	(repo: PlanRepository, evidenceReader: AdaptationEvidenceReader, clock: Clock) =>
	async (input: EvaluateGoalWarningsInput): Promise<Result<EvaluateGoalWarningsResult | null>> => {
		if (!input.automatic && !input.evaluationId?.trim())
			return err('Goal warning evaluation ID is required.');
		if (input.planId !== undefined && !input.planId.trim()) return err('Plan ID is required.');
		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Goal warnings require a valid clock timestamp.');

		try {
			const read = input.planId ? await repo.get(input.planId) : await repo.getLatest();
			if (!read.ok) return err(`Cannot load the plan for goal warnings: ${read.error}`);
			const plan = read.value;
			if (!plan || plan.planningMode !== 'goal-directed') return ok(null);

			// Goal plans store the athlete's local days, never UTC ones.
			const calendar = planCalendar(plan, at);
			if (!calendar.ok) return err(`Goal warnings need a valid day: ${calendar.error}`);
			const { today } = calendar.value;

			// Automatic rechecks are keyed on the plan revision and the local day, so
			// an unchanged plan on an unchanged day replays the original audit instead
			// of appending another identical row; manual rechecks keep their unique id.
			const auditId = input.automatic
				? `${plan.id}:goal-warnings:${plan.revision}:auto:${today}`
				: `${plan.id}:goal-warnings:${plan.revision}:${encodeURIComponent(input.evaluationId!)}`;
			const existing = await repo.listAudit(plan.id);
			if (!existing.ok) return err(`Cannot load the goal warning audit: ${existing.error}`);
			const previous = existing.value.find(
				(entry): entry is GoalWarningAuditEntry =>
					entry.kind === 'goal-warnings' && entry.id === auditId
			);
			if (previous)
				return ok({
					planId: plan.id,
					planRevision: previous.planRevision,
					auditId: previous.id,
					checkedAt: previous.at,
					warnings: previous.warnings,
					recorded: false
				});

			const evidence = await evidenceReader.get(guardrailEvidenceFrom(plan, calendar.value), at);
			if (!evidence.ok) return err(`Cannot read goal warning evidence: ${evidence.error}`);
			const evaluated = evaluateGoalWarnings({ plan, evidence: evidence.value, at });
			if (!evaluated.ok) return evaluated;

			const audit: GoalWarningAuditEntry = {
				id: auditId,
				planId: plan.id,
				at,
				kind: 'goal-warnings',
				planRevision: plan.revision,
				explanation:
					input.explanation?.trim() ||
					'Coach evaluated goal guardrails without changing the plan or its revision.',
				confidence: plan.confidence,
				appliedRules: [
					{
						id: 'goal-warning-only',
						explanation:
							'This warning evaluation never mutates the plan or advances its revision; AdaptGoalPlan saves daily-load adaptation separately.'
					}
				],
				warnings: evaluated.value
			};
			const recorded = await repo.recordGoalWarnings(audit);
			if (!recorded.ok) return err(`Cannot save the goal warning audit: ${recorded.error}`);
			return ok({
				planId: plan.id,
				planRevision: plan.revision,
				auditId,
				checkedAt: at,
				warnings: evaluated.value,
				recorded: recorded.value
			});
		} catch (error) {
			return err(`Goal warning evaluation failed: ${String(error)}`);
		}
	};
