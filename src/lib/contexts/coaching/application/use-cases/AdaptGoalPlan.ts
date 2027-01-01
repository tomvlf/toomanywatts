// SPDX-License-Identifier: Apache-2.0
/**
 * @file Plans the rest of a goal plan again from the training that was really done.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { calendarDayDiff } from '$lib/shared-kernel/calendar-core';
import type { ClockPort } from '$lib/shared-kernel/types';
import type { GoalHistoryReader, GoalWorkoutCatalog } from '../../domain/goal-ports';
import type { AdaptationEvidenceReader, PlanRepository } from '../../domain/ports';
import type { Plan, PlanAdaptedAuditEntry, PlanWeek, PlannedSession } from '../../domain/model';
import { goalProgress, goalStart } from '../../domain/services/goal-progress';
import { goalTemplateFor } from '../../domain/services/route-goal';
import { chosenByHand, vacatedDays } from '../../domain/services/athlete-change';
import { goalBaseline } from '../../domain/services/goal-assessment';
import type { PhaseSeason } from '../../domain/services/phase-policy';
import { counts } from '../../domain/services/season-progress';
import { adaptPlan, goalLoadAdapted } from '../../domain/services/adaptive';
import { guardrailEvidenceFrom } from '../../domain/services/guardrails';
import { planCalendar } from '../../domain/services/plan-day';
import { goalEvidence, goalPlanWeek, goalWeekIndex, toPlannedSession } from './goal-plan-record';
import type { GoalPlanRunner } from './GoalPlan';
import '../../domain/events';

/** Replan the remaining weeks of a goal-directed plan from updated history. */
export type AdaptGoalPlanInput = Readonly<{
	/** The plan. */
	planId: ID;
}>;

/** The audit identity of one adaptation request. */
export type AdaptGoalAudit = Readonly<{ id: ID; explanation: string }>;

/** The plan revision after adaptation and its audit; null means the plan already matched. */
export type AdaptGoalPlanResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** The entry that explains the change. */
	audit: PlanAdaptedAuditEntry;
}>;

/** The synchronous planner, loaded on demand so the browser UI thread never parses it. */
const synchronousGoalPlan: GoalPlanRunner = async (input) =>
	(await import('../../domain/services/goal-season-planner')).generateGoalPlan(input);

/**
 * Adapt a goal-directed plan: re-run the pure goal planner for the remaining slots
 * from the athlete's updated 56-day history, preserve every past session, and save
 * one new revision with an atomic adaptation audit. Daily load guardrails can also ease
 * the next hard session. When neither the fresh prescription nor daily load changes anything,
 * nothing is written. Past sessions, sessions the AI advisor changed and earlier load reductions
 * are kept; the goal day itself never receives a session. Sessions dated today or earlier are
 * kept exactly as saved, so a session completed earlier today is never dropped by a rewrite.
 */
