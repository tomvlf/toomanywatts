// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings resting heart rate, heart rate variability and sleep from Intervals.icu.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import { localDay, type Day } from '../../domain/history';
import { wellnessFrom } from '../../domain/wellness';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	MorningReadings,
	RideInProgress
} from '../../domain/ports';

/**
 * Bring resting heart rate, HRV and sleep from Intervals.icu into Analysis's morning
 * readings: the last 60 days on the first run, then at least the last seven days again. One
 * request per run; a failure (offline, refused key, rate limit) is returned as it is, for
 * the sync to report, never retried here. Returns the days Analysis stored or changed.
 */
export const ImportWellness =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key. */
		store: ConnectionStore;
		/** Stores the readings. */
		morning: MorningReadings;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (): Promise<Result<readonly Day[]>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const today = localDay(deps.clock.now());
		const newest = await deps.morning.newestDay();
		if (!newest.ok) return newest;
		const days = await deps.gateway.wellness(
			linked.value,
			wellnessFrom(today, newest.value),
			today
		);
		if (!days.ok) return days;
		return deps.morning.record(days.value);
	};
