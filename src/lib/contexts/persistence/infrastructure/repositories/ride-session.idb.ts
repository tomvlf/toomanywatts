// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores finished rides.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { Recording } from '../../../analysis/application/dto';
import type { TrackRow } from '../../../outdoor/domain/ports';
import type { RideSessionReader, RideSessionRepository } from '../../../riding/domain/ports';
import { abortTransaction, storageError } from '../errors';
import { withTrainingDB } from '../db';
import { withStorageWrite } from '../write-lock';
import { keepSummaries } from '../digests';
import { splitRecording } from '../../domain/samples';

/** A finished ride. */
type RideSession = Parameters<RideSessionRepository['save']>[0];

/**
 * Bind the session writer either to an incoming activity bundle or to session-only saves.
 * Bundled recordings and optional tracks must commit with the immutable session.
 */
export function rideSessionRepository(activity?: {
	/** The analysed activity of the ride. */
	recording: Recording;
	/** Its GPS track; missing for an indoor ride. */
	track?: TrackRow;
}): RideSessionRepository {
	return {
		/** Reject inconsistent references before writing and acknowledge success only after commit. */
		async save(session) {
			if (
				activity &&
				(activity.recording.id !== session.recordingId ||
					activity.recording.trackId !== session.trackId ||
					activity.track?.id !== session.trackId ||
					sportId(activity.recording.sport) !== sportId(session.sport) ||
					(activity.track && sportId(activity.track.sport) !== sportId(session.sport)))
			)
				return err('Recording, track and session must agree on IDs and sport.');
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							[
								'riding.sessions',
								'analysis.recordings',
								'analysis.samples',
								'analysis.digests',
								'outdoor.tracks'
							],
							'readwrite'
						);
						const store = tx.objectStore('riding.sessions');
						/** Treat a matching stored session as a retry, not a request to rewrite its activity. */
						const write = async () => {
							const existing = await store.get(session.id);
							if (existing) {
								return isRideSession(existing) && sameSession(existing, session)
									? ok(undefined)
									: err(`Ride session ${session.id} already exists with different details.`);
							}
							if (activity) {
								// Insert rather than upsert: an occupied recording or track ID aborts the bundle.
								// The summary row stays small; samples go to their own store.
								const split = splitRecording(activity.recording);
								await tx.objectStore('analysis.recordings').add(split.recording);
								await keepSummaries(tx, [activity.recording]);
								if (split.samples)
									await tx
										.objectStore('analysis.samples')
										.add({ id: activity.recording.id, samples: activity.recording.samples ?? [] });
								if (activity.track) await tx.objectStore('outdoor.tracks').add(activity.track);
							}
							await store.add(session);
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
				return storageError('Saving a ride session', error);
			}
		}
	};
}

/**
 * Find the session that produced a recording through the recordingId index, reading one
 * row, not every session with its per-second targets. A malformed row is reported.
 */
export function rideSessionReader(): RideSessionReader {
	return {
		/** The ride that belongs to an activity; null when there is none. */
		async forRecording(recordingId) {
			try {
				const row = await withTrainingDB((db) =>
					db.getFromIndex('riding.sessions', 'recordingId', recordingId)
				);
				if (row === undefined) return ok(null);
				return isRideSession(row) ? ok(row) : err(`Ride session for ${recordingId} is unreadable.`);
			} catch (error) {
				return storageError('Reading a ride session', error);
			}
		},
		/** All rides of one workout. */
		async withWorkout(workoutId) {
			try {
				const rows = await withTrainingDB((db) =>
					db.getAllFromIndex('riding.sessions', 'workoutId', workoutId)
				);
				const bad = rows.find((row) => !isRideSession(row));
				if (bad) return err(`Ride session ${String(bad.id)} is unreadable.`);
				return ok(rows as RideSession[]);
			} catch (error) {
				return storageError('Reading the rides of a workout', error);
			}
		},
		/** Which ride belongs to which workout, read without loading the rides. */
		async workoutSessions() {
			try {
				// Read only the index keys, not the full rows (they hold per-second steps).
				const pairs = await withTrainingDB(async (db) => {
					const tx = db.transaction('riding.sessions', 'readonly');
					const store = tx.objectStore('riding.sessions');
					const index = store.index('workoutId');
					const result: { recordingId: string; workoutId: string }[] = [];
					let cursor = await index.openKeyCursor();
					while (cursor) {
						const workoutId = String(cursor.key);
						const primaryKey = String(cursor.primaryKey);
						// Read just the recordingId from the row, not the full session.
						const row = await store.get(primaryKey);
						if (row && typeof row === 'object' && 'recordingId' in row) {
							result.push({
								recordingId: String(row.recordingId),
								workoutId
							});
						}
						cursor = await cursor.continue();
					}
					await tx.done;
					return result;
				});
				return ok(pairs);
			} catch (error) {
				return storageError('Reading workout sessions', error);
			}
		}
	};
}

/** Guard legacy or imported rows before comparing them with an incoming session. */
function isRideSession(value: unknown): value is RideSession {
	if (typeof value !== 'object' || value === null) return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.id === 'string' &&
		typeof candidate.recordingId === 'string' &&
		(candidate.sport === undefined || typeof candidate.sport === 'string') &&
		(candidate.mode === 'indoor' || candidate.mode === 'outdoor') &&
		(candidate.trackId === undefined || typeof candidate.trackId === 'string') &&
		(candidate.planId === undefined || typeof candidate.planId === 'string') &&
		(candidate.plannedSessionId === undefined || typeof candidate.plannedSessionId === 'string') &&
		(candidate.workout === undefined ||
			(typeof candidate.workout === 'object' && candidate.workout !== null))
	);
}

/** Compare immutable session details, normalizing absent sports and legacy labels for retries. */
function sameSession(left: RideSession, right: RideSession): boolean {
	return (
		left.id === right.id &&
		left.recordingId === right.recordingId &&
		left.mode === right.mode &&
		sportId(left.sport) === sportId(right.sport) &&
		left.trackId === right.trackId &&
		left.planId === right.planId &&
		left.plannedSessionId === right.plannedSessionId &&
		// The workout record is written once with the session, so a retry carries the same JSON.
		JSON.stringify(left.workout) === JSON.stringify(right.workout)
	);
}
