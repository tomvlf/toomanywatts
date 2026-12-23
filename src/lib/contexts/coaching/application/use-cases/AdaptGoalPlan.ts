// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import {
	addDaysToCalendarDay,
	calendarDayDiff,
	epochToCalendarDay,
	validateTimeZone
} from '$lib/shared-kernel/calendar-core';
import type { ClockPort } from '$lib/shared-kernel/types';
import type { GoalHistoryReader, GoalWorkoutCatalog } from '../../domain/goal-ports';
import type { PlanRepository } from '../../domain/ports';
import type { GoalPlannedSession } from '../../domain/goal-model';
import type {
	Plan,
	PlanAdaptedAuditEntry,
	PlanWeek,
	PlannedSession
} from '../../domain/model';
import { getGoalTemplate } from '../../domain/services/goal-templates';
import {
	assessGoal,
	demonstratedFromHistory,
	requiredFromTemplate
} from '../../domain/services/goal-assessment';
import { planGoalTaper, taperTargets } from '../../domain/services/goal-taper';
import { computeTrajectory, projectCapacity } from '../../domain/services/goal-trajectory';
import {
	phaseOnDate,
	phaseOnWeek,
	type PhaseSeason
} from '../../domain/services/phase-policy';
import type { GoalPlanRunner } from './GoalPlan';
import '../../domain/events';

/** Replan the remaining weeks of a goal-directed plan from updated history. */
export type AdaptGoalPlanInput = Readonly<{
	planId: ID;
	/** Sessions explicitly confirmed as missed; absence of a recording is not confirmation. */
	missedSessionIds?: readonly ID[];
}>;

/** The audit identity of one adaptation request. */
export type AdaptGoalAudit = Readonly<{ id: ID; explanation: string }>;

/** The plan revision after adaptation and its audit; null means the plan already matched. */
export type AdaptGoalPlanResult = Readonly<{
	planRevision: number;
	audit: PlanAdaptedAuditEntry;
}>;

/** The synchronous planner, loaded on demand so the browser UI thread never parses it. */
const synchronousGoalPlan: GoalPlanRunner = async (input) =>
	(await import('../../domain/services/goal-season-planner')).generateGoalPlan(input);

