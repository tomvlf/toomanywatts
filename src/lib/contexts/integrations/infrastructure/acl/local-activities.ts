// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells an import which activities are on this device already.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '$lib/contexts/analysis/domain/ports';
import type { LocalActivities } from '../../domain/ports';

/** Every activity of Analysis as an import needs it; read from the summaries, never the curves. */
export const localActivities = (
	recordings: Pick<RecordingRepository, 'summaries'>
): LocalActivities => ({
	/** The stored activities; simulated rides are not real ones and never match. */
	async list() {
		try {
			return ok(
				(await recordings.summaries())
					.filter((row) => !row.simulated)
					.map((row) => ({
						id: row.id,
						startedAt: row.recordedAt ?? null,
						sport: row.sport ?? 'ride',
						named: Boolean(row.name)
					}))
			);
		} catch (cause) {
			return err(`Cannot read the activities on this device: ${String(cause)}`);
		}
	}
});
