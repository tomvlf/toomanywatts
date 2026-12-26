// SPDX-License-Identifier: Apache-2.0
/**
 * @file What this part needs from the outside: storage, the screen and the roads to follow. Tests use
 * simple stand-ins.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { CourseProfile, CourseSource } from './course-ride';
import type { RideSession } from './model';

export type { ClockPort } from '$lib/shared-kernel/types';

/**
 * Where saved ride sessions go, write-once. Production: the IndexedDB repository in
 * persistence (`riding.sessions`).
 */
export interface RideSessionRepository {
	/** Save once; an identical retry succeeds, but conflicting data for an ID fails. */
	save(session: RideSession): Promise<Result<void>>;
}

/** Find the session that produced a recording; null when none is stored (an import). */
export interface RideSessionReader {
	/** The ride that made this recording. */
	forRecording(recordingId: ID): Promise<Result<RideSession | null>>;
	/** Every stored session that ran this workout, in no particular order. */
	withWorkout(workoutId: ID): Promise<Result<RideSession[]>>;
	/**
	 * Every stored session that ran a workout, as { recordingId, workoutId } pairs.
	 * Read with key cursors on the existing indexes, not by loading full rows.
	 */
	workoutSessions(): Promise<Result<readonly { recordingId: ID; workoutId: ID }[]>>;
}

/**
 * One device-local, on/off cockpit choice: countdown beeps before each step change, or keeping
 * the screen on. A display setting, not training data, so it stays out of backups and the
 * local erase clears it. Never chosen reads as null.
 */
export interface CockpitChoiceStore {
	/** The choice; null when never made. */
	read(): Result<boolean | null>;
	/** Save the choice. */
	write(on: boolean): Result<void>;
}

/**
 * The rider's bike weight in kg for virtual shifting and the simulator, kept on this device
 * next to the cockpit choices: outside backups, cleared by the local erase. Never set reads
 * as null.
 */
export interface BikeWeightStore {
	/** The weight; null when never set. */
	read(): Result<number | null>;
	/** Save the weight. */
	write(kg: number): Result<void>;
}

/** A held screen wake lock; release is idempotent. */
export type ScreenWakeHold = Readonly<{ release(): void }>;

/**
 * Keep the display on during a ride, only after the rider opted in. The browser drops the
 * lock whenever the page is hidden; the hold takes it again when the page is visible, and
 * reports a failure to do so instead of throwing.
 */
export interface ScreenWakeGateway {
	/** Keep the screen on, and tell when that stops working. */
	hold(report: (message: string) => void): Promise<Result<ScreenWakeHold>>;
}

/**
 * One slice of a ride that is still recording, written about once a minute so a tab the
 * system kills keeps what was ridden. Each slice repeats the small ride header, so any one
 * of them describes the ride. Samples and points are generic: Analysis owns the sample shape
 * and Outdoor the GPS point.
 */
export type RideCheckpoint<Sample = unknown, Point = unknown> = Readonly<{
	/** `${sessionId}/${seq}`, seq zero-padded, so one key range reads a ride in order. */
	id: string;
	/** The ride it belongs to. */
	sessionId: ID;
	/** The number of the copy. */
	seq: number;
	/** When this slice was written, for the recovery prompt. */
	savedAt: number;
	/** The facts about the ride. */
	session: RideSession;
	/** When recording started: the saved activity's start time. */
	started: number;
	/** Whether it came from the simulator. */
	simulated: boolean;
	/** The calibration entered on the start form, applied when a recovered ride is saved. */
	thresholds: Readonly<{ ftp?: number; paceSeconds?: number; hr?: number }>;
	/** The samples and GPS points recorded since the previous slice. */
	samples: readonly Sample[];
	/** The GPS positions since the copy before. */
	points: readonly Point[];
}>;

/**
 * Device-local slices of rides that have not been saved yet. Not training data until saved,
 * so the store stays out of backups; the local erase clears it with the database.
 */
export interface RideCheckpointStore<Sample = unknown, Point = unknown> {
	/** Add one slice; resolves after it is committed. */
	append(checkpoint: RideCheckpoint<Sample, Point>): Promise<Result<void>>;
	/** Every readable slice of every unsaved ride, ordered by ID, and how many were unreadable. */
	list(): Promise<
		/** The copies, and how many could not be read. */
		Result<Readonly<{ slices: readonly RideCheckpoint<Sample, Point>[]; unreadable: number }>>
	>;
	/** Drop every slice of one ride, after it was saved or deliberately discarded. */
	forget(sessionId: ID): Promise<Result<void>>;
}

/**
 * Which rides are recording right now in some tab of this app, so another tab never offers
 * a live ride for recovery. A claim lasts until released or the tab closes.
 */
export interface LiveRides {
	/** Say that this ride is running here; the answer ends it. */
	claim(sessionId: ID): () => void;
	/** The rides that are running in any tab. */
	live(): Promise<Result<ReadonlySet<ID>>>;
}

/** Loads a course profile from where it is stored: a GPX route or one of the athlete's climbs. */
export interface CourseProfiles {
	/** Load one road. */
	load(source: CourseSource): Promise<Result<CourseProfile>>;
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
