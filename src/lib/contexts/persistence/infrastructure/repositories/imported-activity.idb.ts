// SPDX-License-Identifier: Apache-2.0
import { ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { Recording } from '../../../analysis/application/dto';
import type { ImportedActivityStore } from '../../../outdoor/application/dto';
import type { StoredTrack, Track, TrackRow } from '../../../outdoor/domain/ports';
import { abortTransaction, storageError } from '../errors';
import { withTrainingDB } from '../db';
import { withStorageWrite } from '../write-lock';
import { splitRecording } from '../../domain/samples';

/** The stored start of a recording: its own stamp, else its first sample. */
function recordingStart(row: Recording): number | null {
	const at = row.recordedAt ?? row.samples?.[0]?.at ?? null;
	return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

/** The stored start of a track; legacy rows without one have no import identity. */
function trackStart(row: StoredTrack): number | null {
	const at = 'startedAt' in row ? row.startedAt : null;
	return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

/**
 * Storage behind the Strava import flow, implementing Outdoor's application contract.
 * Duplicate identities come from both stores; one save commits the recording and its
 * optional track in a single IndexedDB transaction, or neither.
 */
export function importedActivityStore(
	encodeTrack: (track: Track) => TrackRow
): ImportedActivityStore {
	return {
		async identities() {
			try {
				return await withTrainingDB(async (db) => {
					const [recordings, tracks] = await Promise.all([
						db.getAll('analysis.recordings'),
						db.getAll('outdoor.tracks')
					]);
					const identities = new Map<string, { startedAt: number; sport: string }>();
					for (const row of recordings) {
						let startedAt = recordingStart(row);
						// Undated legacy rows keep their first sample apart since the samples split.
						if (startedAt === null) {
							const stored = await db.get('analysis.samples', row.id);
							startedAt = stored ? recordingStart({ ...row, samples: stored.samples }) : null;
						}
						if (startedAt !== null)
							identities.set(`${startedAt}:${sportId(row.sport ?? 'ride')}`, {
								startedAt,
								sport: sportId(row.sport ?? 'ride')
							});
					}
					for (const row of tracks) {
						const startedAt = trackStart(row);
						if (startedAt !== null)
							identities.set(`${startedAt}:${sportId(row.sport ?? 'ride')}`, {
								startedAt,
								sport: sportId(row.sport ?? 'ride')
							});
					}
					return ok([...identities.values()]);
				});
			} catch (error) {
				return storageError('Reading stored activities', error);
			}
		},
		async save(recording, track) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							['analysis.recordings', 'analysis.samples', 'outdoor.tracks'],
							'readwrite'
						);
						/** Insert rather than upsert: an occupied recording or track ID aborts the bundle. */
						const write = async () => {
							// The summary row stays small; samples go to their own store.
							const split = splitRecording(recording);
							await tx.objectStore('analysis.recordings').add(split.recording);
							if (split.samples)
								await tx
									.objectStore('analysis.samples')
									.add({ id: recording.id, samples: recording.samples ?? [] });
							if (track) await tx.objectStore('outdoor.tracks').add(encodeTrack(track));
							return ok(undefined);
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
				return storageError('Importing an activity', error);
			}
		}
	};
}
