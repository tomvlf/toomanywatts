// SPDX-License-Identifier: Apache-2.0
import { err, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { resetToken } from '../../domain/confirmation';
import type { PlanRepository } from '../../domain/ports';
import '../../domain/events';

export function ResetCoachingPlan(repo: Pick<PlanRepository, 'deleteAll'>, bus: EventBus) {
	return async (confirmation: string): Promise<Result<number>> => {
		if (confirmation !== resetToken) return err(`Type ${resetToken} to reset the coaching plan.`);
		const deleted = await repo.deleteAll();
		if (!deleted.ok) return err(`Cannot reset coaching plans: ${deleted.error}`);
		bus.emit('PlanReset', { plans: deleted.value });
		return deleted;
	};
}
