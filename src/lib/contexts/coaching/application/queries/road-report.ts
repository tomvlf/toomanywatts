// SPDX-License-Identifier: Apache-2.0
import type { AppliedRule, AuditEntry, Plan, PlanAdaptedAuditEntry } from '../../domain/model';

/**
 * The guardrails as a road report: every check the adaptation evaluates, with its state from
 * the newest guardrail run. A check that neither fired nor was unavailable in that run was
 * evaluated and stayed under its limit. No run yet means nothing is claimed.
 */

export type RoadCheckState = 'clear' | 'unavailable' | 'fired';

/** One check with its state from the newest guardrail run. */
export type RoadCheck = Readonly<{
	id: string;
	name: string;
	state: RoadCheckState;
	/** The saved rule that set a fired or unavailable state; null when clear. */
	rule: AppliedRule | null;
}>;

/** Every check and when they were evaluated. */
export type RoadReport = Readonly<{
	/** Epoch ms of the guardrail run the states come from; null when none ran yet. */
	checkedAt: number | null;
	checks: readonly RoadCheck[];
}>;

/** Each check the adaptation evaluates on every run, with the rule IDs it writes. */
export const ROAD_CHECKS: readonly Readonly<{
	id: string;
	name: string;
	fired: readonly string[];
	unavailable: readonly string[];
}>[] = [
	{
		id: 'yesterday',
		name: 'Yesterday’s load',
		fired: ['guardrail-yesterday-hard'],
		unavailable: ['guardrail-yesterday-hard-unavailable']
	},
	{
		id: 'high-zone',
		name: 'High-zone time, 48 h',
		fired: ['guardrail-high-zone-time'],
		unavailable: ['guardrail-high-zone-time-unavailable']
	},
	{
		id: 'polarization',
		name: 'Polarization, 7 days',
		fired: ['guardrail-polarization-breach'],
		unavailable: ['guardrail-polarization-unavailable']
	},
	{
		id: 'spike',
		name: 'Weekly load spike',
		fired: ['guardrail-weekly-load-spike'],
		unavailable: ['guardrail-weekly-load-spike-unavailable']
	},
	{
		id: 'monotony',
		name: 'Monotony and strain',
		fired: ['guardrail-training-monotony', 'guardrail-training-strain'],
		unavailable: ['guardrail-training-monotony-unavailable']
	},
	{
		id: 'soreness',
		name: 'Soreness',
		fired: ['guardrail-soreness'],
		unavailable: ['guardrail-soreness-unavailable']
	},
	{
		id: 'hooper',
		name: 'Wellness score',
		fired: ['guardrail-hooper-load'],
		unavailable: ['guardrail-hooper-unavailable']
	},
	{
		id: 'hrv',
		name: 'HRV, 7 days',
		fired: ['guardrail-hrv-below-baseline'],
		unavailable: ['guardrail-hrv-unavailable']
	},
	{
		id: 'session-rpe',
		name: 'Session effort, 3 days',
		fired: ['guardrail-high-session-rpe'],
		unavailable: ['guardrail-session-rpe-unavailable']
	}
];

/** These writes also save adaptation entries, without running guardrails. */
const NOT_A_GUARDRAIL_RUN = new Set([
	'evidence-refreshed',
	'plan-replanned',
	'match-undone',
	'ai-revision',
	'athlete-change'
]);

const isGuardrailRun = (entry: AuditEntry): entry is PlanAdaptedAuditEntry =>
	entry.kind === 'plan-adapted' &&
	!entry.appliedRules.some((rule) => NOT_A_GUARDRAIL_RUN.has(rule.id));

/**
 * The road report from a plan's audit trail, in any order. A plan without zone targets has no
 * mix to compare, so that check is left out instead of being called clear.
 */
export function roadReport(
	plan: Pick<Plan, 'polarizationTargets'>,
	audit: readonly AuditEntry[]
): RoadReport {
	const run = audit
		.filter(isGuardrailRun)
		.reduce<PlanAdaptedAuditEntry | null>(
			(newest, entry) => (!newest || entry.at > newest.at ? entry : newest),
			null
		);
	if (!run) return { checkedAt: null, checks: [] };
	const find = (rules: readonly AppliedRule[], ids: readonly string[]) =>
		rules.find((rule) => ids.includes(rule.id)) ?? null;
	return {
		checkedAt: run.at,
		checks: ROAD_CHECKS.filter(({ id }) => id !== 'polarization' || plan.polarizationTargets).map(
			(check) => {
				const fired = find(run.appliedRules, check.fired);
				if (fired) return { id: check.id, name: check.name, state: 'fired', rule: fired };
				const unavailable = find(run.unavailableRules, check.unavailable);
				if (unavailable)
					return { id: check.id, name: check.name, state: 'unavailable', rule: unavailable };
				return { id: check.id, name: check.name, state: 'clear', rule: null };
			}
		)
	};
}
