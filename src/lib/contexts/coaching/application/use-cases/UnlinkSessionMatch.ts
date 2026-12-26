// SPDX-License-Identifier: Apache-2.0
/**
 * @file Undoes a wrong pairing of an activity and a planned session.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { Plan, PlanAdaptedAuditEntry } from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import '../../domain/events';

/**
 * Undo a same-day pairing the athlete says is wrong: the session is open again and the pair
 * is remembered, so the coach never pairs them again. A cockpit link is not undone here.
 * Saved with an adaptation audit entry (rule `match-undone`) at the expected revision.
 */
export function UnlinkSessionMatch(repo: PlanRepository, clock: Clock, bus: EventBus) {
	return async (planId: ID, plannedSessionId: ID): Promise<Result<Plan>> => {
		const read = await repo.get(planId);
		if (!read.ok) return err(`Cannot load plan ${planId}: ${read.error}`);
		if (!read.value) return err(`Plan ${planId} was not found.`);
		const plan = read.value;
		const session = plan.weeks
			.flatMap((week) => week.sessions)
			.find((item) => item.id === plannedSessionId);
		if (!session) return err(`Planned session ${plannedSessionId} is not in this plan.`);
		if (session.status !== 'completed' || session.completedBy?.match !== 'same-day')
			return err('Only a session the coach paired by day can be unlinked.');
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const { recordingId } = session.completedBy;
		const updated: Plan = {
			...plan,
			revision: plan.revision + 1,
			rejectedMatches: [...(plan.rejectedMatches ?? []), { plannedSessionId, recordingId }],
			weeks: plan.weeks.map((week) =>
				week.sessions.includes(session)
					? {
							...week,
							sessions: week.sessions.map((item) => {
								if (item !== session) return item;
								const open = { ...item, status: 'planned' as const };
								delete open.completedBy;
								return open;
							})
						}
					: week
			)
		};
		const rule = {
			id: 'match-undone',
			explanation: `The athlete said activity ${recordingId} was not planned session ${plannedSessionId}; the session is open again and the pair is never matched again.`
		};
		const audit: PlanAdaptedAuditEntry = {
			kind: 'plan-adapted',
			id: `${planId}:unlink:${plannedSessionId}:${recordingId}`,
			planId,
			at,
			explanation: `${rule.id}: ${rule.explanation}`,
			confidence: plan.confidence,
			appliedRules: [rule],
			fromRevision: plan.revision,
			toRevision: updated.revision,
			missedSessionIds: [],
			changedSessionIds: [plannedSessionId],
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
		return ok(updated);
	};
}
