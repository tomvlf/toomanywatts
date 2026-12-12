import { err, ok } from '$lib/shared-kernel/types';
import type { RideSessionRepository } from '../../../riding/domain/ports';
import { abortTransaction, storageError } from '../errors';
import { withTrainingDB } from '../db';
import { withStorageWrite } from '../write-lock';

type RideSession = Parameters<RideSessionRepository['save']>[0];

export function rideSessionRepository(): RideSessionRepository {
	return {
		async save(session) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('riding.sessions', 'readwrite');
						const store = tx.objectStore('riding.sessions');
						const write = async () => {
							const existing = await store.get(session.id);
							if (existing) {
								return isRideSession(existing) && sameSession(existing, session)
									? ok(undefined)
									: err(
											`Ride session ${session.id} already exists with different details.`
										);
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

function isRideSession(value: unknown): value is RideSession {
	if (typeof value !== 'object' || value === null) return false;
	const candidate = value as Record<string, unknown>;
	return (
		typeof candidate.id === 'string' &&
		typeof candidate.recordingId === 'string' &&
		(candidate.mode === 'indoor' || candidate.mode === 'outdoor') &&
		(candidate.trackId === undefined || typeof candidate.trackId === 'string') &&
		(candidate.planId === undefined || typeof candidate.planId === 'string') &&
		(candidate.plannedSessionId === undefined || typeof candidate.plannedSessionId === 'string')
	);
}

function sameSession(left: RideSession, right: RideSession): boolean {
	return (
		left.id === right.id &&
		left.recordingId === right.recordingId &&
		left.mode === right.mode &&
		left.trackId === right.trackId &&
		left.planId === right.planId &&
		left.plannedSessionId === right.plannedSessionId
	);
}
