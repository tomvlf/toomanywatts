// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reconstructs and saves a plan imported from Intervals.icu on a fresh instance.
 */

import { isValidCalendarDay } from '$lib/shared-kernel/calendar-core';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SportId } from '$lib/shared-kernel/sports';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type {
	AppliedRule,
	GoalEvent,
	Phase,
	Periodization,
	Plan,
	PlanImportedAuditEntry,
	PlanWeek,
	PlannedSession
} from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import { addDays, daysBetween } from '../../domain/services/dates';
import '../../domain/events';

/** The plan header and sessions parsed out of the Intervals.icu marker events of one plan. */
export type ImportPlanInput = Readonly<{
	/** The original plan ID, kept so a later push updates the same remote events. */
	planId: ID;
	/** The plan revision on Intervals.icu. */
	remoteRevision: number;
	/** When the import happened, in Unix milliseconds. */
	importedAt: number;
	/** The goal the plan was made for. */
	goal: GoalEvent;
	/** The first day of the plan. */
	startDate: string;
	/** The starting phase. */
	phase: Phase;
	/** How the season builds up. */
	periodization: Periodization;
	/** When the remote plan was generated, in Unix milliseconds; kept with the input record. */
	generatedAt: number;
	/** The planned sessions, in any order. */
	sessions: readonly {
		/** The original session ID, kept for recording links. */
		id: ID;
		/** The day. */
		date: string;
		/** The workout to do. */
		workoutId: ID;
		/** The sport. */
		sport: SportId;
		/** Planned minutes. */
		minutes: number;
		/** Easy or hard. */
		intensity: 'easy' | 'hard';
		/** The phase of the session. */
		phase: Phase;
		/** The training load it should give; null when unknown. */
		estimatedTss: number | null;
	}[];
}>;

/**
 * Bind the import command. Refuses while any local plan exists, rebuilds the imported plan
 * purely and deterministically, saves it together with its audit entry, then publishes. Answers
 * the plan ID and its local revision (always 1 for an import), so the caller can mark that
 * revision as already present on the remote calendar.
 */
export const ImportPlan =
	(deps: { plans: PlanRepository; clock: Clock; bus: EventBus }) =>
	async (input: ImportPlanInput): Promise<Result<{ planId: ID; revision: number }>> => {
		// Fail fast on an existing plan; saveImported must still reject a concurrent create.
		const latest = await deps.plans.getLatest();
		if (!latest.ok) return err(`Cannot load plans: ${latest.error}`);
		if (latest.value)
			return err('A coaching plan already exists on this device. Reset it before importing.');
		const reconstructed = reconstructPlan(input);
		if (!reconstructed.ok) return reconstructed;
		const plan = reconstructed.value;
		const audit: PlanImportedAuditEntry = {
			// Same id shape as GeneratePlan: plan id, action, first revision.
			id: `${plan.id}:imported:1`,
			planId: plan.id,
			at: input.importedAt,
			kind: 'plan-imported',
			source: 'intervals.icu',
			remoteRevision: input.remoteRevision,
			confidence: 'low',
			explanation: `Plan imported from Intervals.icu (remote revision ${input.remoteRevision}); weekly targets, evidence and availability were not carried over.`,
			appliedRules: [...plan.appliedRules]
		};
		const saved = await deps.plans.saveImported(plan, audit);
		if (!saved.ok) return err(`Cannot save imported plan and audit: ${saved.error}`);
		deps.bus.emit('PlanImported', { planId: plan.id });
		return ok({ planId: plan.id, revision: plan.revision });
	};

/**
 * Rebuild the saved plan from the imported sessions, purely and deterministically: sessions are
 * sorted by date then id and grouped into 7-day microcycles from the plan start, weekly targets
 * are the scheduled sums, and missing facts stay missing (AGENTS.md rule 4).
 */
