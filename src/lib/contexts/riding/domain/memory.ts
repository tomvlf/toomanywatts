import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';
import type { RideSessionRepository } from './ports';

export class MemoryRideSessionRepository implements RideSessionRepository {
	private sessions = new Map<string, RideSession>();

	async save(session: RideSession): Promise<Result<void>> {
		const existing = this.sessions.get(session.id);
		if (existing) {
			return sameSession(existing, session)
				? ok(undefined)
				: err(`Ride session ${session.id} already exists with different details.`);
		}
		this.sessions.set(session.id, structuredClone(session));
		return ok(undefined);
	}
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
