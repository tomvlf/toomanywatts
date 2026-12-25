// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { Plan, PlanAdaptedAuditEntry, PlannedSession } from '../../domain/model';
import type { Clock, PlanRepository, WorkoutCatalog } from '../../domain/ports';
import { recalculateWeek } from '../../domain/services/adaptive';
import { overriddenRules } from '../../domain/services/advisor-overrides';
import { planDay } from '../../domain/services/plan-day';
import '../../domain/events';

/** One substitution the advisor asks for: a planned session takes a different catalog workout. */
export type ReviseChange = Readonly<{ sessionId: ID; workoutId: ID }>;

/**
 * What the AI advisor may ask Coaching to change. Only planned sessions can be revised;
 * completed, missed and withheld rows keep their history. Workout metadata comes from the
 * catalog port, never from the model, so a revision cannot invent load or duration.
 */
export type RevisePlanInput = Readonly<{
	planId: ID;
	/** The revision the advisor read; a newer saved revision refuses the write. */
	expectedRevision: number;
	changes: readonly ReviseChange[];
	/** The model's own words for why, saved into the audit. */
	reason: string;
	source: Readonly<{ kind: 'ai'; model: string; toolCallId: string }>;
}>;

export type RevisePlanResult = Readonly<{
	planRevision: number;
	audit: PlanAdaptedAuditEntry;
}>;

/** At most this many substitutions in one revision, so one tool call cannot rewrite a season. */
export const MAX_REVISE_CHANGES = 10;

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
		if (!input.changes.length) return err('A revision needs at least one change.');
		if (input.changes.length > MAX_REVISE_CHANGES)
			return err(`At most ${MAX_REVISE_CHANGES} changes per revision.`);
		if (!input.reason.trim()) return err('A revision needs a reason.');
		if (!input.source.model.trim() || !input.source.toolCallId.trim())
			return err('An AI revision needs its model and tool call.');
		const sessionIds = input.changes.map((change) => change.sessionId);
		if (new Set(sessionIds).size !== sessionIds.length)
			return err('One session can appear only once per revision.');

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
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous });

		if (plan.revision !== input.expectedRevision)
			return err('The plan changed since it was read; read it again before revising.');

		const today = planDay(plan, at);
		if (!today.ok) return err(`Cannot revise the plan: ${today.error}`);

		const references = await catalog.list();
		if (!references.ok) return err(`Cannot load workout references: ${references.error}`);
		const byId = new Map(references.value.map((reference) => [reference.id, reference]));

		const weeks = plan.weeks.map((week) => ({ ...week, sessions: [...week.sessions] }));
		const touchedWeeks = new Set<number>();
		const changedSessionIds: ID[] = [];
		const lines: string[] = [];
		for (const change of input.changes) {
			let located = false;
			for (const [weekIndex, week] of weeks.entries()) {
				const index = week.sessions.findIndex((session) => session.id === change.sessionId);
				if (index < 0) continue;
				located = true;
				touchedWeeks.add(weekIndex);
				const session = week.sessions[index];
				if (session.status !== 'planned')
					return err(
						`Session ${session.id} is ${session.status}; only planned sessions can be revised.`
					);
				if (session.date < today.value)
					return err(`Session ${session.id} is in the past; only today and later can be revised.`);
				if (session.workoutId === change.workoutId)
					return err(`Session ${session.id} already uses workout ${change.workoutId}.`);
				const reference = byId.get(change.workoutId);
				if (!reference) return err(`Workout ${change.workoutId} is not in the catalog.`);
				const swapped: PlannedSession = {
					...session,
					workoutId: reference.id,
					minutes: reference.minutes,
					intensity: reference.intensity,
					estimatedTss: reference.estimatedTss,
					sport: reference.sport,
					loadMethod: reference.loadMethod,
					appliedRules: [
						...session.appliedRules,
						{
							id: 'ai-revision',
							explanation: `${input.reason} (model ${input.source.model})`
						}
					]
				};
				week.sessions[index] = swapped;
				changedSessionIds.push(session.id);
				lines.push(
					`${session.date}: ${session.workoutId} became ${reference.id} (${reference.intensity}, ${reference.minutes} min).`
				);
				break;
			}
			if (!located) return err(`Session ${change.sessionId} was not found in plan ${plan.id}.`);
		}

		const revisedWeeks = weeks.map((week, index) =>
			touchedWeeks.has(index) ? recalculateWeek(week, week.sessions) : week
		);
		const rule = {
			id: 'ai-revision',
			explanation: `${input.reason} (model ${input.source.model}, tool ${input.source.toolCallId})`
		};
		const revised: Plan = {
			...plan,
			revision: plan.revision + 1,
			weeks: revisedWeeks,
			workoutIds: [
				...new Set(revisedWeeks.flatMap((week) => week.sessions.map((s) => s.workoutId)))
			].sort(),
			appliedRules: [...plan.appliedRules, rule]
		};
		const overridden = overriddenRules(plan, revisedWeeks, changedSessionIds);
		const audit: PlanAdaptedAuditEntry = {
			id: auditId,
			planId: plan.id,
			at,
			kind: 'plan-adapted',
			fromRevision: plan.revision,
			toRevision: revised.revision,
			missedSessionIds: [],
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
		return ok({ planRevision: revised.revision, audit });
	};
