// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows a plan before it is saved.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type { AppliedRule, GeneratePlanInput, Plan } from '../../domain/model';
import type { Clock, WorkoutCatalog } from '../../domain/ports';
import type { buildSeasonPlan } from '../../domain/services/season-planner';
import { VOLUME_TIERS, weeklyCeiling } from '../../domain/services/season-input';
import { taperDays } from '../../domain/services/phase-policy';
import { previewWeek, type PlanPreviewWeek } from '../queries/preview-week';

/**
 * The season the coach would generate from these options, before anything is saved.
 * Produced by the same deterministic planner as the plan itself.
 */
export type PlanPreviewDto = Readonly<{
	/** The weeks, in order. */
	weeks: readonly PlanPreviewWeek[];
	/** Lowest of the weekly limit, the tier maximum and the summed availability. */
	ceilingMinutes: number;
	/** The legacy volume band, or null when the plan is capped only by its days. */
	tier: Readonly<{
		/** The name of the band. */
		name: NonNullable<GeneratePlanInput['volumeTier']>;
		/** The fewest minutes a week. */
		min: number;
		/** The most minutes a week. */
		max: number;
	}> | null;
	/** Whether the days give fewer minutes than the band asks. */
	belowTier: boolean;
	/** How sure the coach is of the plan. */
	confidence: Plan['confidence'];
	/** Maximum weekly growth above the prior four-week envelope, in percent. */
	rampPercent: number;
	/** How many days of rest come before the goal. */
	taperDays: number;
	/** The highest scheduled week; null when no week schedules anything. */
	peak: Readonly<{ week: number; minutes: number }> | null;
	/** The minutes of the whole plan. */
	totalMinutes: number;
	/** The number of sessions. */
	totalSessions: number;
	/** How many of them are hard. */
	hardSessions: number;
	/** Plan-level rules worth stating next to the chart, in the planner's own words. */
	notes: readonly AppliedRule[];
}>;

/** Plan-level rules the preview states; the rest hold for every plan and live in the audit. */
const NOTED_RULES = new Set([
	'volume-feasibility',
	'missing-evidence',
	'short-lead-time',
	'estimated-threshold',
	'longest-day'
]);

/** Keep planning pure while letting browser composition run it off the UI thread. */
type SeasonPlanner = (
	...args: Parameters<typeof buildSeasonPlan>
) => ReturnType<typeof buildSeasonPlan> | Promise<ReturnType<typeof buildSeasonPlan>>;

/** Project a generated plan onto the weekly bars, totals and notes the preview draws. */
export function projectPreview(input: GeneratePlanInput, plan: Plan): PlanPreviewDto {
	const weeks = plan.weeks.map((week, index) =>
		previewWeek(
			week,
			index,
			week.appliedRules.filter((rule) => rule.id === 'no-fitting-workout').length
		)
	);
	const peak = weeks.reduce<PlanPreviewWeek | null>(
		(best, week) =>
			week.scheduledMinutes > 0 && (!best || week.scheduledMinutes > best.scheduledMinutes)
				? week
				: best,
		null
	);
	const band = input.volumeTier ? VOLUME_TIERS[input.volumeTier] : null;
	const ceilingMinutes = weeklyCeiling(input);
	return {
		weeks,
		ceilingMinutes,
		tier: band && input.volumeTier ? { name: input.volumeTier, min: band[0], max: band[1] } : null,
		belowTier: band !== null && ceilingMinutes < band[0],
		confidence: plan.confidence,
		rampPercent: (plan.weeks[0]?.rampRate ?? 0) * 100,
		taperDays: taperDays(input),
		peak: peak && { week: peak.number, minutes: peak.scheduledMinutes },
		totalMinutes: weeks.reduce((sum, week) => sum + week.scheduledMinutes, 0),
		totalSessions: weeks.reduce((sum, week) => sum + week.sessions, 0),
		hardSessions: weeks.reduce((sum, week) => sum + week.hardSessions, 0),
		notes: plan.appliedRules.filter((rule) => NOTED_RULES.has(rule.id))
	};
}

/**
 * Bind the read-only plan preview: the same planner, catalog snapshot and clock as
 * GeneratePlan, so the preview shows the season generation would save. Nothing is
 * stored and no event is published; a planner error is returned unchanged.
 */
export const PreviewPlan =
	(catalog: WorkoutCatalog, clock: Clock, registry?: SportRegistry, planSeason?: SeasonPlanner) =>
	async (input: GeneratePlanInput): Promise<Result<PlanPreviewDto>> => {
		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		const planner =
			planSeason ?? (await import('../../domain/services/season-planner')).buildSeasonPlan;
		const result = await planner(input, references.value, clock.now(), registry);
		if (!result.ok) return result;
		return ok(projectPreview(input, result.value));
	};
