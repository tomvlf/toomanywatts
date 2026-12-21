// SPDX-License-Identifier: Apache-2.0

/**
 * Goal-based coaching composition seam (GB 0.3 / GB 1.x).
 *
 * One registration function keeps the existing composition facade small.
 * Goal-based use cases, ports and workers register here as they land in
 * fases 1–6. The mode dispatcher in the UI calls through this seam.
 *
 * Domain modules must not import sibling-context internals. UI calls
 * application use cases and queries only. Workers receive clone-safe domain
 * data and perform no storage writes or event publication.
 */

import type { PlanningMode } from '../contexts/coaching/application/dto';

/** Registration surface for goal-based coaching modules. */
export type GoalCoachingRegistration = {
	/** The planning modes this registration handles. */
	modes: readonly PlanningMode[];
	/** Human-readable name for diagnostics. */
	name: string;
};

const registrations: GoalCoachingRegistration[] = [];

/**
 * Register a goal-based coaching module. Called from the composition root
 * as each fase lands. Duplicate names are rejected.
 */
export function registerGoalCoaching(registration: GoalCoachingRegistration): void {
	if (registrations.some((r) => r.name === registration.name)) {
		throw new Error(`Goal coaching module "${registration.name}" is already registered.`);
	}
	registrations.push(registration);
}

/** All registered goal-based coaching modules. Read-only. */
export function goalCoachingRegistrations(): readonly GoalCoachingRegistration[] {
	return registrations;
}

/** Whether a planning mode has a registered goal-based handler. */
export function hasGoalCoachingMode(mode: PlanningMode): boolean {
	return registrations.some((r) => r.modes.includes(mode));
}

/** Reset registrations. For tests only. */
export function resetGoalCoachingForTests(): void {
	registrations.length = 0;
}
