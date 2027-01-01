// SPDX-License-Identifier: Apache-2.0
/**
 * @file Simple stand-ins for the browser and the storage, used by tests.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { RideSession } from './model';
import type {
	BikeWeightStore,
	CockpitChoiceStore,
	CourseProfiles,
	LiveRides,
	RideCheckpoint,
	RideCheckpointStore,
	RideSessionReader,
	RideSessionRepository,
	ScreenWakeGateway
} from './ports';
import { sportId } from '$lib/shared-kernel/sports';
import type { CourseProfile } from './course-ride';

/** In-memory fake of the ride session store for tests; write-once like the real one. */
export class MemoryRideSessionRepository implements RideSessionRepository, RideSessionReader {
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

	/** Finds the ride of a recording. */
	async forRecording(recordingId: string): Promise<Result<RideSession | null>> {
		const found = [...this.sessions.values()].find(
			(session) => session.recordingId === recordingId
		);
		return ok(found ? structuredClone(found) : null);
	}

	/** Lists the rides of one workout. */
	async withWorkout(workoutId: string): Promise<Result<RideSession[]>> {
		return ok(
			[...this.sessions.values()]
				.filter((session) => session.workout?.workoutId === workoutId)
				.map((session) => structuredClone(session))
		);
	}

	/** Lists which workouts were ridden. */
	async workoutSessions(): Promise<Result<readonly { recordingId: string; workoutId: string }[]>> {
		return ok(
			[...this.sessions.values()]
				.filter((session) => session.workout?.workoutId)
				.map((session) => ({
					recordingId: session.recordingId,
					workoutId: session.workout!.workoutId
				}))
		);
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
		left.plannedSessionId === right.plannedSessionId &&
		// The workout record is written once with the session, so a retry carries the same JSON.
		JSON.stringify(left.workout) === JSON.stringify(right.workout)
	);
}

/** In-memory cockpit choice for use-case tests; `saved` shows what was written. */
export function memoryChoiceStore(initial: boolean | null = null): CockpitChoiceStore & {
	/** What was saved last. */
	saved: boolean | null;
} {
	const store = {
		saved: initial,
		read: () => ok(store.saved),
		/** Remembers the choice. */
		write(on: boolean) {
			store.saved = on;
			return ok(undefined);
		}
	};
	return store;
}

/** In-memory screen wake lock: counts holds and releases; `refuse` fails the next hold. */
export function memoryScreenWake(): ScreenWakeGateway & {
	/** How often the screen was kept on. */
	held: number;
	/** How often it was let go. */
	released: number;
	/** The reason to refuse; null accepts. */
	refuse: string | null;
} {
	const wake = {
		held: 0,
		released: 0,
		refuse: null as string | null,
		/** Pretends to keep the screen on. */
		async hold() {
			if (wake.refuse) return err(wake.refuse);
			wake.held++;
			let done = false;
			return ok({
				/** Lets the screen go off again; a second call does nothing. */
				release() {
					if (done) return;
					done = true;
					wake.released++;
				}
			});
		}
	};
	return wake;
}

/**
 * In-memory checkpoint slices, cloned like IndexedDB. Set `fail` to refuse the next writes
 * with that message; `rows` shows what is stored.
 */
export function memoryCheckpointStore<Sample = unknown, Point = unknown>(): RideCheckpointStore<
	Sample,
	Point
> & { rows: Map<string, RideCheckpoint<Sample, Point>>; fail: string | null } {
	const store = {
		rows: new Map<string, RideCheckpoint<Sample, Point>>(),
		fail: null as string | null,
		/** Adds seconds to the safety copy. */
		async append(checkpoint: RideCheckpoint<Sample, Point>) {
			if (store.fail) return err(store.fail);
			if (store.rows.has(checkpoint.id)) return err(`Checkpoint ${checkpoint.id} already exists.`);
			store.rows.set(checkpoint.id, structuredClone(checkpoint));
			return ok(undefined);
		},
		/** The rides that were not finished. */
		async list() {
			if (store.fail) return err(store.fail);
			return ok({
				slices: [...store.rows.values()]
					.sort((left, right) => (left.id < right.id ? -1 : 1))
					.map((row) => structuredClone(row)),
				unreadable: 0
			});
		},
		/** Removes the safety copy of a ride. */
		async forget(sessionId: string) {
			if (store.fail) return err(store.fail);
			for (const row of [...store.rows.values()])
				if (row.sessionId === sessionId) store.rows.delete(row.id);
			return ok(undefined);
		}
	};
	return store;
}

/** In-memory live ride claims, as one browser's tabs would share them. */
export function memoryLiveRides(): LiveRides & { claims: Set<string> } {
	const rides = {
		claims: new Set<string>(),
		/** Notes that a ride is running; the function it gives back ends that. */
		claim(sessionId: string) {
			rides.claims.add(sessionId);
			return () => void rides.claims.delete(sessionId);
		},
		/** The rides that are running now. */
		async live(): Promise<Result<ReadonlySet<string>>> {
			return ok(new Set(rides.claims));
		}
	};
	return rides;
}

/** In-memory bike weight store for use-case tests; never set reads as null. */
export function memoryBikeWeightStore(initial: number | null = null): BikeWeightStore & {
	/** What was saved last. */
	saved: number | null;
} {
	const store = {
		saved: initial,
		read: () => ok(store.saved),
		/** Remembers the weight of the bike. */
		write(kg: number) {
			store.saved = kg;
			return ok(undefined);
		}
	};
	return store;
}

/** In-memory CourseProfiles for use-case tests: unknown sources are refused, never invented. */
export function memoryCourseProfiles(profiles: readonly CourseProfile[]): CourseProfiles {
	return {
		/** The height profile of a course the test prepared. */
		async load(source) {
			const found = profiles.find(
				(profile) => profile.source.kind === source.kind && profile.source.id === source.id
			);
			return found ? ok(found) : err('This course is no longer stored.');
		}
	};
}
