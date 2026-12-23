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
	GoalTemplate
} from '../../domain/goal-model';
import type { GoalPlanResult } from '../../domain/services/goal-season-planner';
import {
	phaseOnDate,
	phaseOnWeek,
	type PhaseSeason
} from '../../domain/services/phase-policy';

/** The record a goal-based generation saves atomically: plan plus audit. */
export type GoalPlanRecord = Readonly<{
	plan: Plan;
	audit: PlanGeneratedAuditEntry;
}>;

/**
 * Build the plan record and its audit from the planner result.
 * `evidence` describes the goal sport's own history, supplied by the caller;
 * `generatedAt` is the single clock reading of this generation.
 */
export function buildGoalPlanRecord(
	input: GenerateGoalPlanInput & { template: GoalTemplate },
	result: GoalPlanResult,
	assessment: GoalAssessment,
	evidence: PlanningEvidence,
	generatedAt: number
): GoalPlanRecord {
	const season = goalSeason(input);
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
		goalTemplateId: input.template.id,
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
 * The phase-policy season of the stored plan. Goal plans are saved with linear
 * periodization and priority B, and the policy derives every week and session
 * phase from its distance to the goal day.
 */
const goalSeason = (
	input: Pick<GenerateGoalPlanInput, 'startDate' | 'goalDate'>
): PhaseSeason => ({
	startDate: input.startDate,
	goal: { date: input.goalDate, priority: 'B' },
	periodization: 'linear'
});

/**
 * One PlanWeek per trajectory week, holding that week's prescribed sessions.
 * Weeks without a fitting workout keep their target and stay empty; no session
 * is invented to fill a slot. The preview draws these same weeks, so what the
 * athlete sees is what is saved.
 */
export function goalPlanWeeks(
	input: Pick<GenerateGoalPlanInput, 'id' | 'startDate' | 'goalDate' | 'timeZone'>,
	result: GoalPlanResult
): readonly PlanWeek[] {
	const season = goalSeason(input);
	const sessionsByWeek = new Map<number, PlannedSession[]>();
	for (const session of result.sessions) {
		const weekIndex = Math.floor(
			calendarDayDiff(input.startDate, session.date, input.timeZone) / 7
		);
		const planned: PlannedSession = {
			id: session.id,
			date: session.date,
			status: 'planned',
			phase: phaseOnDate(season, session.date),
			sport: session.sport,
			workoutId: session.workoutId,
			minutes: session.minutes,
			intensity: session.intensity,
			estimatedTss: session.estimatedTss,
			appliedRules: session.appliedRules
		};
		const bucket = sessionsByWeek.get(weekIndex);
		if (bucket) bucket.push(planned);
		else sessionsByWeek.set(weekIndex, [planned]);
	}

	const lastSlotDay = addDaysToCalendarDay(input.goalDate, -1, input.timeZone);
	const weekCount = Math.max(
		result.weeklyTargets.length,
		...[-1, ...sessionsByWeek.keys()].map((index) => index + 1)
	);
	const weeks: PlanWeek[] = [];
	let previousTarget: number | null = null;
	for (let index = 0; index < weekCount; index++) {
		const target = result.weeklyTargets[index];
		const weekStart = target?.weekStart ?? addDaysToCalendarDay(input.startDate, index * 7, input.timeZone);
		const endDate = [addDaysToCalendarDay(weekStart, 6, input.timeZone), lastSlotDay].sort()[0]!;
		const sessions = (sessionsByWeek.get(index) ?? []).sort((a, b) =>
			a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1
		);
		const targetMinutes = target?.target.weeklyMinutes ?? 0;
		const scheduledMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
		const scheduledTss =
			sessions.length === 0
				? 0
				: sessions.every((session) => session.estimatedTss !== null)
					? sessions.reduce((sum, session) => sum + session.estimatedTss!, 0)
					: null;
		const rampRate =
			previousTarget !== null && previousTarget > 0
				? Math.round(((targetMinutes - previousTarget) / previousTarget) * 1000) / 10
				: 0;
		previousTarget = targetMinutes;
		weeks.push({
			id: `${input.id}:week:${index + 1}`,
			startDate: weekStart,
			endDate,
			phase: phaseOnWeek(season, weekStart, endDate, input.timeZone),
			targetMinutes,
			scheduledMinutes,
			targetTss: null,
			scheduledTss,
			rampRate,
			sessions,
			appliedRules: target?.appliedRules ?? []
		});
	}
	return weeks;
}
