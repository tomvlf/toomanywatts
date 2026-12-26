// SPDX-License-Identifier: Apache-2.0
/**
 * @file Takes back a change the chat suggested.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { Plan, PlanAdaptedAuditEntry, PlannedSession } from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import { rebuildWeeks } from '../../domain/services/athlete-change';
import { planDay } from '../../domain/services/plan-day';
import { workoutIdsOf, type RevisionUndo } from './RevisePlan';
import '../../domain/events';

/** Whether two sessions are on the same day with the same workout and state. */
const same = (a: PlannedSession, b: PlannedSession) =>
	a.date === b.date && a.workoutId === b.workoutId && a.status === b.status;

/**
 * Take back one accepted AI revision. Only the sessions it changed go back, and only while they
 * still stand as it left them: what the coach or the athlete did afterwards is never lost. It
 * appends a new revision with its own audit entry, like every other write.
 */
export const UndoRevision =
	(repo: PlanRepository, clock: Clock, bus: EventBus) =>
	async (undo: RevisionUndo): Promise<Result<Readonly<{ planRevision: number }>>> => {
		const read = await repo.get(undo.planId);
		if (!read.ok) return err(`Cannot load your plan: ${read.error}`);
		if (!read.value) return err('Your plan was not found.');
		const plan = read.value;
		const at = clock.now();
		const today = planDay(plan, at);
		if (!today.ok) return err(`Cannot change your plan: ${today.error}`);
		const all = plan.weeks.flatMap((week) => week.sessions);
		const untouched = undo.after.every((left) => {
			const now = all.find((session) => session.id === left.id);
			return now !== undefined && same(now, left);
		});
		if (!undo.before.length || !untouched)
			return err('Your plan has changed since. Change it in the Calendar.');
		if (undo.before.some((session) => session.date < today.value)) return err('That day is over.');

		const before = new Map(undo.before.map((session) => [session.id, session]));
		const weeks = rebuildWeeks(
			plan,
			all.map((session) => before.get(session.id) ?? session)
		);
		const revision = plan.revision + 1;
		const updated: Plan = { ...plan, revision, weeks, workoutIds: workoutIdsOf(weeks) };
		const rule = {
			id: 'athlete-undo',
			explanation: `The athlete took back the change ${undo.auditId}.`
		};
		const audit: PlanAdaptedAuditEntry = {
			id: `${plan.id}:athlete:${revision}`,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: revision,
			missedSessionIds: [],
			changedSessionIds: undo.before.map((session) => session.id),
			explanation: `${rule.id}: ${rule.explanation}`,
			confidence: plan.confidence,
			appliedRules: [rule],
			unavailableRules: [],
			changes: undo.before.map((session) => `${session.date}: ${session.workoutId} put back.`)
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
		return ok({ planRevision: revision });
	};
