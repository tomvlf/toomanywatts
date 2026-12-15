// SPDX-License-Identifier: Apache-2.0
export type { SessionSavedEvent } from '../domain/events';
export type { RideSession } from '../domain/model';
export type { RunStep, RunTarget, WorkoutLap, WorkoutRecord } from '../domain/workout-run';
/** Device packet at a millisecond timestamp. Speed is km/h; null channels convey no new reading. */
export type Telemetry = {
	at: number;
	power: number | null;
	speed: number | null;
	cadence: number | null;
	hr: number | null;
};