function reconstructPlan(input: ImportPlanInput): Result<Plan> {
	if (!isValidCalendarDay(input.startDate))
		return err(`Imported plan start date ${input.startDate} is not a calendar day.`);
	if (!Number.isFinite(input.importedAt))
		return err(`Imported plan time ${input.importedAt} is not a timestamp.`);
	for (const session of input.sessions) {
		if (!isValidCalendarDay(session.date))
			return err(`Imported session ${session.id} has the invalid date ${session.date}.`);
		if (session.date < input.startDate)
			return err(
				`Imported session ${session.id} is dated before the plan start ${input.startDate}.`
			);
	}
	const sessions = [...input.sessions].sort(compareSessions);
	const rule = importedRule(input.importedAt);
	// Group the sorted sessions into their 7-day microcycle from the plan start.
	const groups = new Map<number, PlannedSession[]>();
	for (const session of sessions) {
		const planned: PlannedSession = {
			id: session.id,
			date: session.date,
			status: 'planned',
			phase: session.phase,
			workoutId: session.workoutId,
			minutes: session.minutes,
			intensity: session.intensity,
			estimatedTss: session.estimatedTss,
			sport: session.sport,
			appliedRules: [rule]
		};
		const index = Math.floor(daysBetween(input.startDate, session.date) / 7);
		const group = groups.get(index);
		if (group) group.push(planned);
		else groups.set(index, [planned]);
	}
	const indexes = [...groups.keys()].sort((left, right) => left - right);
	const lastIndex = indexes[indexes.length - 1];
	// One week per microcycle that holds sessions; only the last ends at its last session.
	const weeks: PlanWeek[] = indexes.map((index) => {
		const weekSessions = groups.get(index)!;
		const startDate = addDays(input.startDate, index * 7);
		const endDate =
			index === lastIndex ? weekSessions[weekSessions.length - 1].date : addDays(startDate, 6);
		const minutes = weekSessions.reduce((total, session) => total + session.minutes, 0);
		// A week's load is unknown as soon as one of its sessions has no load of its own.
		const tss = weekSessions.every((session) => session.estimatedTss !== null)
			? weekSessions.reduce((total, session) => total + (session.estimatedTss ?? 0), 0)
			: null;
		return {
			id: `imported-week-${startDate}`,
			startDate,
			endDate,
			// The week's phase is its first session's phase; targets were not carried over.
			phase: weekSessions[0].phase,
			targetMinutes: minutes,
			scheduledMinutes: minutes,
			targetTss: tss,
			scheduledTss: tss,
			rampRate: 0,
			sessions: weekSessions,
			appliedRules: [rule]
		};
	});
	// Workout IDs in order of first use across the sorted sessions.
	const workoutIds: ID[] = [];
	const seen = new Set<ID>();
	for (const session of sessions) {
		if (!seen.has(session.workoutId)) {
			seen.add(session.workoutId);
			workoutIds.push(session.workoutId);
		}
	}
	return ok({
		id: input.planId,
		goal: input.goal,
		startDate: input.startDate,
		generatedAt: input.importedAt,
		revision: 1,
		phase: input.phase,
		periodization: input.periodization,
		availability: [],
		polarizationTargets: null,
		evidence: {
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		},
		confidence: 'low',
		weeks,
		workoutIds,
		appliedRules: [rule]
	});
}

/** The applied rule every imported session, week, plan and audit entry carries. */
function importedRule(importedAt: number): AppliedRule {
	return {
		id: 'imported-from-intervals',
		explanation: `Imported from Intervals.icu on ${utcDay(importedAt)}; weekly targets, evidence and availability were not carried over.`
	};
}

/** The UTC calendar day of a Unix-millisecond timestamp, for the rule explanation. */
function utcDay(at: number): string {
	return new Date(at).toISOString().slice(0, 10);
}

/** Order sessions by date, then by ID, so the reconstruction does not depend on input order. */
function compareSessions(
	left: { date: string; id: string },
	right: { date: string; id: string }
): number {
	if (left.date !== right.date) return left.date < right.date ? -1 : 1;
	if (left.id !== right.id) return left.id < right.id ? -1 : 1;
	return 0;
}
