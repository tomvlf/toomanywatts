// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach one recorded activity, to compare with the plan.
 */

import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { ReadRecordingForCoaching } from '$lib/contexts/analysis/application/queries/recording-review';
import type { RecordingReader } from '../../domain/ports';

/** Give the SessionSaved subscriber a recording lookup backed only by the public Analysis query. */
export const analysisRecordingReader = (
	readRecording: ReadRecordingForCoaching
): RecordingReader => ({
	/** Keep a missing recording distinct from a failed lookup and identify Analysis errors for reporting. */
	async get(id: ID) {
		const result = await readRecording(id);
		if (!result.ok) return err(`Analysis could not read recording: ${result.error}`);
		return ok(result.value);
	}
});
