// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';
import type { RideSessionRepository } from './ports';
import { sportId } from '$lib/shared-kernel/sports';

export class MemoryRideSessionRepository implements RideSessionRepository {
	private sessions = new Map<string, RideSession>();

	/** Mirror write-once storage in use-case tests, including the distinction between retries and edits. */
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

/** Compare links and execution details after normalizing legacy sport omissions. */
function sameSession(left: RideSession, right: RideSession): boolean {
	return (
		left.id === right.id &&
		left.recordingId === right.recordingId &&
		left.mode === right.mode &&
		sportId(left.sport) === sportId(right.sport) &&
		left.trackId === right.trackId &&
		left.planId === right.planId &&
		left.plannedSessionId === right.plannedSessionId
	);
}
