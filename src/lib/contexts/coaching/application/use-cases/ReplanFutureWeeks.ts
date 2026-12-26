// SPDX-License-Identifier: Apache-2.0
/**
 * @file Plans the coming weeks again from the training that was really done.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type {
	AppliedRule,
	GeneratePlanInput,
	Plan,
	PlanAdaptedAuditEntry,
	PlannedSession,
	PlanningEvidence,
	PlanWeek
} from '../../domain/model';
import type {
	Clock,
	PlanningHistoryReader,
	PlanRepository,
	WorkoutCatalog
} from '../../domain/ports';
import type { buildSeasonPlan } from '../../domain/services/season-planner';
import { addDays, dateTimestamp, daysBetween } from '../../domain/services/dates';
import { evidenceFor, method } from '../../domain/services/sport-load';
import { planningEvidenceFor } from '../queries/planning-history';
import '../../domain/events';

/** Keep planning pure while letting browser composition run it off the UI thread. */
type SeasonPlanner = (
	...args: Parameters<typeof buildSeasonPlan>
) => ReturnType<typeof buildSeasonPlan> | Promise<ReturnType<typeof buildSeasonPlan>>;

/** What prompted the recalculation: a saved review, a threshold change or new activities. */
export type ReplanTrigger = Readonly<{ id: ID; explanation: string }>;

/**
 * The plan revision after the replan, the audit entry when weeks changed, and why it was
 * skipped when it did not run.
 */
export type ReplanFutureWeeksResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** Null when nothing was written: no change, or the replan was skipped. */
	audit: PlanAdaptedAuditEntry | null;
	/** Why the plan was left as saved without trying, e.g. no fresh measured volume. */
	skipped: string | null;
}>;

/** A text that is the same for two sessions that ask the same. */
const sessionKey = (session: PlannedSession) =>
	JSON.stringify([
		session.workoutId,
		session.minutes,
		session.intensity,
		session.status,
		session.estimatedTss,
		session.loadMethod ?? null
	]);
/** A text that is the same for two weeks with the same targets. */
const weekKey = (week: PlanWeek) =>
	JSON.stringify([week.targetMinutes, week.targetTss, week.sportLoads ?? null]);
/** A session in words. */
const describeSession = (session: PlannedSession) =>
	`${session.workoutId} (${session.intensity}, ${session.minutes} min)`;

/** Compare saved and recalculated weeks from `from`, ignoring reasons that did not change work. */
function differences(before: Plan, after: Plan, from: string) {
	/** The sessions from the given day on, by id. */
	const future = (plan: Plan) =>
		new Map(
			plan.weeks
				.flatMap((week) => week.sessions)
				.filter((session) => session.date >= from)
				.map((session) => [session.id, session])
		);
	const old = future(before);
	const next = future(after);
	const changedSessionIds: ID[] = [];
	const lines: string[] = [];
	for (const id of [...new Set([...old.keys(), ...next.keys()])].sort()) {
		const a = old.get(id);
		const b = next.get(id);
		if (a && b && sessionKey(a) === sessionKey(b)) continue;
		changedSessionIds.push(id);
		const date = (a ?? b)!.date;
		lines.push(
			!a
				? `${date}: added ${describeSession(b!)}.`
				: !b
					? `${date}: removed ${describeSession(a)}.`
					: `${date}: ${describeSession(a)} became ${describeSession(b)}.`
		);
	}
	for (const week of after.weeks) {
		if (week.endDate < from) continue;
		const saved = before.weeks.find((item) => item.id === week.id);
		if (saved && weekKey(saved) === weekKey(week)) continue;
		lines.push(
			`Week of ${week.startDate}: target ${saved?.targetMinutes ?? '--'} became ${week.targetMinutes} minutes.`
		);
	}
	return { changedSessionIds, lines };
}

/**
 * Bind the command that recalculates a saved plan from tomorrow. Today and
 * earlier, completed and missed sessions, and weeks a guardrail reduced stay
 * as saved. Later weeks are planned again from the athlete's measured recent
 * volume and current calibration with the generation limits, so missed work
 * lowers what follows and extra training raises it within the ramp. Increases
 * are applied automatically and listed in the audit. Without fresh measured
 * volume for every scheduled sport the plan is left unchanged rather than
 * replanned from a guess. Replays of a trigger and unchanged results write nothing.
 */
