// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '../../domain/ports';
import type { RecordingReviewDto } from '../dto';

/** The public query behind Coaching's RecordingReader ACL: one saved ride's review metrics. */
export type ReadRecordingForCoaching = (id: ID) => Promise<Result<RecordingReviewDto | null>>;

/**
 * Resolve the recording ID from SessionSaved without sharing sensor streams with Coaching.
 * A missing row is a valid lookup outcome; a mismatched ID must never be credited.
 */
export const readRecordingForCoaching =
	(repository: RecordingRepository): ReadRecordingForCoaching =>
	async (id) => {
		try {
			const recording = await repository.get(id);
			if (!recording) return ok(null);
			if (recording.id !== id)
				return err(`Analysis returned recording ${recording.id} when ${id} was requested.`);
			return ok({
				id,
				...(recording.sport !== undefined && { sport: recording.sport }),
				...(recording.loadMethod && { loadMethod: recording.loadMethod }),
				durationMinutes: recording.durationMinutes ?? null,
				tss: recording.tss ?? null,
				plannedSessionId: recording.plannedSessionId ?? null
			});
		} catch (error) {
			return err(`Cannot read analysis recording ${id}: ${describeError(error)}`);
		}
	};

/** Preserve the repository's reason when reporting a failed post-save lookup. */
function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
