// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a change the athlete makes in the calendar.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { AppliedRule, Plan, PlanAdaptedAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import {
	applyAthleteChange,
	type AthleteChange,
	type AthleteChangeResult
} from '../../domain/services/athlete-change';
import { planDay } from '../../domain/services/plan-day';
import '../../domain/events';

// The UI imports application only, so the change type is re-exported here.
export type { AthleteChange } from '../../domain/services/athlete-change';

/**
 * A change as the calendar sends it. An add carries no session ID: the composition root
 * makes it (`${planId}:athlete:${crypto.randomUUID()}`), so two pages never choose one.
 */
export type HandChange =
	/** Move, skip, put back or remove a session. */
	| Exclude<AthleteChange, Readonly<{ kind: 'add' }>>
	/** Add a workout to a day. */
	| Readonly<{ kind: 'add'; workoutId: ID; date: string }>;

/** What was saved, and the change that takes it back. */
export type ChangePlanByHandResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** The session that changed places, when there was one. */
	swappedWith: AthleteChangeResult['swappedWith'];
	/** The coach's rules this change goes against. */
	overridden: readonly AppliedRule[];
	/** The change that takes it back. */
	undo: AthleteChange;
}>;

/**
 * Save one change the athlete makes on the calendar: move (or swap), skip, put back, add or
 * remove a workout. It reads the newest revision, appends the next one with an audit entry,
 * and names the coach rules the change goes past. Undo is an ordinary change too.
 */
export const ChangePlanByHand =
	(repo: PlanRepository, catalog: WorkoutCatalog, clock: Clock, bus: EventBus) =>
	async (planId: ID, change: AthleteChange): Promise<Result<ChangePlanByHandResult>> => {
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load your plan: ${read.error}`);
		if (!read.value) return err('Your plan was not found.');
		const plan = read.value;
		const at = clock.now();
		const today = planDay(plan, at);
		if (!today.ok) return err(`Cannot change your plan: ${today.error}`);
		let workout = null;
		if (change.kind === 'add') {
			const references = await catalog.list();
			if (!references.ok) return err(`Cannot load the workouts: ${references.error}`);
			workout = references.value.find((item) => item.id === change.workoutId) ?? null;
		}
		const changed = applyAthleteChange(plan, change, today.value, workout);
		if (!changed.ok) return changed;
		const { weeks, changedSessionIds, lines, overridden, undo, swappedWith } = changed.value;
		const revision = plan.revision + 1;
		const updated: Plan = {
			...plan,
			revision,
			weeks,
			workoutIds: [
				...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))
			].sort()
		};
		const rule = {
			id: 'athlete-change',
			explanation: `The athlete changed the plan on the calendar. ${lines.join(' ')}`
		};
		const audit: PlanAdaptedAuditEntry = {
			id: `${plan.id}:athlete:${revision}`,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: revision,
			missedSessionIds: change.kind === 'skip' ? [change.sessionId] : [],
			changedSessionIds,
			explanation: [
				`${rule.id}: ${rule.explanation}`,
				...overridden.map((item) => `Goes past ${item.id}: ${item.explanation}`)
			].join('\n'),
			confidence: plan.confidence,
			appliedRules: [rule],
			unavailableRules: [],
			changes: lines,
			overriddenRules: overridden
		};
		const saved = await repo.saveAdapted(updated, audit, plan.revision);
		if (!saved.ok) return err(`Cannot save your plan: ${saved.error}`);
		if (saved.value)
			bus.emit('PlanRevised', {
				id: audit.id,
				planId: plan.id,
				revision,
				auditId: audit.id,
				source: 'athlete'
			});
		return ok({ planRevision: revision, swappedWith, overridden, undo });
	};