export const ReplanFutureWeeks =
	(
		repo: PlanRepository,
		history: PlanningHistoryReader,
		catalog: WorkoutCatalog,
		clock: Clock,
		bus: EventBus,
		registry?: SportRegistry,
		planSeason?: SeasonPlanner
	) =>
	async (planId: ID, trigger: ReplanTrigger): Promise<Result<ReplanFutureWeeksResult>> => {
		if (!planId.trim()) return err('Plan ID is required.');
		if (!trigger.id.trim() || !trigger.explanation.trim())
			return err('A replan needs a trigger ID and explanation.');
		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot replan: clock must supply a valid timestamp.');
		const today = new Date(at).toISOString().slice(0, 10);
		const from = addDays(today, 1);
		const auditId = `${planId}:replan:${encodeURIComponent(trigger.id)}`;

		const planResult = await repo.get(planId);
		if (!planResult.ok) return err(`Cannot load plan for replanning: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${planId} was not found.`);
		const plan = planResult.value;
		if (plan.planningMode === 'goal-directed')
			return err('ReplanFutureWeeks does not apply to goal-directed plans; use AdaptGoalPlan.');
		const existingAudit = await repo.listAudit(planId);
		if (!existingAudit.ok)
			return err(`Cannot load plan audit for replanning: ${existingAudit.error}`);
		const previous = existingAudit.value.find(
			(entry): entry is PlanAdaptedAuditEntry =>
				entry.kind === 'plan-adapted' && entry.id === auditId
		);
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous, skipped: null });
		/** The answer when nothing was changed, with the reason. */
		const unchanged = (skipped: string | null) =>
			ok({ planRevision: plan.revision, audit: null, skipped });
		if (from >= plan.goal.date) return unchanged('No training days remain before the goal.');
		if (!plan.availability.length)
			return unchanged('The saved plan has no weekly availability to replan.');

		const read = await history.get();
		if (!read.ok) return err(`Cannot read training history: ${read.error}`);
		/** The newest numbers about earlier training, or the stored ones. */
		const current = (stored: PlanningEvidence): PlanningEvidence => {
			const found = planningEvidenceFor(read.value, sportId(stored.sport), method(stored));
			return found ? { ...found } : stored;
		};
		const evidence = current(plan.evidence);
		const sportEvidence = plan.sportEvidence?.map(current);
		const sources = { evidence, sportEvidence };
		const sports = [...new Set(plan.availability.map((day) => sportId(day.sport)))];
		const unmeasured = sports.filter((sport) => {
			const item = evidenceFor(sources, sport);
			// Same freshness rule as supportedOn: a valid date, not in the future, at
			// most seven days old. An unparseable date must not slip through as fresh
			// (NaN comparisons are always false).
			if (!item?.asOf || dateTimestamp(item.asOf) === null || item.recentWeeklyMinutes === null)
				return true;
			const age = daysBetween(item.asOf, today);
			return age < 0 || age > 7;
		});
		if (unmeasured.length)
			return unchanged(
				`No fresh measured weekly minutes for ${unmeasured.join(', ')}; the saved plan is kept rather than replanned from missing data.`
			);

		// Plans saved before replanning existed stored a tier but no requested limit; their
		// highest weekly target is the most the athlete has been asked for. Plans capped
		// only by their days store neither and need no stand-in.
		const legacyLimit = plan.weeklyMinutes === undefined && plan.volumeTier !== undefined;
		const weeklyMinutes = legacyLimit
			? Math.max(1, ...plan.weeks.map((week) => week.targetMinutes))
			: plan.weeklyMinutes;
		const input: GeneratePlanInput = {
			id: plan.id,
			goal: plan.goal,
			startDate: plan.startDate,
			availability: plan.availability,
			...(weeklyMinutes !== undefined && { weeklyMinutes }),
			...(plan.volumeTier !== undefined && { volumeTier: plan.volumeTier }),
			...(plan.replaces !== undefined && { replaces: plan.replaces }),
			periodization: plan.periodization,
			evidence,
			...(sportEvidence && { sportEvidence }),
			polarizationTargets: plan.polarizationTargets
		};
		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		const planner =
			planSeason ?? (await import('../../domain/services/season-planner')).buildSeasonPlan;
		const result = await planner(input, references.value, at, registry, { plan, from });
		if (!result.ok) return err(`Cannot replan: ${result.error}`);
		const replanned = result.value;
		const { changedSessionIds, lines } = differences(plan, replanned, from);
		if (!lines.length) return unchanged(null);

		const appliedRules: AppliedRule[] = [
			{
				id: 'plan-replanned',
				explanation: `${trigger.explanation} ${lines.join(' ')}`
			},
			...replanned.appliedRules,
			...(legacyLimit
				? [
						{
							id: 'legacy-weekly-limit',
							explanation: `This plan predates a stored weekly limit, so its highest weekly target (${input.weeklyMinutes} minutes) is used.`
						}
					]
				: []),
			...replanned.weeks
				.filter((week) => week.endDate >= from)
				.flatMap((week) => [
					...week.appliedRules,
					...week.sessions
						.filter((session) => changedSessionIds.includes(session.id))
						.flatMap((session) => session.appliedRules)
				])
		];
		const audit: PlanAdaptedAuditEntry = {
			id: auditId,
			planId,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: replanned.revision,
			missedSessionIds: [],
			changedSessionIds,
			explanation: appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`).join('\n'),
			confidence: replanned.confidence,
			appliedRules,
			unavailableRules: [],
			changes: lines
		};
		const saved = await repo.saveAdapted(replanned, audit, plan.revision);
		if (!saved.ok) return err(`Cannot save the replanned plan: ${saved.error}`);
		// A concurrent replay may have stored this audit after the lookup above.
		if (saved.value)
			bus.emit('PlanReplanned', {
				id: audit.id,
				planId,
				revision: replanned.revision,
				auditId: audit.id
			});
		return ok({ planRevision: replanned.revision, audit, skipped: null });
	};
