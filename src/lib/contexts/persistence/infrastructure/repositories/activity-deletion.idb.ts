// SPDX-License-Identifier: Apache-2.0
/** @file Atomically deletes an activity and only the local data it owns, and remembers that it is gone. */
import { activityIdentities, activityIdentity } from '$lib/shared-kernel/activity-identity';
import { ok } from '$lib/shared-kernel/types';
import { jobId, type RecordingRepository } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { dropOutlines, dropSummaries } from '../digests';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** Bind activity deletion to the shared IndexedDB transaction and write lock. */
export function activityDeletionStore(): Pick<RecordingRepository, 'delete'> {
	return {
		/** Delete one activity, or return false without writing when it is absent. */
		async delete(id) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							[
								'analysis.recordings',
								'analysis.deleted',
								'analysis.samples',
								'analysis.digests',
								'analysis.jobs',
								'analysis.climbs',
								'analysis.namedAttempts',
								'analysis.heatmapMaps',
								'riding.sessions',
								'outdoor.tracks'
							],
							'readwrite'
						);
						/** Collect owned keys first, then commit every delete or none. */
						const write = async () => {
							const recordings = tx.objectStore('analysis.recordings');
							const recording = await recordings.get(id);
							if (!recording) return ok(false);
							const trackId = recording.trackId ?? null;
							const shared =
								trackId !== null &&
								(await recordings.index('trackId').getAllKeys(trackId)).some((key) => key !== id);
							const ownedTrackId = trackId !== null && !shared ? trackId : null;
							const sessions = tx.objectStore('riding.sessions');
							const sessionKeys = await sessions.index('recordingId').getAllKeys(id);
							const climbs = tx.objectStore('analysis.climbs');
							const attempts = tx.objectStore('analysis.namedAttempts');
							const climbKeys =
								ownedTrackId !== null ? await climbs.index('trackId').getAllKeys(ownedTrackId) : [];
							const attemptKeys =
								ownedTrackId !== null
									? await attempts.index('trackId').getAllKeys(ownedTrackId)
									: [];
							const jobs = tx.objectStore('analysis.jobs');
							const jobKeys = [
								jobId('performance', id),
								...(ownedTrackId !== null
									? [jobId('terrain', ownedTrackId), jobId('named', ownedTrackId)]
									: [])
							];
							// A copy that stays is the same activity: a sync must still be able to bring it
							// back after a loss. Simulated rides never come from anywhere else.
							const sport = recording.sport ?? 'ride';
							const startedAt =
								recording.recordedAt ??
								(await tx.objectStore('analysis.samples').get(id))?.samples[0]?.at ??
								null;
							const same = new Set(startedAt === null ? [] : activityIdentities(startedAt, sport));
							const remembered =
								startedAt !== null &&
								!recording.simulated &&
								!(await recordings.getAll()).some(
									(row) =>
										row.id !== id &&
										typeof row.recordedAt === 'number' &&
										same.has(activityIdentity(row.recordedAt, row.sport ?? 'ride'))
								);
							if (remembered)
								await tx
									.objectStore('analysis.deleted')
									.put({ id: activityIdentity(startedAt, sport), startedAt, sport });
							await Promise.all([
								recordings.delete(id),
								tx.objectStore('analysis.samples').delete(id),
								...sessionKeys.map((key) => sessions.delete(key)),
								...jobKeys.map((key) => jobs.delete(key)),
								...climbKeys.map((key) => climbs.delete(key)),
								...attemptKeys.map((key) => attempts.delete(key)),
								...(ownedTrackId !== null
									? [
											tx.objectStore('outdoor.tracks').delete(ownedTrackId),
											tx.objectStore('analysis.heatmapMaps').clear(),
											dropOutlines(tx)
										]
									: []),
								dropSummaries(tx)
							]);
							return ok(true);
						};
						const [result] = await Promise.all([
							write().catch((error: unknown) => {
								abortTransaction(tx);
								throw error;
							}),
							tx.done
						]);
						return result;
					})
				);
			} catch (error) {
				return storageError('Deleting the activity', error);
			}
		}
	};
}
