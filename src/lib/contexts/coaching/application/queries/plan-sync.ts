// SPDX-License-Identifier: Apache-2.0
/**
 * @file Projects the newest coaching plan into the sync DTO the integrations context sends to
 * Intervals.icu. Every session of every week is carried in date order; which of them actually
 * gets pushed is the integrations side's decision, not this query's.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { defaultSport, type SportId } from '$lib/shared-kernel/sports';
import type { Phase, Periodization, PlannedSession } from '../../domain/model';
import type { PlanRepository } from '../../domain/ports';

/**
 * One planned session in the sync projection. Structurally identical to the integrations-side
 * session type of the same name, so the ACL adapter can map between them.
 */
export type PlanSyncSession = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** The day, YYYY-MM-DD. */
	date: string;
	/** The workout to do, by stable ID. */
	workoutId: ID;
	/** The sport; a session without one means ride. */
	sport: SportId;
	/** Planned minutes. */
	minutes: number;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The phase of the plan. */
	phase: Phase;
	/** The training load it should give; null when unknown, never zero-filled. */
	estimatedTss: number | null;
	/** What became of it; every status is carried, the integrations side filters. */
	status: 'planned' | 'completed' | 'missed' | 'withheld';
}>;

/**
 * The newest plan projected for the Intervals.icu sync. Structurally identical to the
 * integrations-side DTO of the same name; the ACL adapter maps between the two.
 */
export type PlanSyncDto = Readonly<{
	/** The unique name of the plan. */
	id: ID;
	/** Goes up by one with every change. */
	revision: number;
	/** The goal event. */
	goal: Readonly<{ id: ID; name: string; date: string; priority: 'A' | 'B' | 'C' }>;
	/** The first day of the plan, YYYY-MM-DD. */
	startDate: string;
	/** The starting phase. */
	phase: Phase;
	/** How the season builds up. */
	periodization: Periodization;
	/** When the plan was made, in Unix milliseconds. */
	generatedAt: number;
	/** Every session of every week, ordered by date and then by session ID. */
	sessions: readonly PlanSyncSession[];
}>;

/** A session in the sync shape: an absent sport means ride, an unknown load stays null. */
function toSyncSession(session: PlannedSession): PlanSyncSession {
	return {
		id: session.id,
		date: session.date,
		workoutId: session.workoutId,
		sport: session.sport ?? defaultSport,
		minutes: session.minutes,
		intensity: session.intensity,
		phase: session.phase,
		estimatedTss: session.estimatedTss,
		status: session.status
	};
}

/** Order by day, then by session ID, so the list is stable however the weeks were stored. */
function byDateThenId(left: PlanSyncSession, right: PlanSyncSession): number {
	if (left.date !== right.date) return left.date < right.date ? -1 : 1;
	if (left.id === right.id) return 0;
	return left.id < right.id ? -1 : 1;
}

/**
 * The newest plan for the sync, or null when none exists. The sessions of every week are
 * flattened into one date-ordered list with every status kept and no load invented.
 */
export const readPlanForSync =
	(plans: PlanRepository) =>
	async (): Promise<Result<PlanSyncDto | null>> => {
		const latest = await plans.getLatest();
		if (!latest.ok) return err(`Cannot load the latest coaching plan: ${latest.error}`);
		const plan = latest.value;
		if (!plan) return ok(null);
		const sessions = plan.weeks
			.flatMap((week) => week.sessions)
			.map(toSyncSession)
			.sort(byDateThenId);
		return ok({
			id: plan.id,
			revision: plan.revision,
			goal: plan.goal,
			startDate: plan.startDate,
			phase: plan.phase,
			periodization: plan.periodization,
			generatedAt: plan.generatedAt,
			sessions
		});
	};