export function AdaptGoalPlan(deps: {
	/** The plans. */
	repo: PlanRepository;
	/** The training of the last 56 days. */
	history: GoalHistoryReader;
	/** The workouts to choose from. */
	catalog: GoalWorkoutCatalog;
	/** The measured load and wellness evidence for daily guardrails. */
	evidence: AdaptationEvidenceReader;
	/** The current time. */
	clock: ClockPort;
	/** Announces what happened. */
	bus: EventBus;
	/** Runs the planner; the app gives a worker. */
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
		const template = goalTemplateFor(plan);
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
		// timezone; reject it explicitly instead of guessing a calendar day.
		const timeZone = plan.timeZone ?? 'UTC';
		const calendar = planCalendar(plan, at);
		if (!calendar.ok) return err(`Cannot adapt goal plan: ${calendar.error}`);
		const { today } = calendar.value;
		if (calendarDayDiff(today, plan.goal.date) <= 0) return ok(null);

		const historyResult = await deps.history.get(timeZone, today);
		if (!historyResult.ok) return err(`Cannot read goal history: ${historyResult.error}`);
		const catalogResult = await deps.catalog.list();
		if (!catalogResult.ok) return err(`Cannot read the workout catalog: ${catalogResult.error}`);
		const { required, demonstrated, assessment } = goalBaseline(
			template.value,
			historyResult.value,
			plan.goalRequirements.sport,
			[
				{
					id: 'goal-template-match',
					explanation: `Template '${template.value.name}' v${template.value.version} reapplied during adaptation.`
				}
			]
		);
		// Before the first day the plan still starts from what the athlete shows now.
		const started = today >= plan.startDate;
		const runPlan = deps.runPlan ?? synchronousGoalPlan;
		const savedSessions = plan.weeks.flatMap((week) => week.sessions);
		const swimTest = catalogResult.value.find((workout) => workout.planningSlot === 'css-test');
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
			season,
			...(started && { progress: goalProgress(plan, demonstrated, today) }),
			swimTested: savedSessions.some(
				(session) => session.date <= today && session.workoutId === swimTest?.id && counts(session)
			)
		});
		if (!planned.ok) return err(`Cannot adapt goal plan: ${planned.error}`);
		const result = planned.value;

		// Only sessions after today are regenerated. Every saved session dated today or
		// earlier, including one completed earlier today, is kept exactly as saved. So is a
		// later one that is no longer open, that the athlete or the advisor chose, or that
		// daily load already eased; a replan must not turn that reduction back into hard work.
		const kept = savedSessions.filter(
			(session) =>
				session.date <= today ||
				session.status !== 'planned' ||
				chosenByHand(session) ||
				goalLoadAdapted(session)
		);
		const keptIds = new Set(kept.map((session) => session.id));
		const keptDates = new Set([...kept.map((session) => session.date), ...vacatedDays(plan)]);
		const replaceable = savedSessions.filter((session) => !keptIds.has(session.id));
		/** One text for what a session asks; the same text means nothing changed. */
		const signature = (session: PlannedSession) =>
			`${session.date}|${session.sport}|${session.workoutId}|${session.minutes}|${session.intensity}`;
		const unchanged = new Map(replaceable.map((session) => [signature(session), session]));
		// A session whose prescription did not change keeps its saved ID and reasons.
		const future = result.sessions
			.filter((session) => session.date > today && !keptDates.has(session.date))
			.map((session) => toPlannedSession(session, season))
			.map((session) => unchanged.get(signature(session)) ?? session);
		const savedSignatures = new Set(replaceable.map(signature));
		const changed = future.filter((session) => !savedSignatures.has(signature(session)));
		const futureDates = new Set(future.map((session) => session.date));
		const removed = replaceable.filter((session) => !futureDates.has(session.date));
		// Confidence decides whether a hard day carries a warning, so its change is saved too.
		// Daily load is checked below even when the fresh prescription itself is unchanged.
		const prescriptionChanged =
			changed.length > 0 || removed.length > 0 || assessment.confidence !== plan.confidence;

		// Weeks entirely before today stay saved; the current and later weeks take their
		// targets from the fresh prescription, which counts the same plan weeks.
		const sessions = [...kept, ...future];
		const currentWeek = Math.max(0, goalWeekIndex(season, today));
		const weeks: PlanWeek[] = plan.weeks.slice(0, currentWeek);
		for (const [offset, target] of result.weeklyTargets.entries()) {
			const index = currentWeek + offset;
			weeks.push(
				goalPlanWeek({
					id: plan.weeks[index]?.id ?? `${plan.id}:week:${index + 1}`,
					index,
					season,
					target,
					previousTarget: weeks.at(-1)?.targetMinutes ?? null,
					sessions: sessions.filter((session) => goalWeekIndex(season, session.date) === index)
				})
			);
		}

		const updated: Plan = {
			...plan,
			revision: plan.revision + 1,
			evidence: goalEvidence(historyResult.value, plan.goalRequirements.sport, today),
			weeks,
			workoutIds: [
				...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))
			].sort(),
			appliedRules: result.appliedRules,
			confidence: assessment.confidence,
			goalAssessment: assessment,
			goalStart: started ? goalStart(plan) : demonstrated
		};
		const evidenceResult = await deps.evidence.get(
			guardrailEvidenceFrom(updated, calendar.value),
			at
		);
		if (!evidenceResult.ok)
			return err(`Cannot read goal adaptation evidence: ${evidenceResult.error}`);
		const adapted = adaptPlan({
			plan: updated,
			at,
			confirmedMissedSessionIds: [],
			evidence: evidenceResult.value,
			workouts: catalogResult.value
		});
		if (!adapted.ok) return err(`Cannot adapt goal daily load: ${adapted.error}`);
		const loadChanged = adapted.value.plan.revision !== updated.revision;
		if (!prescriptionChanged && !loadChanged) return ok(null);
		// The planner and its daily-load check share one revision and one atomic audit.
		const finalPlan: Plan = {
			...adapted.value.plan,
			revision: plan.revision + 1,
			appliedRules: [...result.appliedRules, ...adapted.value.appliedRules]
		};
		const changedSessionIds = [
			...new Set([
				...changed.map((session) => session.id),
				...removed.map((session) => session.id),
				...adapted.value.changedSessionIds
			])
		].sort();
		const finalSessions = finalPlan.weeks.flatMap((week) => week.sessions);
		const auditEntry: PlanAdaptedAuditEntry = {
			id: audit.id,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: finalPlan.revision,
			missedSessionIds: [],
			changedSessionIds,
			unavailableRules: [
				...result.emptySlots.filter((empty) => empty.date > today).map((empty) => empty.rule),
				...adapted.value.unavailableRules
			],
			confidence: finalPlan.confidence,
			explanation: [
				audit.explanation,
				...adapted.value.appliedRules.map((item) => `${item.id}: ${item.explanation}`)
			].join('\n'),
			appliedRules: finalPlan.appliedRules,
			changes: changedSessionIds
				.map((id) => {
					const before = savedSessions.find((session) => session.id === id);
					const after = finalSessions.find((session) => session.id === id);
					return {
						date: after?.date ?? before?.date ?? today,
						text: after ? `${after.intensity}, ${after.minutes} min` : 'removed'
					};
				})
				.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
				.map(({ date, text }) => `${date}: ${text}`)
		};
		const saved = await deps.repo.saveAdapted(finalPlan, auditEntry, plan.revision);
		if (!saved.ok) return err(`Cannot save goal adaptation: ${saved.error}`);
		if (saved.value) {
			deps.bus.emit('PlanAdapted', {
				id: auditEntry.id,
				planId: plan.id,
				revision: finalPlan.revision,
				auditId: auditEntry.id
			});
		}
		return ok({ planRevision: finalPlan.revision, audit: auditEntry });
	}
}
