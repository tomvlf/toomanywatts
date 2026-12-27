// SPDX-License-Identifier: Apache-2.0
/** @file Reads which session reviews still count after activities are deleted. */
import type { ID } from '$lib/shared-kernel/types';
import type { AuditEntry } from '../model';

/** IDs of reviews that a deletion audit explicitly cancelled. */
export function invalidatedReviewIds(audit: readonly AuditEntry[]): ReadonlySet<ID> {
	return new Set(
		audit.flatMap((entry) =>
			entry.kind === 'plan-adapted' ? (entry.invalidatedReviewIds ?? []) : []
		)
	);
}

/** Planned session IDs with a review that has not been invalidated. */
export function reviewedSessionIds(audit: readonly AuditEntry[]): ReadonlySet<ID> {
	const invalidated = invalidatedReviewIds(audit);
	return new Set(
		audit.flatMap((entry) =>
			entry.kind === 'session-reviewed' && !invalidated.has(entry.id)
				? [entry.plannedSessionId]
				: []
		)
	);
}
