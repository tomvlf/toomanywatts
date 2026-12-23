// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { epochToCalendarDay, validateTimeZone } from '$lib/shared-kernel/calendar-core';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { GoalWarningAuditEntry } from '../../domain/model';
import type { AdaptationEvidenceReader, Clock, PlanRepository } from '../../domain/ports';
import { dateTimestamp } from '../../domain/services/dates';
import { evaluateGoalWarnings } from '../../domain/services/goal-warnings';

const DAY = 86_400_000;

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
	explanation?: string;
}>;

export type EvaluateGoalWarningsResult = Readonly<{
	planId: ID;
	planRevision: number;
	auditId: ID;
	checkedAt: number;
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

			// Goal plans store the athlete's local days (dateFrame 'local'); derive
			// the day in the plan's timezone, never a UTC day.
			const zone = validateTimeZone(plan.timeZone ?? 'UTC');
			if (!zone.ok) return err(`Goal warnings require a valid plan timezone: ${zone.error}`);
			const today = epochToCalendarDay(at, zone.timeZone);
			const todayStart = dateTimestamp(today);
			if (todayStart === null) return err('Goal warnings require a valid calendar day.');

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

			let evidenceFrom = todayStart - 14 * DAY;
			const lastPlanWeek = [...plan.weeks]
				.filter((week) => week.endDate < today)
				.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
			const lastWeekStart = lastPlanWeek ? dateTimestamp(lastPlanWeek.startDate) : null;
			if (lastWeekStart !== null && lastWeekStart < evidenceFrom) evidenceFrom = lastWeekStart;
			const evidence = await evidenceReader.get(evidenceFrom, at);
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
							'Guardrail breaches produce warnings only; they never mutate the plan or advance its revision.'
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
