// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adjusts the plan after sessions were missed.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { PlanAdaptedAuditEntry } from '../../domain/model';
import type {
	AdaptationEvidenceReader,
	Clock,
	PlanRepository,
	WorkoutCatalog
} from '../../domain/ports';
import { adaptPlan } from '../../domain/services/adaptive';
import { dateTimestamp } from '../../domain/services/dates';
import { guardrailEvidenceFrom } from '../../domain/services/guardrails';
import { planCalendar } from '../../domain/services/plan-day';
import '../../domain/events';

/** Which sessions of which plan the athlete confirmed as missed. */
export type AdaptAfterMissedSessionsInput = Readonly<{
	/** The plan. */
	planId: ID;
	/** IDs explicitly confirmed as missed; absence of a recording is not confirmation. */
	missedSessionIds: readonly ID[];
	/** Sessions the coach found missed under the recording-coverage statement, never typed by the athlete. */
	inferredMissedSessionIds?: readonly ID[];
}>;

/**
 * An automatic recheck: a saved review ID, or new athlete evidence such as a
 * wellness check-in. Neither may confirm misses.
 */
export type AdaptationTrigger = ID | Readonly<{ evidenceId: ID; explanation: string }>;

/** The plan revision after the adaptation, and the audit entry that explains it. */
export type AdaptAfterMissedSessionsResult = Readonly<{
	/** The new version of the plan. */
	planRevision: number;
	/** The entry that explains the change. */
	audit: PlanAdaptedAuditEntry;
}>;

/**
 * Bind the command that reconciles confirmed misses against Analysis evidence.
 * Saved review audits cannot be contradicted by a miss confirmation. Save the
 * schedule and reasons against the revision read; failed reads, invalid
 * evidence and conflicting writes must not publish PlanAdapted.
 */
