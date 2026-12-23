// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { sportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { epochToCalendarDay, validateTimeZone } from '$lib/shared-kernel/calendar-core';
import type { AppliedRule, CoachDecision, CoachDecisionAuditEntry, Plan } from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import { comparable, evidenceFor, supportedOn } from '../../domain/services/sport-load';
import '../../domain/events';

/** Pair a decision reason with the stable identifier shared by the UI and audit. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });

/**
 * Choose from today's outstanding sessions without editing the plan. Goal plans
 * store the athlete's local days (dateFrame 'local'), so the day is derived in
 * the plan's timezone; legacy plans without a date frame keep UTC day labels.
 * The caller validates the timestamp and the plan's timezone. Session ID breaks
 * ties independently of storage order; reconciled sessions can explain rest but
 * cannot be reused.
 */
function decide(plan: Plan, at: number, registry?: SportRegistry): CoachDecision {
	const date =
		plan.dateFrame === 'local'
			? epochToCalendarDay(at, plan.timeZone ?? 'UTC')
			: new Date(at).toISOString().slice(0, 10);
	const scheduled = plan.weeks
		.flatMap((week) => week.sessions)
		.filter((session) => session.date === date && session.status === 'planned')
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const reconciled = plan.weeks
		.flatMap((week) => week.sessions)
		.filter((session) => session.date === date && session.status !== 'planned');
	// Recheck freshness at recommendation time. One unsupported sport rules out
	// all hard options today; on a rest day the primary history informs confidence.
	const supportedEvidence = scheduled.length
		? scheduled.every((session) => {
				const evidence = evidenceFor(plan, sportId(session.sport));
				return evidence && comparable(session, evidence) && supportedOn(evidence, date, registry);
			})
		: supportedOn(plan.evidence, date, registry);
	const unsafeHardSession = scheduled.some(
		(session) => session.intensity === 'hard' && !supportedEvidence
	);
	const session = unsafeHardSession
		? (scheduled.find((item) => item.intensity === 'easy') ?? null)
		: (scheduled[0] ?? null);
	const appliedRules: AppliedRule[] = [];

	if (!supportedEvidence) {
		appliedRules.push(
			rule(
				'missing-or-limited-evidence',
				'Recent training evidence is missing, stale or insufficient, or sport-specific calibration is unavailable; confidence is low and hard work is not recommended.'
			)
		);
	}
	if (unsafeHardSession) {
		appliedRules.push(
			rule(
				'conservative-session',
				session
					? 'A planned hard session was withheld because recent sport-specific evidence is unavailable; an already-planned easy session is shown instead.'
					: 'A planned hard session was withheld because recent sport-specific evidence is unavailable; no replacement workout was invented.'
			)
		);
	}
	if (session) {
		appliedRules.push(
			rule(
				'planned-session',
				`Today's recommendation is the planned ${session.intensity} workout ${session.workoutId} (${session.minutes} minutes).`
			),
			...session.appliedRules
		);
	} else if (scheduled.length > 0) {
		appliedRules.push(
			rule(
				'conservative-rest',
				'No safe planned session is available for today; the coach does not substitute an unplanned workout.'
			)
		);
	} else if (reconciled.length > 0) {
		appliedRules.push(
			rule(
				'reconciled-session',
				"Today's planned session is already recorded, marked missed or withheld; the coach does not add replacement work."
			)
		);
	} else {
		appliedRules.push(
			rule(
				'no-session-planned',
				'No workout is scheduled for today; do not make up missed work or add an unplanned session.'
			)
		);
	}

	const confidence = supportedEvidence ? plan.confidence : 'low';
	// A changed plan merits a new decision even on the same calendar date.
	const id = `${plan.id}:decision:${plan.revision}:${date}`;
	return {
		id,
		planId: plan.id,
		date,
		at,
		session,
		explanation: appliedRules.map((item) => `${item.id}: ${item.explanation}`).join('\n'),
		confidence,
		appliedRules
	};
}

/**
 * Bind the overview's daily recommendation reader. Missing plans, bad clocks
 * and audit failures are errors, not rest days. Only a newly stored decision
 * triggers an event, including when several readers ask concurrently.
 */
export const GetTodaysSession =
	(repo: PlanRepository, clock: Clock, bus: EventBus, registry?: SportRegistry) =>
	async (planId: ID): Promise<Result<CoachDecision>> => {
		const planResult = await repo.get(planId);
		if (!planResult.ok) return err(`Cannot load plan: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${planId} was not found.`);

		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot make today decision: clock must supply a valid timestamp.');

		const plan = planResult.value;
		if (plan.dateFrame === 'local') {
			// A goal plan restored from an older backup can carry a blank or
			// invalid timezone; reject it instead of letting the calendar
			// arithmetic throw.
			const zone = validateTimeZone(plan.timeZone ?? 'UTC');
			if (!zone.ok) return err(`Cannot make today decision: ${zone.error}`);
		}

		const decision = decide(plan, at, registry);
		const audit: CoachDecisionAuditEntry = {
			id: decision.id,
			planId: decision.planId,
			at: decision.at,
			kind: 'coach-decision-made',
			explanation: decision.explanation,
			confidence: decision.confidence,
			appliedRules: decision.appliedRules
		};
		const saved = await repo.recordDecision(audit);
		if (!saved.ok) return err(`Cannot record coach decision: ${saved.error}`);
		if (saved.value) {
			bus.emit('CoachDecisionMade', {
				id: decision.id,
				planId: decision.planId,
				revision: planResult.value.revision,
				date: decision.date,
				auditId: audit.id
			});
		}
		return ok(decision);
	};
