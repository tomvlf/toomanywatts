// SPDX-License-Identifier: Apache-2.0
import { ok } from '$lib/shared-kernel/types';
import type {
	ClimbRepository,
	NamedClimbAttemptRepository,
	SegmentRepository,
	StoredClimb,
	StoredNamedClimbAttempt
} from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** Persisted climb rows of every analyzed track, keyed by ID with a per-track index. */
export function climbRepository(): ClimbRepository {
	return {
		/** All stored climbs for the climbs page and CSV export. */
		list: () => withTrainingDB((db) => db.getAll('analysis.climbs') as Promise<StoredClimb[]>),
		/** Look up one climb row; a missing ID stays undefined. */
		get: (id) => withTrainingDB((db) => db.get('analysis.climbs', id)),
		/** Keys only: cheap enough to check before every terrain job. */
		ids: () => withTrainingDB((db) => db.getAllKeys('analysis.climbs')),
		/** Replace only the named track's rows in one batched write; other tracks stay. */
		async replaceForTrack(trackId, climbs) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.climbs', 'readwrite');
						const old = await tx.store.index('trackId').getAllKeys(trackId);
						await Promise.all([
							tx.done,
							...old.map((id) => tx.store.delete(id)),
							...climbs.map((climb) => tx.store.put({ ...climb }))
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Replacing the track climbs', error);
			}
		}
	};
}

/** Persisted recurring segments with their ridden counts and best efforts. */
export function segmentRepository(): SegmentRepository {
	return {
		/** All stored segments for the segment detail views. */
		list: () => withTrainingDB((db) => db.getAll('analysis.segments')),
		/** Look up one segment row; a missing ID stays undefined. */
		get: (id) => withTrainingDB((db) => db.get('analysis.segments', id)),
		/** Keys only: cheap enough to check before every terrain job. */
		ids: () => withTrainingDB((db) => db.getAllKeys('analysis.segments')),
		/** Insert or replace one segment row in one write. */
		async save(segment) {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.put('analysis.segments', segment)));
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the segment', error);
			}
		},
		/** Empty the ledger in one write; its ride entries go with it. */
		async clear() {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.clear('analysis.segments')));
				return ok(undefined);
			} catch (error) {
				return storageError('Clearing the segments', error);
			}
		}
	};
}

/** Persisted named-climb attempts, keyed once per catalog climb and track pass. */
export function namedClimbAttemptRepository(): NamedClimbAttemptRepository {
	return {
		list: () =>
			withTrainingDB((db) => db.getAll('analysis.namedAttempts') as Promise<StoredNamedClimbAttempt[]>),
		get: (id) =>
			withTrainingDB((db) => db.get('analysis.namedAttempts', id)),
		async replaceForTrack(trackId, attempts) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.namedAttempts', 'readwrite');
						const old = await tx.store.index('trackId').getAllKeys(trackId);
						await Promise.all([
							tx.done,
							...old.map((id) => tx.store.delete(id)),
							...attempts.map((attempt) => tx.store.put({ ...attempt }))
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Replacing the named-climb attempts', error);
			}
		}
	};
}
