// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores pieces of a ride while it is being recorded, so that a crash or an empty battery does not
 * lose it.
 */

import { ok } from '$lib/shared-kernel/types';
import type { Observation } from '../../../analysis/application/dto';
import type { TrackPoint } from '../../../outdoor/application/dto';
import type { RideCheckpoint, RideCheckpointStore } from '../../../riding/domain/ports';
import { openTrainingDB, withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** One such piece. */
type Checkpoint = RideCheckpoint<Observation, TrackPoint>;

/** Every slice of one ride: its keys all start with `${sessionId}/`. */
const rideRange = (sessionId: string) => IDBKeyRange.bound(`${sessionId}/`, `${sessionId}/\uffff`);

/**
 * Riding's recovery slices in the shared database. Writes take the storage write lock, so a
 * slice can never land after an erase or a restore has cleared the database.
 */
export function rideCheckpointStore(
	open = openTrainingDB
): RideCheckpointStore<Observation, TrackPoint> {
	return {
		/** Adds the newest seconds of a ride, so a crash loses little. */
		async append(checkpoint) {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.add('riding.checkpoints', checkpoint), open)
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Keeping a recovery copy of the ride', error);
			}
		},
		/** The rides that were not finished. */
		async list() {
			try {
				const rows: unknown[] = await withTrainingDB((db) => db.getAll('riding.checkpoints'), open);
				const slices = rows.filter(isCheckpoint);
				return ok({ slices, unreadable: rows.length - slices.length });
			} catch (error) {
				return storageError('Reading unsaved rides', error);
			}
		},
		/** Removes the safety copy, once the ride is saved. */
		async forget(sessionId) {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.delete('riding.checkpoints', rideRange(sessionId)), open)
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Dropping the recovery copy of a ride', error);
			}
		}
	};
}

/** Guard the fields recovery relies on before rebuilding a ride from its slices. */
function isCheckpoint(value: unknown): value is Checkpoint {
	if (typeof value !== 'object' || value === null) return false;
	const row = value as Record<string, unknown>;
	const session = row.session as Record<string, unknown> | null | undefined;
	return (
		typeof row.id === 'string' &&
		typeof row.sessionId === 'string' &&
		typeof row.seq === 'number' &&
		typeof row.savedAt === 'number' &&
		typeof row.started === 'number' &&
		typeof row.simulated === 'boolean' &&
		typeof row.thresholds === 'object' &&
		row.thresholds !== null &&
		Array.isArray(row.samples) &&
		Array.isArray(row.points) &&
		typeof session === 'object' &&
		session !== null &&
		session.id === row.sessionId &&
		typeof session.recordingId === 'string'
	);
}
