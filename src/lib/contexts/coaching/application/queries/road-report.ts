// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists every check the coach does, and how each one turned out.
 */

import type { AppliedRule, AuditEntry, Plan, PlanAdaptedAuditEntry } from '../../domain/model';

/**
 * The guardrails as a road report: every check the adaptation evaluates, with its state from
 * the newest guardrail run. A check that neither fired nor was unavailable in that run was
 * evaluated and stayed under its limit. No run yet means nothing is claimed.
 */

/** `info` is a figure without a limit: it is never clear and never fires. */
export type RoadCheckState = 'clear' | 'unavailable' | 'fired' | 'info';

/** One check with its state from the newest guardrail run. */
export type RoadCheck = Readonly<{
	/** The unique name of the check. */
	id: string;
	/** Its name on screen. */
	name: string;
	/** How it turned out. */
	state: RoadCheckState;
	/** The saved rule behind every other state; null when clear. */
	rule: AppliedRule | null;
}>;

/** Every check and when they were evaluated. */
export type RoadReport = Readonly<{
	/** Epoch ms of the guardrail run the states come from; null when none ran yet. */
	checkedAt: number | null;
	/** The checks. */
	checks: readonly RoadCheck[];
}>;

/** Each check the adaptation evaluates on every run, with the rule IDs it writes. */
export const ROAD_CHECKS: readonly Readonly<{
	/** The unique name of the check. */
	id: string;
	/** Its name on screen. */
	name: string;
	/** The rules that mean it went off. */
	fired: readonly string[];
	/** The rules that mean there was too little to check it. */
	unavailable: readonly string[];
}>[] = [
	{
		id: 'yesterday',
		name: 'Yesterday’s load',
		fired: ['guardrail-yesterday-hard'],
		unavailable: ['guardrail-yesterday-hard-unavailable']
	},
	{
		id: 'today',
		name: 'Today’s load',
		fired: ['guardrail-today-hard'],
		unavailable: ['guardrail-today-hard-unavailable']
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
		name: 'Monotony, 14 days',
		fired: ['guardrail-training-monotony'],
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

/** The figure shown beside the checks, with one saved rule per sport. */
const STRAIN = { id: 'strain', name: 'Strain, 14 days', rule: 'training-strain' } as const;

/** These writes also save adaptation entries, without running guardrails. */
const NOT_A_GUARDRAIL_RUN = new Set([
	'evidence-refreshed',
	'plan-replanned',
	'match-undone',
	'activity-deleted',
	'ai-revision',
	'athlete-change',
	'athlete-undo'
]);

/** Whether an entry in the coach's record is a run of these checks. */
const isGuardrailRun = (entry: AuditEntry): entry is PlanAdaptedAuditEntry =>
	entry.kind === 'plan-adapted' &&
	!entry.appliedRules.some((rule) => NOT_A_GUARDRAIL_RUN.has(rule.id));

/**
 * The road report from a plan's audit trail, in any order. A plan without zone targets has no
 * mix to compare, so that check is left out instead of being called clear; strain is left out
 * when the run could not calculate it.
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
	/** The first applied rule with one of these ids. */
	const find = (rules: readonly AppliedRule[], ids: readonly string[]) =>
		rules.find((rule) => ids.includes(rule.id)) ?? null;
	const strain = run.appliedRules.filter((rule) => rule.id === STRAIN.rule);
	const figures: RoadCheck[] = strain.length
		? [
				{
					id: STRAIN.id,
					name: STRAIN.name,
					state: 'info',
					rule: { id: STRAIN.rule, explanation: strain.map((r) => r.explanation).join(' ') }
				}
			]
		: [];
	const checks = ROAD_CHECKS.filter(
		({ id }) => id !== 'polarization' || plan.polarizationTargets
	).map((check): RoadCheck => {
		const fired = find(run.appliedRules, check.fired);
		if (fired) return { id: check.id, name: check.name, state: 'fired', rule: fired };
		const unavailable = find(run.unavailableRules, check.unavailable);
		if (unavailable)
			return { id: check.id, name: check.name, state: 'unavailable', rule: unavailable };
		return { id: check.id, name: check.name, state: 'clear', rule: null };
	});
	return { checkedAt: run.at, checks: [...checks, ...figures] };
}