export const AdaptAfterMissedSessions =
	(
		repo: PlanRepository,
		evidenceReader: AdaptationEvidenceReader,
		catalog: WorkoutCatalog,
		clock: Clock,
		bus: EventBus
	) =>
	async (
		input: AdaptAfterMissedSessionsInput,
		trigger?: AdaptationTrigger
	): Promise<Result<AdaptAfterMissedSessionsResult>> => {
		if (!input.planId.trim()) return err('Plan ID is required.');
		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot adapt plan: clock must supply a valid timestamp.');
		const date = new Date(at).toISOString().slice(0, 10);
		const missedSessionIds = [...new Set(input.missedSessionIds)].sort();
		if (missedSessionIds.length !== input.missedSessionIds.length)
			return err('Confirmed missed session IDs must be unique.');
		if (typeof trigger === 'object' && (!trigger.evidenceId.trim() || !trigger.explanation.trim()))
			return err('Automatic evidence checks need an ID and explanation.');
		if (trigger !== undefined && missedSessionIds.length)
			return err('Automatic adaptation cannot confirm missed sessions.');
		// ID order is immaterial. Including the exact clock reading lets a later
		// request on the same day evaluate new evidence rather than replay this audit.
		const requestId =
			trigger === undefined
				? `${input.planId}:adaptation:${date}:${
						missedSessionIds.map((id) => encodeURIComponent(id)).join('.') || 'none'
					}:${at}`
				: typeof trigger === 'string'
					? `${input.planId}:adaptation:review:${encodeURIComponent(trigger)}`
					: `${input.planId}:adaptation:evidence:${encodeURIComponent(trigger.evidenceId)}`;

		const planResult = await repo.get(input.planId);
		if (!planResult.ok) return err(`Cannot load plan for adaptation: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${input.planId} was not found.`);
		if (planResult.value.planningMode === 'goal-directed')
			return err(
				'AdaptAfterMissedSessions does not apply to goal-directed plans; use AdaptGoalPlan.'
			);
		const existingAudit = await repo.listAudit(input.planId);
		if (!existingAudit.ok)
			return err(`Cannot load plan audit for adaptation: ${existingAudit.error}`);
		const previous = existingAudit.value.find(
			(entry): entry is PlanAdaptedAuditEntry =>
				entry.kind === 'plan-adapted' && entry.id === requestId
		);
		if (previous) return ok({ planRevision: previous.toRevision, audit: previous });
		// A persisted review is stronger evidence than a later missed-session claim.
		const reviewedSessionIds = new Set(
			existingAudit.value.flatMap((entry) =>
				entry.kind === 'session-reviewed' ? [entry.plannedSessionId] : []
			)
		);
		const contradictorySession = missedSessionIds.find((id) => reviewedSessionIds.has(id));
		if (contradictorySession)
			return err(
				`Session ${contradictorySession} already has a saved review and cannot be marked missed.`
			);

		// Monotony needs fourteen complete UTC days; today's checks also need the partial day.
		// Inferred misses are re-validated against their grace windows, which can reach
		// further back, so the read extends to the oldest inferred session.
		const calendar = planCalendar({}, at);
		if (!calendar.ok) return calendar;
		let evidenceFrom = guardrailEvidenceFrom(planResult.value, calendar.value);
		for (const id of input.inferredMissedSessionIds ?? []) {
			const session = planResult.value.weeks
				.flatMap((week) => week.sessions)
				.find((item) => item.id === id);
			const start = session ? dateTimestamp(session.date) : null;
			if (start !== null && start < evidenceFrom) evidenceFrom = start;
		}
		const evidence = await evidenceReader.get(evidenceFrom, at);
		if (!evidence.ok) return err(`Cannot read adaptation evidence: ${evidence.error}`);
		const workouts = await catalog.list();
		if (!workouts.ok)
			return err(`Cannot load workout references for adaptation: ${workouts.error}`);

		const adapted = adaptPlan({
			plan: planResult.value,
			at,
			confirmedMissedSessionIds: missedSessionIds,
			inferredMissedSessionIds: input.inferredMissedSessionIds ?? [],
			evidence: evidence.value,
			workouts: workouts.value
		});
		if (!adapted.ok) return adapted;

		// An unevaluated guardrail lowers audit confidence even if other checks could act.
		const appliedRules =
			trigger === undefined
				? adapted.value.appliedRules
				: [
						typeof trigger === 'string'
							? {
									id: 'automatic-session-review',
									explanation: `Coach checked the plan after saved session review ${trigger}. No missed sessions were confirmed.`
								}
							: {
									id: 'automatic-evidence-check',
									explanation: `${trigger.explanation} No missed sessions were confirmed.`
								},
						...adapted.value.appliedRules
					];
		const audit: PlanAdaptedAuditEntry = {
			id: requestId,
			planId: input.planId,
			at,
			kind: 'plan-adapted',
			fromRevision: planResult.value.revision,
			toRevision: adapted.value.plan.revision,
			missedSessionIds: adapted.value.missedSessionIds,
			changedSessionIds: adapted.value.changedSessionIds,
			explanation: [
				...appliedRules.map((item) => `${item.id}: ${item.explanation}`),
				...adapted.value.unavailableRules.map(
					(item) => `${item.id}: Not evaluated. ${item.explanation}`
				)
			].join('\n'),
			confidence: adapted.value.unavailableRules.length ? 'low' : planResult.value.confidence,
			appliedRules,
			unavailableRules: adapted.value.unavailableRules
		};
		const saved = await repo.saveAdapted(adapted.value.plan, audit, planResult.value.revision);
		if (!saved.ok) return err(`Cannot save adapted plan and audit: ${saved.error}`);
		// A concurrent replay may have written this audit after the initial lookup.
		if (saved.value) {
			bus.emit('PlanAdapted', {
				id: audit.id,
				planId: input.planId,
				revision: audit.toRevision,
				auditId: audit.id
			});
		}
		return ok({ planRevision: adapted.value.plan.revision, audit });
	};
