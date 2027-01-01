// SPDX-License-Identifier: Apache-2.0

/**
 * Assembles the saved Plan aggregate and its generation audit from a goal
 * planner result (GB 4.2 save shape).
 *
 * The prescribed GoalPlannedSession[] are stored in the plan's weeks as
 * ordinary PlannedSessions (status 'planned'), so the saved plan shows the
 * same sessions the preview showed, and today's decision, the calendar and
 * the season climb read them like any other plan. Goal-based optional fields
 * (planningMode, dateFrame, timeZone, goalRequirements, goalDays,
 * goalAssessment) ride along; plans without them remain legacy.
 *
 * Pure function: deterministic, no I/O, no clock reads.
 */

import { addDaysToCalendarDay, calendarDayDiff } from '$lib/shared-kernel/calendar-core';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { GoalHistoryEntry } from '../../domain/goal-ports';
import type {
	Plan,
	PlanGeneratedAuditEntry,
	PlannedSession,
	PlanningEvidence,
	PlanWeek
} from '../../domain/model';
import type {
	GenerateGoalPlanInput,
	GoalAssessment,
	GoalPlannedSession,
	GoalTemplate
} from '../../domain/goal-model';
import type { GoalPlanResult } from '../../domain/services/goal-season-planner';
import { demonstratedFromHistory } from '../../domain/services/goal-assessment';
import { goalSeason } from '../../domain/services/goal-taper';
import type { TrajectoryWeekTarget } from '../../domain/services/goal-trajectory';
import { phaseOnDate, phaseOnWeek, type PhaseSeason } from '../../domain/services/phase-policy';

/** The record a goal-based generation saves atomically: plan plus audit. */
export type GoalPlanRecord = Readonly<{
	/** The plan. */
	plan: Plan;
	/** The entry that explains it. */
	audit: PlanGeneratedAuditEntry;
}>;

/**
 * Build the plan record and its audit from the planner result.
 * `evidence` describes the goal sport's own history, supplied by the caller;
 * `generatedAt` is the single clock reading of this generation.
 */
