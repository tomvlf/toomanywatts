// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the activities that were recorded with this app and can be sent.
 */

import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '$lib/contexts/analysis/domain/ports';
import type { RideSessionReader } from '$lib/contexts/riding/domain/ports';
import type { UploadCandidates } from '../../domain/ports';

/**
 * Activities recorded here, for the background upload: Analysis's dated, non-simulated
 * recordings that Riding has a saved session for (imports have none), started at or after
 * `since`, in the sports the FIT file can carry, oldest first. Nothing is written.
 */
export const uploadCandidates = (deps: {
	/** The activities on this device. */
	recordings: Pick<RecordingRepository, 'summaries'>;
	/** The rides recorded with this app. */
	sessions: Pick<RideSessionReader, 'forRecording'>;
	/** The sports that can be sent. */
	sports: readonly string[];
}): UploadCandidates => ({
	/** The activities since a moment that could be uploaded; simulated ones are left out. */
	async list(since: number) {
		try {
			const rows = (await deps.recordings.summaries())
				.filter(
					(row) =>
						!row.simulated &&
						!row.typed &&
						typeof row.recordedAt === 'number' &&
						row.recordedAt >= since &&
						deps.sports.includes(row.sport ?? 'ride')
				)
				.sort((a, b) => a.recordedAt! - b.recordedAt!);
			const ids: ID[] = [];
			for (const row of rows) {
				const session = await deps.sessions.forRecording(row.id);
				if (!session.ok) return session;
				if (session.value) ids.push(row.id);
			}
			return ok(ids);
		} catch (cause) {
			return err(`Cannot list activities to upload: ${String(cause)}`);
		}
	}
});
