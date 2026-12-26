// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the planner the athlete's real training of the last weeks.
 */

import { getSport, sportId, type LoadStrategy, type SportId } from '$lib/shared-kernel/sports';
import type { GeneratePlanInput, PlanningEvidence } from '../dto';
import { method } from '../../domain/services/sport-load';

/**
 * Select the history entry for one sport, preferring the load method the request
 * already declared. A sport recorded only with other methods still reports its
 * real history; the planner decides what that method can support.
 */
export function planningEvidenceFor(
	history: readonly PlanningEvidence[],
	sport: ReturnType<typeof sportId>,
	loadMethod: ReturnType<typeof method>
): PlanningEvidence | null {
	const sameSport = history.filter((entry) => sportId(entry.sport) === sport);
	return sameSport.find((entry) => method(entry) === loadMethod) ?? sameSport[0] ?? null;
}

/** The registry's own load method for a sport, or none when the sport is unknown. */
function defaultMethod(sport: SportId): LoadStrategy {
	const descriptor = getSport(sport);
	return descriptor.ok ? descriptor.value.load : 'none';
}

/**
 * Replace a generation request's placeholder evidence with the athlete's current
 * saved history, one entry per sport in its availability. The primary evidence
 * keeps the requested sport when it is scheduled; every other scheduled sport
 * gets its own history in `sportEvidence`. A sport without saved history keeps
 * its declared placeholder, or a missing one, so absent history stays missing
 * instead of being zeroed, invented or borrowed from another sport.
 */
export function withPlanningEvidence(
	input: GeneratePlanInput,
	history: readonly PlanningEvidence[]
): GeneratePlanInput {
	const declared = [input.evidence, ...(input.sportEvidence ?? [])];
	/** The earlier training of one sport; an empty start when there is none. */
	const resolve = (sport: SportId): PlanningEvidence => {
		const placeholder = declared.find((item) => sportId(item.sport) === sport) ?? {
			sport,
			loadMethod: defaultMethod(sport),
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		};
		return planningEvidenceFor(history, sport, method(placeholder)) ?? placeholder;
	};
	const sports = [...new Set(input.availability.map((day) => sportId(day.sport)))];
	const requested = sportId(input.evidence.sport);
	const primary = sports.includes(requested) || !sports.length ? requested : sports[0]!;
	const evidence = resolve(primary);
	const sportEvidence = sports.filter((sport) => sport !== primary).map(resolve);
	if (evidence === input.evidence && !sportEvidence.length && !input.sportEvidence) return input;
	const { sportEvidence: _previous, ...rest } = input;
	void _previous;
	return { ...rest, evidence, ...(sportEvidence.length && { sportEvidence }) };
}
