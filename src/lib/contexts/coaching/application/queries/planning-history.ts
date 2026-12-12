// SPDX-License-Identifier: Apache-2.0
import { sportId } from '$lib/shared-kernel/sports';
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

/**
 * Replace a generation request's placeholder evidence with the athlete's current
 * saved history for its sport. No entry leaves the request untouched, so absent
 * history stays missing instead of being zeroed or invented.
 */
export function withPlanningEvidence(
	input: GeneratePlanInput,
	history: readonly PlanningEvidence[]
): GeneratePlanInput {
	const evidence = planningEvidenceFor(
		history,
		sportId(input.evidence.sport),
		method(input.evidence)
	);
	return evidence ? { ...input, evidence } : input;
}
