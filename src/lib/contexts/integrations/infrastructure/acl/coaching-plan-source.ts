// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the newest coach plan for a push, through Coaching's own query only.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { PlanSyncDto as CoachingPlanSyncDto } from '$lib/contexts/coaching/application/dto';
import type { PlanSource } from '../../domain/ports';

/**
 * Adapts Coaching's sync projection to the integrations port. The DTOs are structurally
 * identical (the integrations side mirrors the coaching glossary), so the plan passes through
 * with its sessions copied; a read failure stays an error and null stays null.
 */
export function coachingPlanSource(
	read: () => Promise<Result<CoachingPlanSyncDto | null>>
): PlanSource {
	return {
		latest: async () => {
			const found = await read();
			if (!found.ok) return found;
			const plan = found.value;
			if (!plan) return ok(null);
			return ok({ ...plan, sessions: plan.sessions.map((session) => ({ ...session })) });
		}
	};
}
