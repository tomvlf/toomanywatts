// SPDX-License-Identifier: Apache-2.0
/**
 * @file What other parts of the app may know about rides.
 */

export {
	COURSE_KINDS,
	isCourseKind,
	type CourseKind,
	type CourseSource
} from '../domain/course-ride';
export type { SessionSavedEvent } from '../domain/events';
export type { RideSession } from '../domain/model';
export type { RunStep, RunTarget, WorkoutLap, WorkoutRecord } from '../domain/workout-run';
/** Device packet at a millisecond timestamp. Speed is km/h; null channels convey no new reading. */
export type Telemetry = {
	/** The moment, in Unix milliseconds. */
	at: number;
	/** Watts. */
	power: number | null;
	/** Kilometres per hour. */
	speed: number | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: number | null;
	/** Heartbeats per minute. */
	hr: number | null;
};
