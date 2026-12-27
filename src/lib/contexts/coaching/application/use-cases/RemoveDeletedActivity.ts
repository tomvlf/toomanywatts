// SPDX-License-Identifier: Apache-2.0
/** @file Reopens plan sessions whose completed activity was deleted. */
import type { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Plan, PlanAdaptedAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import '../../domain/events';

/** The unique event and human-readable reason behind an automatic plan change. */
export type DeletedActivityTrigger = Readonly<{ id: ID; explanation: string }>;

/** Reopen completed sessions and invalidate their reviews in one audited revision. */
export function RemoveDeletedActivity(repo: PlanRepository, clock: Clock, bus: EventBus) {
	return async (
		planId: ID,
		recordingId: ID,
		trigger: DeletedActivityTrigger
	): Promise<Result<boolean>> => {
		if (!trigger.id.trim() || !trigger.explanation.trim())
			return err('Activity deletion needs a trigger ID and explanation.');
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load plan ${planId}: ${read.error}`);
		if (!read.value) return err(`Plan ${planId} was not found.`);
		const auditRead = await repo.listAudit(planId);
		if (!auditRead.ok) return err(`Cannot read the plan's reviews: ${auditRead.error}`);
		const plan = read.value;
		const completed = plan.weeks
			.flatMap((week) => week.sessions)
			.filter((session) => session.completedBy?.recordingId === recordingId);
		const reviews = auditRead.value.filter(
			(entry) => entry.kind === 'session-reviewed' && entry.recordingId === recordingId
		);
		if (!completed.length && !reviews.length) return ok(false);
		const changed = new Set(completed.map((session) => session.id));
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const updated: Plan = {
			...plan,
			revision: plan.revision + 1,
			weeks: plan.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session) => {
					if (!changed.has(session.id)) return session;
					const open = { ...session, status: 'planned' as const };
					delete open.completedBy;
					delete open.missedBy;
					return open;
				})
			}))
		};
		const rule = {
			id: 'activity-deleted',
			explanation: `Activity ${recordingId} was deleted; its sessions are open again and its reviews no longer count.`
		};
		const audit: PlanAdaptedAuditEntry = {
			kind: 'plan-adapted',
			id: `${planId}:activity-deleted:${trigger.id}`,
			planId,
			at,
			explanation: `${trigger.explanation} ${rule.id}: ${rule.explanation}`,
			confidence: plan.confidence,
			appliedRules: [rule],
			fromRevision: plan.revision,
			toRevision: updated.revision,
			missedSessionIds: [],
			changedSessionIds: [...changed],
			invalidatedReviewIds: reviews.map((entry) => entry.id),
			unavailableRules: []
		};
		const saved = await repo.saveAdapted(updated, audit, plan.revision);
		if (!saved.ok) return err(`Cannot save the plan: ${saved.error}`);
		if (saved.value)
			bus.emit('PlanAdapted', {
				id: audit.id,
				planId,
				revision: updated.revision,
				auditId: audit.id
			});
		return ok(saved.value);
	};
}
