// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { AuditEntry, GoalWarningAuditEntry } from '../../domain/model';
import type { PlanRepository } from '../../domain/ports';
import { readGoalWarnings } from './goal-warnings';

const warning = (id: string, at: number, planRevision: number): GoalWarningAuditEntry => ({
	id,
	planId: 'plan',
	at,
	kind: 'goal-warnings',
	planRevision,
	confidence: 'low',
	explanation: 'Warning only.',
	appliedRules: [],
	warnings: [
		{
			id: `${id}:warning`,
			ruleId: 'guardrail-soreness',
			status: 'warning',
			explanation: 'Soreness is high.',
			planId: 'plan',
			planRevision
		}
	]
});

function repo(
	entries: readonly AuditEntry[] | Readonly<{ error: string }>
): Pick<PlanRepository, 'listAudit'> {
	return {
		listAudit: async () => ('error' in entries ? err(entries.error) : ok(entries))
	};
}

describe('readGoalWarnings', () => {
	it('selects the latest warning audit for the displayed revision only', async () => {
		const first = warning('first', 1, 1);
		const older = warning('older', 2, 2);
		const latest = warning('latest', 3, 2);
		const reader = repo([latest, first, older]);
		expect(await readGoalWarnings(reader, 'plan', 2)).toEqual(
			ok({
				planId: 'plan',
				planRevision: 2,
				auditId: 'latest',
				checkedAt: 3,
				warnings: latest.warnings
			})
		);
		expect(await readGoalWarnings(reader, 'plan', 3)).toEqual(ok(null));
	});

	it('keeps storage failures distinct from an empty warning history', async () => {
		expect(await readGoalWarnings(repo({ error: 'offline' }), 'plan', 1)).toEqual(
			err('Cannot load goal warnings: offline')
		);
	});
});
