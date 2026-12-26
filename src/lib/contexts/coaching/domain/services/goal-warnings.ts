// SPDX-License-Identifier: Apache-2.0
/**
 * @file Checks a goal plan for risks.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GuardrailWarning } from '../goal-model';
import type { AdaptationEvidence, Plan } from '../model';
import { invalidEvidence } from './adaptation-evidence';
import { goalGrowth } from './goal-growth';
import { evaluateGuardrails, type GuardrailFinding } from './guardrails';
import { planCalendar } from './plan-day';

/** Pure warning evaluation. The saved plan and the evidence are never changed. */
export type GoalWarningsInput = Readonly<{
	/** The plan. */
	plan: Plan;
	/** The facts about recent training. */
	evidence: AdaptationEvidence;
	/** Now, in Unix milliseconds. */
	at: number;
}>;

/**
 * Evaluate the guardrails of a goal plan without proposing a revision, in the athlete's own
 * days. Passing checks are omitted; breaches become warnings, evidence gaps remain
 * explicitly unavailable and figures without a limit stay information.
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
	// The planner saved the warning with the plan; an older plan is judged by its weeks' targets.
	const week = (minutes: number) => ({ minutes, longest: null });
	const ahead = plan.weeks.findIndex(({ endDate }) => endDate >= calendar.value.today);
	const growth =
		plan.appliedRules?.find(({ id }) => id === 'goal-growth-fast') ??
		(ahead < 0
			? null
			: goalGrowth(
					week(plan.weeks[Math.max(0, ahead - 1)]!.targetMinutes),
					plan.weeks.slice(ahead).map(({ targetMinutes }) => week(targetMinutes))
				));
	const findings: readonly Pick<GuardrailFinding, 'outcome' | 'ruleId' | 'explanation' | 'key'>[] =
		[
			...evaluateGuardrails({ plan, evidence, at, calendar: calendar.value }),
			...(growth
				? [
						{
							outcome: 'breach' as const,
							ruleId: growth.id,
							explanation: growth.explanation,
							key: 'plan'
						}
					]
				: [])
		];
	return ok(
		findings
			.map((finding) => ({
				id: [plan.id, plan.revision, finding.ruleId, finding.key].join(':'),
				ruleId: finding.ruleId,
				status: finding.outcome === 'breach' ? ('warning' as const) : finding.outcome,
				explanation: finding.explanation,
				planId: plan.id,
				planRevision: plan.revision
			}))
			.sort((a, b) => a.ruleId.localeCompare(b.ruleId) || a.id.localeCompare(b.id))
	);
}
