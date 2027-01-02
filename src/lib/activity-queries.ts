// SPDX-License-Identifier: Apache-2.0
/** What the activity page reads about a saved ride: its course, its workout and earlier rides of it. */
import { libraryName } from './shared-kernel/library-name';
import { application } from './composition';
import { err, ok, type Result } from './shared-kernel/types';
import { type WorkoutRecord } from './contexts/riding/application/use-cases/RunWorkout';
import type { CourseSource } from './contexts/riding/domain/course-ride';
import { rideSessionReader } from './contexts/persistence/infrastructure/repositories/ride-session.idb';
import {
	readSessionWorkout,
	readWorkoutRides
} from './contexts/riding/application/queries/session-workout';
import { readSessionCourse } from './contexts/riding/application/queries/session-course';
import type { EarlierRide } from './contexts/analysis/application/queries/activity-detail';
import type { LapStats } from './contexts/analysis/application/queries/activity-streams';
import type { RunStep } from './contexts/riding/application/dto';
import { loadWorkoutPlan } from './ride-facades';

/** The route or climb a saved ride followed, by ID; null for an import or a ride without one. */
export function readRideCourse(recordingId: string): Promise<Result<CourseSource | null>> {
	return readSessionCourse(rideSessionReader())(recordingId);
}

/** The workout a saved ride followed, as its activity page shows it. */
export type RideWorkout = Readonly<{
	/** What the rider did: the laps, the changes in intensity and the target of each second. */
	record: WorkoutRecord;
	/** Null when the workout is no longer on this device or in the library. */
	name: string | null;
	/** The prescribed steps, resolved with the FTP the ride used; null when unavailable. */
	steps: readonly RunStep[] | null;
	/** Why the name or steps are missing, if they are. */
	problem: string | null;
}>;

/**
 * Find the workout a recording's ride followed and resolve its prescription with the FTP
 * that ride used. Null for an import or a ride without a workout. A workout deleted since
 * still shows its recorded laps; only its name and prescribed steps are missing then.
 */
export async function readRideWorkout(recordingId: string): Promise<Result<RideWorkout | null>> {
	const found = await readSessionWorkout(rideSessionReader())(recordingId);
	if (!found.ok) return found;
	if (!found.value) return ok(null);
	const record = found.value;
	const [described, plan] = await Promise.all([
		application().then((app) => app.get(record.workoutId)),
		loadWorkoutPlan(record.workoutId, record.ftp)
	]);
	const name = described.ok ? libraryName(described.value.id, described.value.name) : null;
	const problem = !plan.ok ? plan.error : !described.ok ? described.error : null;
	return ok({ record, name, steps: plan.ok ? plan.value.steps : null, problem });
}

/** Earlier rides of the workout a ride followed, and the newest one's step averages. */
export type EarlierWorkoutRides = Readonly<{
	/** Newest first, at most a handful. */
	rides: EarlierRide[];
	/** The newest earlier ride's laps; null when there is none. */
	previous: Readonly<{
		/** The recording to open. */
		id: string;
		/** When it was ridden, in Unix milliseconds. */
		recordedAt: number;
		/** The steps as they were ridden. */
		laps: WorkoutRecord['laps'];
		/** Null when that ride was saved before per-sample steps were kept, or on `error`. */
		stats: (LapStats | null)[] | null;
		/** Why the step averages could not be read; null when nothing went wrong. */
		error: string | null;
	}> | null;
}>;

/**
 * Find the earlier rides of a workout: riding knows which rides ran it, analysis which of
 * them came before this one. The newest one's samples are read once more for its step
 * averages; the worker then reloads this ride on its next request.
 */
export async function readEarlierWorkoutRides(
	recordingId: string,
	workoutId: string
): Promise<Result<EarlierWorkoutRides>> {
	try {
		const found = await readWorkoutRides(rideSessionReader())(workoutId);
		if (!found.ok) return found;
		const app = await application();
		const rides = await app.earlierRides(
			recordingId,
			found.value.map((ride) => ride.recordingId)
		);
		if (!rides.ok) return rides;
		const newest = rides.value[0];
		const record = newest && found.value.find((ride) => ride.recordingId === newest.id)?.workout;
		if (!newest || !record) return ok({ rides: rides.value, previous: null });
		let stats: (LapStats | null)[] | null = null;
		let error: string | null = null;
		if (record.steps) {
			const opened = await app.openActivityStreams(newest.id, {
				targetWatts: record.targetWatts,
				steps: record.steps
			});
			const laps = !opened.ok
				? opened
				: opened.value
					? await opened.value.laps(record.laps.map((lap) => lap.index))
					: err('That ride has no stored samples.');
			if (laps.ok) stats = laps.value;
			else error = laps.error;
		}
		return ok({
			rides: rides.value,
			previous: { id: newest.id, recordedAt: newest.recordedAt, laps: record.laps, stats, error }
		});
	} catch (error) {
		return err(`Cannot read the earlier rides of this workout: ${String(error)}`);
	}
}
