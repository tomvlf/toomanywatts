// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GuardrailWarning } from '../goal-model';
import type { AdaptationEvidence, Plan } from '../model';
import { invalidEvidence } from './adaptation-evidence';
import { evaluateGuardrails } from './guardrails';
import { planCalendar } from './plan-day';

/** Pure warning evaluation. The saved plan and the evidence are never changed. */
export type GoalWarningsInput = Readonly<{
	plan: Plan;
	evidence: AdaptationEvidence;
	at: number;
}>;

/**
 * Evaluate the guardrails of a goal plan without proposing a revision, in the athlete's own
 * days. Passing checks are omitted; breaches become warnings and evidence gaps remain
 * explicitly unavailable.
 */
export function evaluateGoalWarnings(
	input: GoalWarningsInput
): Result<readonly GuardrailWarning[]> {
	const { plan, evidence, at } = input;
	if (plan.planningMode !== 'goal-directed')
		return err('Goal warnings require a goal-directed plan.');
	const calendar = planCalendar(plan, at);
	if (!calendar.ok) return err(`Goal warnings need a valid day: ${calendar.error}`);
	const invalid = invalidEvidence(evidence, at);
	if (invalid) return err(invalid);
	return ok(
		evaluateGuardrails({ plan, evidence, at, calendar: calendar.value })
			.map((finding) => ({
				id: [plan.id, plan.revision, finding.ruleId, finding.key].join(':'),
				ruleId: finding.ruleId,
				status: finding.outcome === 'breach' ? ('warning' as const) : ('unavailable' as const),
				explanation: finding.explanation,
				planId: plan.id,
				planRevision: plan.revision
			}))
			.sort((a, b) => a.ruleId.localeCompare(b.ruleId) || a.id.localeCompare(b.id))
	);
}