/** Map one prescribed goal session to the plan's stored session shape. */
function toPlannedSession(session: GoalPlannedSession, season: PhaseSeason): PlannedSession {
	return {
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
}

/**
 * Adapt a goal-directed plan: re-run the pure goal planner for the remaining slots
 * from the athlete's updated 56-day history, preserve every past session, and save
 * one new revision with an atomic adaptation audit. When the fresh prescription
 * matches the saved future sessions exactly, nothing is written. Past sessions are
 * never changed; the goal day itself never receives a session. Sessions dated today
 * or earlier are kept exactly as saved, so a session completed earlier today is
 * never dropped by a rewrite.
 */
export function AdaptGoalPlan(deps: {
	repo: PlanRepository;
	history: GoalHistoryReader;
	catalog: GoalWorkoutCatalog;
	clock: ClockPort;
	bus: EventBus;
	runPlan?: GoalPlanRunner;
}) {
	return async (
		input: AdaptGoalPlanInput,
		audit: AdaptGoalAudit
	): Promise<Result<AdaptGoalPlanResult | null>> => {
		if (!input.planId.trim()) return err('Plan ID is required.');
		if (!audit.id.trim() || !audit.explanation.trim())
			return err('Goal adaptation needs an audit ID and explanation.');
		const at = deps.clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot adapt goal plan: clock must supply a valid timestamp.');
		try {
			return await adaptSaved(input, audit, at);
		} catch (error) {
			return err(
				`Goal plan adaptation failed: ${error instanceof Error ? error.message : String(error)}`
			);
		}
	};

	/**
	 * The adaptation itself, wrapped by the use case's Result boundary so a
	 * planner or calendar failure returns err instead of rejecting.
	 */
	async function adaptSaved(
		input: AdaptGoalPlanInput,
		audit: AdaptGoalAudit,
		at: number
	): Promise<Result<AdaptGoalPlanResult | null>> {
		const planResult = await deps.repo.get(input.planId);
		if (!planResult.ok) return err(`Cannot load plan for goal adaptation: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${input.planId} was not found.`);
		const plan = planResult.value;
		if (plan.planningMode !== 'goal-directed')
			return err(`Plan ${input.planId} is not goal-directed; use the legacy adaptation use cases.`);
		if (!plan.goalRequirements || !plan.goalDays)
			return err(`Plan ${input.planId} has no goal requirements or days; cannot adapt.`);
		const template = getGoalTemplate(plan.goalTemplateId ?? '');
		if (!template.ok) return err(`Cannot adapt goal plan: ${template.error}`);

		// The phase-policy season of the saved plan; the policy derives every
		// rebuilt week and session phase from its distance to the goal day.
		const season: PhaseSeason = {
			startDate: plan.startDate,
			goal: { date: plan.goal.date, priority: plan.goal.priority },
			periodization: plan.periodization
		};

		const existing = await deps.repo.listAudit(plan.id);
		if (!existing.ok) return err(`Cannot load plan audit: ${existing.error}`);
		const previous = existing.value.find(
			(entry): entry is PlanAdaptedAuditEntry =>
				entry.kind === 'plan-adapted' && entry.id === audit.id
		);
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous });

		// A plan restored from an older backup can carry a blank or invalid
		// timezone; reject it explicitly instead of letting the calendar
		// arithmetic throw (epochToCalendarDay rejects blank zones).
		const timeZone = plan.timeZone ?? 'UTC';
		const zone = validateTimeZone(timeZone);
		if (!zone.ok) return err(`Cannot adapt goal plan: ${zone.error}`);
		const today = epochToCalendarDay(at, zone.timeZone);
		if (calendarDayDiff(today, plan.goal.date, timeZone) <= 0) return ok(null);

		const historyResult = await deps.history.get(timeZone, today);
		if (!historyResult.ok) return err(`Cannot read goal history: ${historyResult.error}`);
		const catalogResult = await deps.catalog.list();
		if (!catalogResult.ok) return err(`Cannot read the workout catalog: ${catalogResult.error}`);
		const demonstrated = demonstratedFromHistory(
			historyResult.value,
			plan.goalRequirements.sport
		);
		const required = requiredFromTemplate(template.value);
		const runPlan = deps.runPlan ?? synchronousGoalPlan;
		const planned = await runPlan({
			goal: plan.goalRequirements,
			days: plan.goalDays,
			startDay: today,
			goalDay: plan.goal.date,
			timeZone,
			demonstrated,
			required,
			workouts: catalogResult.value,
			stages: template.value.stages,
			season
		});
		if (!planned.ok) return err(`Cannot adapt goal plan: ${planned.error}`);
		const result = planned.value;

		const prescribed = result.sessions.map((session) => toPlannedSession(session, season));
		const savedSessions = plan.weeks.flatMap((week) => week.sessions);
		// Only sessions after today are regenerated. Every saved session dated
		// today or earlier — including one completed earlier today — is kept
		// exactly as saved, so a same-day review survives the rewrite.
		const future = prescribed.filter((session) => session.date > today);
		const savedFuture = savedSessions.filter((session) => session.date > today);
		const signature = (sessions: readonly PlannedSession[]) =>
			sessions
				.map((s) => `${s.date}|${s.sport}|${s.workoutId ?? ''}|${s.minutes}|${s.intensity}`)
				.sort();
		if (JSON.stringify(signature(savedFuture)) === JSON.stringify(signature(future)))
			return ok(null);

		// Rebuild weeks anchored at the plan's original start date. Weeks entirely
		// before today stay saved; today's week keeps its saved sessions dated
		// today or earlier and gains the new future ones; later weeks come from
		// the fresh prescription.
		const todayWeekIndex = Math.floor(calendarDayDiff(plan.startDate, today, timeZone) / 7);
		const lastSlotDay = addDaysToCalendarDay(plan.goal.date, -1, timeZone);
		const weekOf = (date: string) =>
			Math.floor(calendarDayDiff(plan.startDate, date, timeZone) / 7);
		const weekCount = Math.max(
			plan.weeks.length,
			todayWeekIndex + result.weeklyTargets.length,
			...[-1, ...future.map((session) => weekOf(session.date))].map((index) => index + 1)
		);
		// The planner counts its weeks from today; the saved weeks keep the plan's own
		// boundaries, so their targets, and their share of the taper, are read on those.
		const taper = planGoalTaper(plan.goalDays, season, timeZone);
		if (!taper.ok) return err(`Cannot adapt goal plan: ${taper.error}`);
		const trajectory = computeTrajectory(demonstrated, required, today, plan.goal.date, timeZone);
		if (!trajectory.ok) return err(`Cannot adapt goal plan: ${trajectory.error}`);
		const targets = taperTargets(
			Array.from({ length: weekCount - todayWeekIndex }, (_, index) => ({
				...trajectory.value[Math.min(index, trajectory.value.length - 1)]!,
				weekStart: addDaysToCalendarDay(plan.startDate, (todayWeekIndex + index) * 7, timeZone)
			})),
			taper.value
		);
		const weeks: PlanWeek[] = [];
		let previousTarget: number | null = null;
		for (let index = 0; index < weekCount; index++) {
			const savedWeek = plan.weeks[index];
			if (index < todayWeekIndex && savedWeek) {
				weeks.push(savedWeek);
				previousTarget = savedWeek.targetMinutes;
				continue;
			}
			const weekStart = addDaysToCalendarDay(plan.startDate, index * 7, timeZone);
			const target = targets[index - todayWeekIndex];
			const sessions = [
				...(index === todayWeekIndex
					? savedSessions.filter((session) => session.date <= today && weekOf(session.date) === index)
					: []),
				...future.filter((session) => weekOf(session.date) === index)
			].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1));
			const targetMinutes = target?.target.weeklyMinutes ?? savedWeek?.targetMinutes ?? 0;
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
			const endDate = [addDaysToCalendarDay(weekStart, 6, timeZone), lastSlotDay].sort()[0]!;
			weeks.push({
				id: savedWeek?.id ?? `${plan.id}:week:${index + 1}`,
				startDate: weekStart,
				endDate,
				phase: phaseOnWeek(season, weekStart, endDate, timeZone),
				targetMinutes,
				scheduledMinutes,
				targetTss: null,
				scheduledTss,
				rampRate,
				sessions,
				appliedRules: target?.appliedRules ?? savedWeek?.appliedRules ?? []
			});
		}

		const activeWeeks = historyResult.value.reduce((max, entry) => Math.max(max, entry.activeWeeks), 0);
		const assessment = assessGoal(
			required,
			demonstrated,
			projectCapacity(demonstrated, required, 1.0),
			activeWeeks,
			[
				{
					id: 'goal-template-match',
					explanation: `Template '${template.value.name}' v${template.value.version} reapplied during adaptation.`
				}
			]
		);
		const updated: Plan = {
			...plan,
			revision: plan.revision + 1,
			weeks,
			workoutIds: [
				...new Set(
					weeks.flatMap((week) =>
						week.sessions.flatMap((session) => (session.workoutId ? [session.workoutId] : []))
					)
				)
			].sort(),
			appliedRules: result.appliedRules,
			confidence: assessment.confidence,
			goalAssessment: assessment
		};
		const auditEntry: PlanAdaptedAuditEntry = {
			id: audit.id,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: updated.revision,
			missedSessionIds: [...(input.missedSessionIds ?? [])].sort(),
			changedSessionIds: future.map((session) => session.id),
			unavailableRules: result.emptySlots.map((empty) => empty.rule),
			confidence: updated.confidence,
			explanation: audit.explanation,
			appliedRules: result.appliedRules,
			changes: result.sessions
				.filter((session) => session.date > today)
				.map((session) => `${session.date}: ${session.role}, ${session.minutes} min`)
		};
		const saved = await deps.repo.saveAdapted(updated, auditEntry, plan.revision);
		if (!saved.ok) return err(`Cannot save goal adaptation: ${saved.error}`);
		if (saved.value) {
			deps.bus.emit('PlanAdapted', {
				id: auditEntry.id,
				planId: plan.id,
				revision: updated.revision,
				auditId: auditEntry.id
			});
		}
		return ok({ planRevision: updated.revision, audit: auditEntry });
	}
}
