// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives a saved plan the newest facts about the athlete's training.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId } from '$lib/shared-kernel/sports';
import type {
	AppliedRule,
	Plan,
	PlanAdaptedAuditEntry,
	PlanningEvidence
} from '../../domain/model';
import type { Clock, PlanningHistoryReader, PlanRepository } from '../../domain/ports';
import { method } from '../../domain/services/sport-load';
import { planningEvidenceFor } from '../queries/planning-history';
import '../../domain/events';

/** What prompted the reread: a saved review, a threshold change or newly analyzed activities. */
export type EvidenceRefreshTrigger = Readonly<{ id: ID; explanation: string }>;

/** The plan revision after the refresh, and the audit entry when the evidence changed. */
export type RefreshPlanEvidenceResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** Null when the saved evidence already matched Analysis and nothing was written. */
	audit: PlanAdaptedAuditEntry | null;
}>;

/** The facts that are compared. */
const FIELDS = [
	'sport',
	'loadMethod',
	'calibrated',
	'asOf',
	'sufficiency',
	'ftpWatts',
	'thresholdPaceSeconds',
	'thresholdPaceSource',
	'recentWeeklyMinutes',
	'recentWeeklyTss',
	'longestSessionMinutes',
	'acuteTss',
	'chronicTss'
] as const satisfies readonly (keyof PlanningEvidence)[];

/** Whether two sets of facts are the same. */
const same = (a: PlanningEvidence, b: PlanningEvidence) =>
	FIELDS.every((field) => a[field] === b[field]);

/** A value in words, or "--" when unknown. */
const show = (value: number | string | null) => (value === null ? '--' : String(value));

/** Describe one replaced snapshot with the values that gate hard work. */
function describe(before: PlanningEvidence, after: PlanningEvidence): string {
	return (
		`${sportId(after.sport)} ${method(after)} evidence dated ${show(after.asOf)} ` +
		`(was ${show(before.asOf)}): ${after.sufficiency}, ` +
		`${show(after.recentWeeklyMinutes)} min/week, FTP ${show(after.ftpWatts)} W.`
	);
}

/**
 * Bind the command that rereads Analysis's planning history into a saved plan.
 * Only the stored evidence snapshots change; sessions, targets, phases and
 * confidence stay as generated. A sport absent from the history keeps its old
 * snapshot, which ages out through the daily freshness check rather than being
 * zeroed. The new revision and its audit are saved together against the revision
 * read; replays of a trigger, unchanged evidence and failures publish nothing.
 */
export const RefreshPlanEvidence =
	(repo: PlanRepository, history: PlanningHistoryReader, clock: Clock, bus: EventBus) =>
	async (
		planId: ID,
		trigger: EvidenceRefreshTrigger
	): Promise<Result<RefreshPlanEvidenceResult>> => {
		if (!planId.trim()) return err('Plan ID is required.');
		if (!trigger.id.trim() || !trigger.explanation.trim())
			return err('An evidence refresh needs a trigger ID and explanation.');
		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot refresh plan evidence: clock must supply a valid timestamp.');
		const auditId = `${planId}:evidence:${encodeURIComponent(trigger.id)}`;

		const planResult = await repo.get(planId);
		if (!planResult.ok) return err(`Cannot load plan for evidence refresh: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${planId} was not found.`);
		const plan = planResult.value;
		if (plan.planningMode === 'goal-directed')
			return err('RefreshPlanEvidence does not apply to goal-directed plans; use AdaptGoalPlan.');
		const existingAudit = await repo.listAudit(planId);
		if (!existingAudit.ok)
			return err(`Cannot load plan audit for evidence refresh: ${existingAudit.error}`);
		const previous = existingAudit.value.find(
			(entry): entry is PlanAdaptedAuditEntry =>
				entry.kind === 'plan-adapted' && entry.id === auditId
		);
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous });

		const read = await history.get();
		if (!read.ok) return err(`Cannot read training history: ${read.error}`);

		const changes: string[] = [];
		/** The newest numbers about earlier training; notes what changed. */
		const refresh = (stored: PlanningEvidence): PlanningEvidence => {
			const current = planningEvidenceFor(read.value, sportId(stored.sport), method(stored));
			if (!current || same(stored, current)) return stored;
			changes.push(describe(stored, current));
			return { ...current };
		};
		const evidence = refresh(plan.evidence);
		const sportEvidence = plan.sportEvidence?.map(refresh);
		if (!changes.length) return ok({ planRevision: plan.revision, audit: null });

		const refreshed: Plan = {
			...plan,
			revision: plan.revision + 1,
			evidence,
			...(sportEvidence && { sportEvidence })
		};
		const appliedRules: AppliedRule[] = [
			{
				id: 'evidence-refreshed',
				explanation: `${trigger.explanation} Coach reread saved training history; sessions and targets are unchanged. ${changes.join(' ')}`
			}
		];
		const audit: PlanAdaptedAuditEntry = {
			id: auditId,
			planId,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: refreshed.revision,
			missedSessionIds: [],
			changedSessionIds: [],
			explanation: appliedRules.map((rule) => `${rule.id}: ${rule.explanation}`).join('\n'),
			confidence: plan.confidence,
			appliedRules,
			unavailableRules: []
		};
		const saved = await repo.saveAdapted(refreshed, audit, plan.revision);
		if (!saved.ok) return err(`Cannot save refreshed plan evidence: ${saved.error}`);
		// A concurrent replay may have stored this audit after the lookup above.
		if (saved.value)
			bus.emit('PlanEvidenceRefreshed', {
				id: audit.id,
				planId,
				revision: refreshed.revision,
				auditId: audit.id
			});
		return ok({ planRevision: refreshed.revision, audit });
	};
