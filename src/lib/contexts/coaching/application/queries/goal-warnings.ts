// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { PlanRepository } from '../../domain/ports';

export type GoalWarningsDto = Readonly<{
	planId: ID;
	planRevision: number;
	auditId: ID;
	checkedAt: number;
	warnings: readonly GuardrailWarning[];
}>;

/** Read the newest standalone warning audit for the currently displayed plan revision. */
export async function readGoalWarnings(
	repo: Pick<PlanRepository, 'listAudit'>,
	planId: ID,
	planRevision: number
): Promise<Result<GoalWarningsDto | null>> {
	const audit = await repo.listAudit(planId);
	if (!audit.ok) return err(`Cannot load goal warnings: ${audit.error}`);
	const entries = audit.value
		.filter((entry) => entry.kind === 'goal-warnings' && entry.planRevision === planRevision)
		.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
	const latest = entries[entries.length - 1];
	if (!latest || latest.kind !== 'goal-warnings') return ok(null);
	return ok({
		planId,
		planRevision,
		auditId: latest.id,
		checkedAt: latest.at,
		warnings: latest.warnings
	});
}
