// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores imported activities and refuses those that are already here.
 */

import { ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { Recording } from '../../../analysis/application/dto';
import type { ImportedActivityStore } from '../../../outdoor/application/dto';
import type { Track, TrackRow } from '../../../outdoor/domain/ports';
import { abortTransaction, storageError } from '../errors';
import { withTrainingDB } from '../db';
import { withStorageWrite } from '../write-lock';
import { dropSummaries, keepSummaries } from '../digests';
import { splitRecording } from '../../domain/samples';

/** The stored start of a recording: its own stamp, else its first sample. */
function recordingStart(row: Recording): number | null {
	const at = row.recordedAt ?? row.samples?.[0]?.at ?? null;
	return typeof at === 'number' && Number.isFinite(at) ? at : null;
}

/**
 * Storage behind the Strava import flow, implementing Outdoor's application contract.
 * Duplicate identities come from both stores; one save commits a batch of recordings with
 * their optional tracks in a single IndexedDB transaction, or none of them.
 */
export function importedActivityStore(
	encodeTrack: (track: Track) => TrackRow
): ImportedActivityStore {
	return {
		/** The start and sport of every stored activity, to spot duplicates. */
		async identities() {
			try {
				return await withTrainingDB(async (db) => {
					// Recording rows are summaries; tracks are read through their identity index
					// keys only, never their encoded points.
					const recordings = await db.getAll('analysis.recordings');
					const trackIdentities: { startedAt: number; sport: string }[] = [];
					let cursor = await db
						.transaction('outdoor.tracks')
						.store.index('identity')
						.openKeyCursor();
					while (cursor) {
						const [startedAt, sport] = cursor.key;
						if (Number.isFinite(startedAt)) trackIdentities.push({ startedAt, sport });
						cursor = await cursor.continue();
					}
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
					for (const { startedAt, sport } of trackIdentities)
						identities.set(`${startedAt}:${sportId(sport)}`, {
							startedAt,
							sport: sportId(sport)
						});
					return ok([...identities.values()]);
				});
			} catch (error) {
				return storageError('Reading stored activities', error);
			}
		},
		/** Fills in details that were missing when an activity was imported earlier. */
		async completeEarlier(details) {
			if (!details.length) return ok(0);
			const found = new Map(
				details.map((entry) => [`${entry.startedAt}:${sportId(entry.sport)}`, entry])
			);
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						// One pass over the summary rows; samples and tracks are never read.
						const tx = db.transaction(['analysis.recordings', 'analysis.digests'], 'readwrite');
						let changed = 0;
						let cursor = await tx.objectStore('analysis.recordings').openCursor();
						while (cursor) {
							const row = cursor.value;
							const entry =
								typeof row.recordedAt === 'number'
									? found.get(`${row.recordedAt}:${sportId(row.sport ?? 'ride')}`)
									: undefined;
							// Only what is missing is filled in; a stored title or kind is kept.
							const name = row.name ?? entry?.name;
							const kind = row.kind ?? entry?.kind;
							if (name !== row.name || kind !== row.kind) {
								await cursor.update({ ...row, ...(name && { name }), ...(kind && { kind }) });
								changed++;
							}
							cursor = await cursor.continue();
						}
						// Titles change all over the history: make the summaries again.
						if (changed) await dropSummaries(tx);
						await tx.done;
						return ok(changed);
					})
				);
			} catch (error) {
				return storageError('Adding activity titles and kinds', error);
			}
		},
		/** Stores a group of activities: all or none. */
		async saveAll(bundles) {
			if (!bundles.length) return ok(undefined);
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							['analysis.recordings', 'analysis.samples', 'analysis.digests', 'outdoor.tracks'],
							'readwrite'
						);
						/**
						 * Insert rather than upsert: an occupied recording or track ID aborts the whole
						 * batch. Bundles are written one after another so each structured clone is its
						 * own short task instead of one long one for the batch.
						 */
						const write = async () => {
							for (const { recording, track } of bundles) {
								// The summary row stays small; samples go to their own store.
								const split = splitRecording(recording);
								await tx.objectStore('analysis.recordings').add(split.recording);
								if (split.samples)
									await tx
										.objectStore('analysis.samples')
										.add({ id: recording.id, samples: recording.samples ?? [] });
								if (track) await tx.objectStore('outdoor.tracks').add(encodeTrack(track));
							}
							await keepSummaries(
								tx,
								bundles.map(({ recording }) => recording)
							);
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
				return storageError(
					bundles.length === 1 ? 'Importing an activity' : 'Importing activities',
					error
				);
			}
		}
	};
}
