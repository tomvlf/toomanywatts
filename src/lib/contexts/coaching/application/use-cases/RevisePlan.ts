// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a change the chat suggested and the athlete accepted.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { Plan, PlanAdaptedAuditEntry, PlannedSession } from '../../domain/model';
import type { Clock, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import {
	applyAdvisorChanges,
	checkAdvisorChanges,
	type AdvisorChange
} from '../../domain/services/advisor-change';
import { planDay } from '../../domain/services/plan-day';
import '../../domain/events';

export { MAX_REVISE_CHANGES } from '../../domain/services/advisor-change';

/** One change the advisor asks for: another workout, another day, or a skip. */
export type ReviseChange = AdvisorChange;

/**
 * What the AI advisor may ask Coaching to change. Only planned sessions can be revised;
 * completed, missed and withheld rows keep their history. Workout metadata comes from the
 * catalog port, never from the model, so a revision cannot invent load or duration.
 */
export type RevisePlanInput = Readonly<{
	/** The plan. */
	planId: ID;
	/** The revision the advisor read; a newer saved revision refuses the write. */
	expectedRevision: number;
	/** The changes. */
	changes: readonly ReviseChange[];
	/** The model's own words for why, saved into the audit. */
	reason: string;
	/** Which model asked for it, and in which call. */
	source: Readonly<{ kind: 'ai'; model: string; toolCallId: string }>;
}>;

/** The changed sessions as they were and as they were saved; the undo needs both. */
export type RevisionUndo = Readonly<{
	/** The plan. */
	planId: ID;
	/** The entry in the coach's record. */
	auditId: ID;
	/** The sessions as they were. */
	before: readonly PlannedSession[];
	/** The sessions as they became. */
	after: readonly PlannedSession[];
}>;

/** What was saved. */
export type RevisePlanResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** The entry that explains the change. */
	audit: PlanAdaptedAuditEntry;
	/** Null for a replayed call: the sessions before it are no longer known. */
	undo: RevisionUndo | null;
}>;

/** The sessions of a plan with these IDs, in plan order. */
const pick = (weeks: Plan['weeks'], ids: readonly ID[]) =>
	weeks.flatMap((week) => week.sessions).filter((session) => ids.includes(session.id));

/** Every workout the weeks use, once and sorted, as a plan stores it. */
export const workoutIdsOf = (weeks: Plan['weeks']): readonly ID[] =>
	[...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))].sort();

/**
 * Revise a saved plan through the AI advisor's bound command port. Every change appends a
 * new revision atomically with its audit entry, which records the model and tool call;
 * in-place overwrites stay forbidden. The audit also names every coach rule the change goes past. A replayed tool call returns the earlier audit
 * instead of writing twice, and a stale expected revision refuses the write.
 */
export const RevisePlan =
	(repo: PlanRepository, catalog: WorkoutCatalog, clock: Clock, bus: EventBus) =>
	async (input: RevisePlanInput): Promise<Result<RevisePlanResult>> => {
		if (!input.planId.trim()) return err('Plan ID is required.');
		if (!Number.isFinite(input.expectedRevision)) return err('Expected revision is required.');
		const valid = checkAdvisorChanges(input.changes);
		if (!valid.ok) return valid;
		if (!input.reason.trim()) return err('A revision needs a reason.');
		if (!input.source.model.trim() || !input.source.toolCallId.trim())
			return err('An AI revision needs its model and tool call.');

		const at = clock.now();
		const planResult = await repo.get(input.planId);
		if (!planResult.ok) return err(`Cannot load plan for revision: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${input.planId} was not found.`);
		const plan = planResult.value;

		// A replayed tool call returns its earlier audit, even after the plan moved on.
		const auditId = `${plan.id}:ai:${encodeURIComponent(input.source.toolCallId)}`;
		const existing = await repo.listAudit(plan.id);
		if (!existing.ok) return err(`Cannot load plan audit for revision: ${existing.error}`);
		const previous = existing.value.find(
			(entry): entry is PlanAdaptedAuditEntry =>
				entry.kind === 'plan-adapted' && entry.id === auditId
		);
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous, undo: null });

		if (plan.revision !== input.expectedRevision)
			return err('The plan changed since it was read; read it again before revising.');

		const today = planDay(plan, at);
		if (!today.ok) return err(`Cannot revise the plan: ${today.error}`);

		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		const changed = applyAdvisorChanges(
			plan,
			input.changes,
			today.value,
			references.value,
			`${input.reason} (model ${input.source.model})`
		);
		if (!changed.ok) return changed;
		const { weeks, changedSessionIds, lines, overridden } = changed.value;

		const rule = {
			id: 'ai-revision',
			explanation: `${input.reason} (model ${input.source.model}, tool ${input.source.toolCallId})`
		};
		const revised: Plan = {
			...plan,
			revision: plan.revision + 1,
			weeks,
			workoutIds: workoutIdsOf(weeks),
			appliedRules: [...plan.appliedRules, rule]
		};
		const audit: PlanAdaptedAuditEntry = {
			id: auditId,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: revised.revision,
			missedSessionIds: input.changes.filter((item) => item.skip).map((item) => item.sessionId),
			changedSessionIds,
			explanation: [
				input.reason,
				...lines,
				...overridden.map((item) => `Overrides ${item.id}: ${item.explanation}`)
			].join('\n'),
			confidence: plan.confidence,
			appliedRules: [rule],
			unavailableRules: [],
			changes: lines,
			source: input.source,
			overriddenRules: overridden
		};
		const saved = await repo.saveAdapted(revised, audit, plan.revision);
		if (!saved.ok) return err(`Cannot save the revised plan: ${saved.error}`);
		// A concurrent replay may have stored this audit after the lookup above.
		if (saved.value)
			bus.emit('PlanRevised', {
				id: audit.id,
				planId: plan.id,
				revision: revised.revision,
				auditId: audit.id,
				source: 'ai'
			});
		return ok({
			planRevision: revised.revision,
			audit,
			undo: {
				planId: plan.id,
				auditId,
				before: pick(plan.weeks, changedSessionIds),
				after: pick(weeks, changedSessionIds)
			}
		});
	};
