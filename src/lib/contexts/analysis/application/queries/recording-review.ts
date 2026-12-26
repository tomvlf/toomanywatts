// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the main numbers of one activity.
 */

import { describeError } from './stored-activity';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { trainedMinutes } from '../../domain/activity-summary';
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
				durationMinutes: trainedMinutes(recording),
				tss: recording.tss ?? null,
				plannedSessionId: recording.plannedSessionId ?? null
			});
		} catch (error) {
			return err(`Cannot read analysis recording ${id}: ${describeError(error)}`);
		}
	};
