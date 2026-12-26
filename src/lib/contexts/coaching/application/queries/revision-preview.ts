// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows a change the chat suggests before anything is saved.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { AppliedRule } from '../../domain/model';
import type { Clock, DoneActivityReader, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import { applyAdvisorChanges, type AdvisorChange } from '../../domain/services/advisor-change';
import { planDay } from '../../domain/services/plan-day';
import {
	buildPlanCalendar,
	mondayOf,
	type PlanCalendarSession,
	type PlanCalendarWeek
} from './plan-calendar';

/** One session the change touches: where it stands now and where it would stand. */
export type RevisedSession = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** Where it is now. */
	from: Readonly<{ date: string; session: PlanCalendarSession }>;
	/** Where it would be. */
	to: Readonly<{ date: string; session: PlanCalendarSession }>;
}>;

/** What an AI revision would do, week by week. Nothing is saved. */
export type RevisionPreview = Readonly<{
	/** The saved plan it was drawn on; a save against another revision is refused. */
	revision: number;
	/** The weeks the change touches, in order: now, and if the athlete says yes. */
	weeks: readonly Readonly<{ before: PlanCalendarWeek; after: PlanCalendarWeek }>[];
	/** The sessions that would change. */
	sessions: readonly RevisedSession[];
	/** Coach rules the change goes past. */
	overridden: readonly AppliedRule[];
}>;

/** The advisor's request, without the audit source a save needs. */
export type RevisionRequest = Readonly<{
	/** The plan. */
	planId: ID;
	/** Refuse when the plan is not this revision any more; without it, the plan as it is now. */
	expectedRevision?: number;
	/** The changes. */
	changes: readonly AdvisorChange[];
}>;

/** Show a revision before the athlete decides: the same rule as the save, and no write. */
export const PreviewRevision =
	(repo: PlanRepository, catalog: WorkoutCatalog, activities: DoneActivityReader, clock: Clock) =>
	async (input: RevisionRequest): Promise<Result<RevisionPreview>> => {
		const read = await repo.get(input.planId);
		if (!read.ok) return err(`Cannot load your plan: ${read.error}`);
		if (!read.value) return err(`Plan ${input.planId} was not found.`);
		const plan = read.value;
		if (input.expectedRevision !== undefined && plan.revision !== input.expectedRevision)
			return err('The plan changed since it was read; read it again before revising.');
		const today = planDay(plan, clock.now());
		if (!today.ok) return err(`Cannot revise the plan: ${today.error}`);
		const [references, done] = await Promise.all([catalog.list(), activities.list()]);
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		if (!done.ok) return err(`Cannot read your saved activities: ${done.error}`);
		const changed = applyAdvisorChanges(plan, input.changes, today.value, references.value, '');
		if (!changed.ok) return changed;

		const first = plan.weeks[0]!.startDate;
		const last = plan.weeks.at(-1)!.endDate;
		/** Lays the weeks of a plan out as a calendar. */
		const lay = (weeks: typeof plan.weeks) =>
			buildPlanCalendar({ ...plan, weeks }, done.value, first, last, today.value);
		const before = lay(plan.weeks);
		const after = lay(changed.value.weeks);
		/** Finds the day on which a session stands. */
		const place = (weeks: readonly PlanCalendarWeek[], id: ID) => {
			for (const day of weeks.flatMap((week) => week.days)) {
				const session = day.sessions.find((item) => item.id === id);
				if (session) return { date: day.date, session };
			}
			return null;
		};
		const sessions = changed.value.changedSessionIds.flatMap((id) => {
			const from = place(before, id);
			const to = place(after, id);
			return from && to ? [{ id, from, to }] : [];
		});
		const touched = new Set(
			sessions.flatMap(({ from, to }) => [mondayOf(from.date), mondayOf(to.date)])
		);
		return ok({
			revision: plan.revision,
			weeks: before.flatMap((week, index) =>
				touched.has(week.start) ? [{ before: week, after: after[index]! }] : []
			),
			sessions,
			overridden: changed.value.overridden
		});
	};
