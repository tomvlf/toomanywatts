// SPDX-License-Identifier: Apache-2.0
/**
 * @file Hands an imported plan to Coaching's own command, so its repository, audit and event
 * apply.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { ID } from '$lib/shared-kernel/types';
import type { ImportPlanInput } from '$lib/contexts/coaching/application/dto';
import type { PlanImporter } from '../../domain/ports';

/**
 * Adapts the integrations import draft to Coaching's ImportPlan input. The workout title and the
 * assigned status stay on the integrations side: Coaching references workouts by ID and assigns
 * every imported session 'planned' itself.
 */
export function coachingPlanImporter(
	run: (input: ImportPlanInput) => Promise<Result<{ planId: ID; revision: number }>>
): PlanImporter {
	return {
		import: async (draft) =>
			run({
				planId: draft.planId,
				remoteRevision: draft.remoteRevision,
				importedAt: draft.importedAt,
				goal: draft.goal,
				startDate: draft.startDate,
				phase: draft.phase,
				periodization: draft.periodization,
				generatedAt: draft.generatedAt,
				sessions: draft.sessions.map((session) => ({
					id: session.id,
					date: session.date,
					workoutId: session.workoutId,
					sport: session.sport,
					minutes: session.minutes,
					intensity: session.intensity,
					phase: session.phase,
					estimatedTss: session.estimatedTss
				}))
			})
	};
}
