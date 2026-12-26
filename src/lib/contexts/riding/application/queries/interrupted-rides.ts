// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds rides that were cut off, for example because the phone closed the app, so the athlete can
 * still save them.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { Observation } from '../../../analysis/application/dto';
import type { TrackPoint } from '../../../outdoor/application/dto';
import type { LiveRides, RideCheckpoint, RideCheckpointStore } from '../../domain/ports';

/** A ride whose tab closed or was killed before it was saved, rebuilt from its slices. */
export type InterruptedRide = Readonly<{
	/** The ride: its sport, its workout and so on. */
	session: RideCheckpoint['session'];
	/** The start, in Unix milliseconds. */
	started: number;
	/** Whether it came from the simulator. */
	simulated: boolean;
	/** The thresholds at the start. */
	thresholds: RideCheckpoint['thresholds'];
	/** The readings of every second. */
	samples: Observation[];
	/** The GPS positions. */
	points: TrackPoint[];
	/** When the newest slice was written: the last moment this ride is known to have run. */
	savedAt: number;
}>;

/**
 * List unsaved rides that no tab is recording any more, newest first. Slices are read in key
 * order, so each ride's samples and points come back in the order they were recorded. A damaged
 * slice is reported and left out: the rest of the rides can still be saved.
 */
export function readInterruptedRides(
	store: RideCheckpointStore<Observation, TrackPoint>,
	live: LiveRides,
	report: (message: string) => void
) {
	return async (): Promise<Result<InterruptedRide[]>> => {
		const [rows, running] = await Promise.all([store.list(), live.live()]);
		if (!rows.ok) return rows;
		if (!running.ok) return running;
		if (rows.value.unreadable) report('Part of an unsaved ride is unreadable and was left out.');
		const rides = new Map<string, InterruptedRide>();
		for (const row of rows.value.slices) {
			if (running.value.has(row.sessionId)) continue;
			const ride = rides.get(row.sessionId) ?? {
				session: row.session,
				started: row.started,
				simulated: row.simulated,
				thresholds: row.thresholds,
				samples: [],
				points: [],
				savedAt: row.savedAt
			};
			// Append item by item: a spread of a very long slice could overflow the call stack.
			for (const sample of row.samples) ride.samples.push(sample);
			for (const point of row.points) ride.points.push(point);
			rides.set(row.sessionId, { ...ride, savedAt: Math.max(ride.savedAt, row.savedAt) });
		}
		return ok([...rides.values()].sort((left, right) => right.savedAt - left.savedAt));
	};
}
