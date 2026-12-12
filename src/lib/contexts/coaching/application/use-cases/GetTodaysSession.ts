import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { AppliedRule, CoachDecision, CoachDecisionAuditEntry, Plan } from '../../domain/model';
import type { Clock, PlanRepository } from '../../domain/ports';
import { dateTimestamp, daysBetween } from '../../domain/services/dates';
import '../../domain/events';

const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });

function decide(plan: Plan, at: number): CoachDecision {
	const date = new Date(at).toISOString().slice(0, 10);
	const evidenceAge =
		plan.evidence.asOf !== null && dateTimestamp(plan.evidence.asOf) !== null
			? daysBetween(plan.evidence.asOf, date)
			: null;
	const scheduled = plan.weeks
		.flatMap((week) => week.sessions)
		.filter((session) => session.date === date && session.status === 'planned')
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const reconciled = plan.weeks
		.flatMap((week) => week.sessions)
		.filter((session) => session.date === date && session.status !== 'planned');
	const supportedEvidence =
		plan.evidence.sufficiency === 'supported' &&
		plan.evidence.ftpWatts !== null &&
		plan.evidence.recentWeeklyMinutes !== null &&
		plan.evidence.recentWeeklyMinutes > 0 &&
		evidenceAge !== null &&
		evidenceAge >= 0 &&
		evidenceAge <= 7;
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
				'Recent training evidence is missing, stale or insufficient, or FTP is unavailable; confidence is low and hard work is not recommended.'
			)
		);
	}
	if (unsafeHardSession) {
		appliedRules.push(
			rule(
				'conservative-session',
				session
					? 'A planned hard session was withheld because recent evidence or FTP is unavailable; an already-planned easy session is shown instead.'
					: 'A planned hard session was withheld because recent evidence or FTP is unavailable; no replacement workout was invented.'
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

export const GetTodaysSession =
	(repo: PlanRepository, clock: Clock, bus: EventBus) =>
	async (planId: ID): Promise<Result<CoachDecision>> => {
		const planResult = await repo.get(planId);
		if (!planResult.ok) return err(`Cannot load plan: ${planResult.error}`);
		if (!planResult.value) return err(`Plan ${planId} was not found.`);

		const at = clock.now();
		if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
			return err('Cannot make today decision: clock must supply a valid timestamp.');

		const decision = decide(planResult.value, at);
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