export function buildGoalPlanRecord(
	/** What was asked, and the kind of goal. */
	input: GenerateGoalPlanInput & { template: GoalTemplate },
	result: GoalPlanResult,
	assessment: GoalAssessment,
	evidence: PlanningEvidence,
	generatedAt: number
): GoalPlanRecord {
	const season = goalSeason(input.startDate, input.goalDate);
	const weeks = goalPlanWeeks(input, result);
	const workoutIds = [...new Set(result.sessions.map((session) => session.workoutId))].sort();

	const plan: Plan = {
		id: input.id,
		goal: {
			id: `${input.id}-goal`,
			name: input.goalName,
			date: input.goalDate,
			priority: 'B'
		},
		startDate: input.startDate,
		generatedAt,
		revision: 1,
		phase: phaseOnDate(season, input.startDate),
		periodization: 'linear',
		availability: [],
		polarizationTargets: null,
		evidence,
		confidence: assessment.confidence,
		weeks,
		workoutIds,
		appliedRules: result.appliedRules,
		planningMode: 'goal-directed',
		dateFrame: 'local',
		timeZone: input.timeZone,
		goalRequirements: input.goal,
		goalDays: input.days,
		goalAssessment: assessment,
		goalStart: assessment.demonstrated,
		goalTemplateId: input.template.id,
		...(input.route ? { goalRoute: input.route } : {}),
		...(input.replaces ? { replaces: input.replaces } : {})
	};

	const audit: PlanGeneratedAuditEntry = {
		id: `${input.id}:generated:1`,
		planId: input.id,
		at: generatedAt,
		kind: 'plan-generated',
		confidence: assessment.confidence,
		explanation: [
			`Goal-based plan '${input.goalName}' from template '${input.template.name}' v${input.template.version}: ${result.sessions.length} sessions planned, ${result.emptySlots.length} slots left empty because no whole catalog workout fits.`,
			...result.appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`)
		].join('\n'),
		appliedRules: result.appliedRules,
		...(input.source ? { source: input.source } : {})
	};

	return { plan, audit };
}

/**
 * The goal sport's own history as plan evidence; another sport's history is never
 * borrowed for it. Missing stays missing.
 */
export function goalEvidence(
	history: readonly GoalHistoryEntry[],
	sport: SportId,
	today: string
): PlanningEvidence {
	const entries = history.filter((item) => sportId(item.sport) === sportId(sport));
	const entry = entries[0];
	// Someone rides with and without a power meter: the week is both together.
	const loads = entries.flatMap(({ weeklyTss }) => weeklyTss ?? []);
	const shown = demonstratedFromHistory(history, sport);
	return {
		sport,
		...(entry ? { loadMethod: entry.loadMethod } : {}),
		asOf: today,
		sufficiency: entry ? 'limited' : 'missing',
		ftpWatts: null,
		recentWeeklyMinutes: shown.weeklyMinutes,
		recentWeeklyTss: loads.length ? loads.reduce((sum, load) => sum + load, 0) : null,
		longestSessionMinutes: shown.longestSessionMinutes
	};
}

/** One prescribed goal session in the plan's stored session shape. */
export function toPlannedSession(session: GoalPlannedSession, season: PhaseSeason): PlannedSession {
	return {
		id: session.id,
		date: session.date,
		status: 'planned',
		phase: phaseOnDate(season, session.date),
		sport: session.sport,
		...(session.loadMethod ? { loadMethod: session.loadMethod } : {}),
		workoutId: session.workoutId,
		minutes: session.minutes,
		intensity: session.intensity,
		estimatedTss: session.estimatedTss,
		appliedRules: session.appliedRules
	};
}

/** Seven-day plan week a date falls in, counted from the season's start. */
export const goalWeekIndex = (season: PhaseSeason, date: string): number =>
	Math.floor(calendarDayDiff(season.startDate, date) / 7);

/** Assemble one stored week; its totals and ramp always follow from its sessions and target. */
export function goalPlanWeek(input: {
	/** The unique name of the week. */
	id: string;
	/** Its number, counted from 0. */
	index: number;
	/** The first day and the goal of the plan. */
	season: PhaseSeason;
	/** What the week should hold; missing when unknown. */
	target: TrajectoryWeekTarget | undefined;
	/** The minutes of the week before; null in the first week. */
	previousTarget: number | null;
	/** Its sessions. */
	sessions: readonly PlannedSession[];
}): PlanWeek {
	const { season, target, previousTarget } = input;
	const startDate = addDaysToCalendarDay(season.startDate, input.index * 7);
	const lastSlotDay = addDaysToCalendarDay(season.goal.date, -1);
	const lastWeekDay = addDaysToCalendarDay(startDate, 6);
	const endDate = lastWeekDay < lastSlotDay ? lastWeekDay : lastSlotDay;
	const sessions = [...input.sessions].sort((a, b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1
	);
	// Withheld and missed sessions stay in the week but are no longer scheduled.
	const scheduled = sessions.filter(
		(session) => session.status === 'planned' || session.status === 'completed'
	);
	const targetMinutes = target?.target.weeklyMinutes ?? 0;
	return {
		id: input.id,
		startDate,
		endDate,
		phase: phaseOnWeek(season, startDate, endDate),
		targetMinutes,
		scheduledMinutes: scheduled.reduce((sum, session) => sum + session.minutes, 0),
		targetTss: null,
		scheduledTss: scheduled.every((session) => session.estimatedTss !== null)
			? scheduled.reduce((sum, session) => sum + session.estimatedTss!, 0)
			: null,
		rampRate:
			previousTarget !== null && previousTarget > 0
				? Math.round(((targetMinutes - previousTarget) / previousTarget) * 1000) / 1000
				: 0,
		sessions,
		appliedRules: target?.appliedRules ?? []
	};
}

/**
 * One PlanWeek per trajectory week, holding that week's prescribed sessions.
 * Weeks without a fitting workout keep their target and stay empty; no session
 * is invented to fill a slot. The preview draws these same weeks, so what the
 * athlete sees is what is saved.
 */
export function goalPlanWeeks(
	input: Pick<GenerateGoalPlanInput, 'id' | 'startDate' | 'goalDate'>,
	result: GoalPlanResult
): readonly PlanWeek[] {
	const season = goalSeason(input.startDate, input.goalDate);
	const sessions = result.sessions.map((session) => toPlannedSession(session, season));
	const weeks: PlanWeek[] = [];
	for (const [index, target] of result.weeklyTargets.entries())
		weeks.push(
			goalPlanWeek({
				id: `${input.id}:week:${index + 1}`,
				index,
				season,
				target,
				previousTarget: weeks.at(-1)?.targetMinutes ?? null,
				sessions: sessions.filter((session) => goalWeekIndex(season, session.date) === index)
			})
		);
	return weeks;
}
