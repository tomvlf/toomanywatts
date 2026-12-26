// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "what did the coach last warn about?".
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { GuardrailWarning } from '../../domain/goal-model';
import type { PlanRepository } from '../../domain/ports';

/** The warnings of one check. */
export type GoalWarningsDto = Readonly<{
	/** The plan. */
	planId: ID;
	/** The version of the plan that was checked. */
	planRevision: number;
	/** The entry in the coach's record. */
	auditId: ID;
	/** When, in Unix milliseconds. */
	checkedAt: number;
	/** The warnings. */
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
