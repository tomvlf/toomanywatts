// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type { AppliedRule, GeneratePlanInput, Phase, Plan } from '../../domain/model';
import type { Clock, WorkoutCatalog } from '../../domain/ports';
import type { buildSeasonPlan } from '../../domain/services/season-planner';
import { VOLUME_TIERS, weeklyCeiling } from '../../domain/services/season-planner';
import { taperDays } from '../../domain/services/phase-policy';

/** One previewed week: what the coach would target and what whole workouts would fill. */
export type PlanPreviewWeek = Readonly<{
	/** 1-based week number from the plan start. */
	number: number;
	startDate: string;
	endDate: string;
	/** Calendar days in the week; only the last one may be shorter than seven. */
	days: number;
	phase: Phase;
	/** The week's minute budget after ramp, recovery and taper rules. */
	targetMinutes: number;
	/** Minutes of the whole workouts that fit; never above the target. */
	scheduledMinutes: number;
	/** Scheduled minutes of hard sessions, part of `scheduledMinutes`. */
	hardMinutes: number;
	sessions: number;
	hardSessions: number;
	/** Available days left empty because no whole workout fitted. */
	emptyDays: number;
}>;

/**
 * The season the coach would generate from these options, before anything is saved.
 * Produced by the same deterministic planner as the plan itself.
 */
export type PlanPreviewDto = Readonly<{
	weeks: readonly PlanPreviewWeek[];
	/** Lowest of the weekly limit, the tier maximum and the summed availability. */
	ceilingMinutes: number;
	/** The legacy volume band, or null when the plan is capped only by its days. */
	tier: Readonly<{
		name: NonNullable<GeneratePlanInput['volumeTier']>;
		min: number;
		max: number;
	}> | null;
	belowTier: boolean;
	confidence: Plan['confidence'];
	/** Maximum weekly growth above the prior four-week envelope, in percent. */
	rampPercent: number;
	taperDays: number;
	/** The highest scheduled week; null when no week schedules anything. */
	peak: Readonly<{ week: number; minutes: number }> | null;
	totalMinutes: number;
	totalSessions: number;
	hardSessions: number;
	/** Plan-level rules worth stating next to the chart, in the planner's own words. */
	notes: readonly AppliedRule[];
}>;

/** Plan-level rules the preview states; the rest hold for every plan and live in the audit. */
const NOTED_RULES = new Set([
	'volume-feasibility',
	'missing-evidence',
	'short-lead-time',
	'estimated-threshold'
]);

/** Keep planning pure while letting browser composition run it off the UI thread. */
type SeasonPlanner = (
	...args: Parameters<typeof buildSeasonPlan>
) => ReturnType<typeof buildSeasonPlan> | Promise<ReturnType<typeof buildSeasonPlan>>;

/** Project a generated plan onto the weekly bars, totals and notes the preview draws. */
export function projectPreview(input: GeneratePlanInput, plan: Plan): PlanPreviewDto {
	const weeks = plan.weeks.map((week, index): PlanPreviewWeek => {
		const hard = week.sessions.filter((session) => session.intensity === 'hard');
		return {
			number: index + 1,
			startDate: week.startDate,
			endDate: week.endDate,
			days: Math.round((Date.parse(week.endDate) - Date.parse(week.startDate)) / 86_400_000) + 1,
			phase: week.phase,
			targetMinutes: week.targetMinutes,
			scheduledMinutes: week.scheduledMinutes,
			hardMinutes: hard.reduce((sum, session) => sum + session.minutes, 0),
			sessions: week.sessions.length,
			hardSessions: hard.length,
			emptyDays: week.appliedRules.filter((rule) => rule.id === 'no-fitting-workout').length
		};
	});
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
