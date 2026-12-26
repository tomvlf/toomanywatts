// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names the coach's rules that a change goes against, so the athlete knows.
 */

import { sportId } from '$lib/shared-kernel/sports';
import type { AppliedRule, Plan, PlannedSession, PlanWeek } from '../model';
import { daysBetween } from './dates';
import { TAPER_HARD_FREE_DAYS } from './phase-policy';
import { sessionSpikeLimit } from './session-spike';
import { evidenceFor, weekLoads } from './sport-load';

/** A rule with the reason why it is named. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
/** Whether a session was done or is still to come. */
const active = (session: PlannedSession) =>
	session.status === 'planned' || session.status === 'completed';

/**
 * The coach rules an AI revision goes past. AGENTS.md constraint 8 lets the advisor
 * override them, but every override must be named in the audit. Only a change that adds
 * work is an override: an easier or shorter session never breaks a rule here.
 */
export function overriddenRules(
	before: Plan,
	weeks: readonly PlanWeek[],
	changedIds: readonly string[]
): readonly AppliedRule[] {
	const found: AppliedRule[] = [];
	const saved = new Map(
		before.weeks.flatMap((week) => week.sessions).map((session) => [session.id, session])
	);
	const sessions = weeks.flatMap((week) => week.sessions).filter(active);
	for (const id of changedIds) {
		const old = saved.get(id);
		const next = sessions.find((session) => session.id === id);
		if (!next) continue;
		const hard = next.intensity === 'hard';
		// A session that was not there before is all new work.
		const harder = hard && old?.intensity !== 'hard';
		const longer = next.minutes > (old?.minutes ?? 0);
		if (harder || longer)
			for (const eased of old?.appliedRules ?? [])
				if (eased.id.startsWith('guardrail-'))
					found.push({ id: eased.id, explanation: `${next.date}: ${eased.explanation}` });
		const otherHard = sessions.filter((item) => item.id !== id && item.intensity === 'hard');
		if (hard && otherHard.some((item) => Math.abs(daysBetween(item.date, next.date)) < 2))
			found.push(
				rule('hard-spacing', `${next.date}: another hard session is less than two days away.`)
			);
		if (
			hard &&
			next.phase === 'taper' &&
			(daysBetween(next.date, before.goal.date) <= TAPER_HARD_FREE_DAYS ||
				otherHard.some((item) => item.phase === 'taper'))
		)
			found.push(
				rule(
					'taper-integrity',
					`${next.date}: the taper already has its hard session, or the goal is too close for one.`
				)
			);
		if (hard && next.phase === 'recovery')
			found.push(rule('recovery-week', `${next.date}: a hard session in a recovery week.`));
		const sport = sportId(next.sport);
		const reference = Math.max(
			evidenceFor(before, sport)?.longestSessionMinutes ?? 60,
			...sessions
				.filter((item) => {
					const age = daysBetween(item.date, next.date);
					return item.id !== id && sportId(item.sport) === sport && age >= 0 && age <= 30;
				})
				.map((item) => item.minutes)
		);
		if (longer && next.minutes > Math.floor(reference * sessionSpikeLimit(sport)))
			found.push(
				rule(
					'session-spike-cap',
					`${next.date}: ${next.minutes} minutes is more than 10% over the longest recent session (${reference} minutes).`
				)
			);
	}
	for (const [index, week] of weeks.entries()) {
		const old = before.weeks[index]!;
		const loads = weekLoads(week);
		const oldLoads = weekLoads(old);
		const overLoad = loads.some((load) => {
			const was = oldLoads.find((item) => item.sport === load.sport)?.scheduledTss ?? null;
			return (
				load.targetTss !== null &&
				load.scheduledTss !== null &&
				load.scheduledTss > load.targetTss &&
				(was === null || load.scheduledTss > was)
			);
		});
		const overTime =
			week.scheduledMinutes > week.targetMinutes && week.scheduledMinutes > old.scheduledMinutes;
		if (overLoad || overTime) {
			found.push(
				rule(
					'ramp-rate',
					`Week of ${week.startDate}: more is scheduled than the week's target allows.`
				)
			);
			const cut = week.appliedRules.find(({ id }) => id === 'guardrail-weekly-load-reduction');
			if (cut) found.push(cut);
		}
	}
	return found;
}
