// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which road did this ride follow?".
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { CourseSource } from '../../domain/course-ride';
import type { RideSessionReader } from '../../domain/ports';

/**
 * The route or climb a recording's ride followed, by ID, for its activity page. Null for an
 * import or a ride without a course; unreadable storage is an error, never an empty result.
 */
export const readSessionCourse =
	(reader: RideSessionReader) =>
	async (recordingId: ID): Promise<Result<CourseSource | null>> => {
		try {
			const session = await reader.forRecording(recordingId);
			if (!session.ok) return session;
			return ok(session.value?.course ?? null);
		} catch (error) {
			return err(`Cannot read the course of this ride: ${String(error)}`);
		}
	};
