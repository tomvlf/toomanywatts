// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores climbs: those found in rides, rides over well-known ones, names the athlete gave and the
 * wish list.
 */

import { ok } from '$lib/shared-kernel/types';
import type {
	AthleteClimbRepository,
	AthleteNamedClimb,
	ClimbRepository,
	ClimbWishRepository,
	NamedClimbAttemptRepository,
	StoredClimb,
	StoredNamedClimbAttempt
} from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { dropOutlines, outlinesFromRows, rebuildOutlines, storedOutlines } from '../digests';
import { sharedRows } from '../shared-rows';
import { withStorageWrite } from '../write-lock';

/** All climbs with their paths, read once for everyone who asks. */
const listClimbs = sharedRows(
	'analysis.climbs',
	() => withTrainingDB((db) => db.getAll('analysis.climbs')) as Promise<StoredClimb[]>
);
/** The stored outlines, or made on the spot from the full rows while they are missing. */
const listOutlines = sharedRows('analysis.climbs', async () => {
	const stored = await storedOutlines();
	if (stored) return stored;
	const rows = await outlinesFromRows();
	void rebuildOutlines();
	return rows;
});
/** All rides over well-known climbs, read once for everyone who asks. */
const listNamedAttempts = sharedRows(
	'analysis.namedAttempts',
	() =>
		withTrainingDB((db) => db.getAll('analysis.namedAttempts')) as Promise<
			StoredNamedClimbAttempt[]
		>
);

/** Persisted climb rows of every analyzed track, keyed by ID with a per-track index. */
export function climbRepository(): ClimbRepository {
	return {
		/** All stored climbs for the climbs page and CSV export. */
		list: listClimbs,
		outlines: listOutlines,
		/** Look up one climb row; a missing ID stays undefined. */
		get: (id) => withTrainingDB((db) => db.get('analysis.climbs', id)),
		/** Through the group index; a climb from before groups is its own group. */
		inGroup: (groupId) =>
			withTrainingDB(async (db) => {
				const store = db.transaction('analysis.climbs').store;
				const [members, first] = await Promise.all([
					store.index('groupId').getAll(groupId),
					store.get(groupId)
				]);
				return first && first.groupId == null ? [first, ...members] : members;
			}),
		ofTracks: (trackIds) =>
			withTrainingDB(async (db) => {
				const index = db.transaction('analysis.climbs').store.index('trackId');
				return (await Promise.all(trackIds.map((id) => index.getAll(id)))).flat();
			}),
		/** Keys only: cheap enough to check before every terrain job. */
		ids: () => withTrainingDB((db) => db.getAllKeys('analysis.climbs')),
		/** Replace only the named track's rows in one batched write; other tracks stay. */
		async replaceForTrack(trackId, climbs, merges = []) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['analysis.climbs', 'analysis.digests'], 'readwrite');
						const store = tx.objectStore('analysis.climbs');
						const old = await store.index('trackId').getAllKeys(trackId);
						const redirects = new Map(merges.map(({ from, to }) => [from, to]));
						/** Follows the joined groups to the one that is left. */
						const resolve = (group: string) => {
							const seen = new Set<string>();
							let current = group;
							while (redirects.has(current) && !seen.has(current)) {
								seen.add(current);
								current = redirects.get(current)!;
							}
							return current;
						};
						const updates = new Map<string, StoredClimb>();
						for (const { from } of merges) {
							const members = await store.index('groupId').getAll(from);
							const legacy = await store.get(from);
							if (legacy && legacy.groupId == null) members.push(legacy);
							for (const member of members) {
								if (member.trackId === trackId) continue;
								const previous = member.groupId ?? member.id;
								const groupId = resolve(previous);
								if (groupId !== previous) updates.set(member.id, { ...member, groupId });
							}
						}
						await Promise.all([
							tx.done,
							...old.map((id) => store.delete(id)),
							...[...updates.values()].map((climb) => store.put(climb)),
							...climbs.map((climb) => store.put({ ...climb })),
							// A flat ride changes no climb, so the outlines still hold.
							...(old.length || updates.size || climbs.length ? [dropOutlines(tx)] : [])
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

/** Persisted named-climb attempts, keyed once per catalog climb and track pass. */
export function namedClimbAttemptRepository(): NamedClimbAttemptRepository {
	return {
		list: listNamedAttempts,
		get: (id) => withTrainingDB((db) => db.get('analysis.namedAttempts', id)),
		/** Replaces all attempts of one track. */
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

/** Climbs the athlete named on this device, one row per named climb group. */
export function athleteClimbRepository(): AthleteClimbRepository {
	return {
		list: () =>
			withTrainingDB((db) => db.getAll('analysis.athleteClimbs') as Promise<AthleteNamedClimb[]>),
		get: (id) => withTrainingDB((db) => db.get('analysis.athleteClimbs', id)),
		/** Stores a climb the athlete named. */
		async save(climb) {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.put('analysis.athleteClimbs', { ...climb }))
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the climb name', error);
			}
		},
		/** Removes a climb the athlete named. */
		async remove(id) {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.delete('analysis.athleteClimbs', id))
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Removing the climb name', error);
			}
		}
	};
}

/** The climbs the athlete wants to ride, one small row each. */
export function climbWishRepository(): ClimbWishRepository {
	return {
		list: () => withTrainingDB((db) => db.getAll('analysis.wishes')),
		/** Puts a climb on the list of climbs to ride. */
		async save(wish) {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.put('analysis.wishes', { ...wish }))
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Putting the climb on your list', error);
			}
		},
		/** Takes a climb off that list. */
		async remove(id) {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.delete('analysis.wishes', id)));
				return ok(undefined);
			} catch (error) {
				return storageError('Taking the climb off your list', error);
			}
		}
	};
}
