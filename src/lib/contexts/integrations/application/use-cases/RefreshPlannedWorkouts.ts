// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the planned workouts from Intervals.icu.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { localDay } from '../../domain/history';
import { PLANNED_FRESH_MS, plannedRange, type PlannedCalendar } from '../../domain/planned';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	PlannedStore,
	RideInProgress
} from '../../domain/ports';
import '../../domain/events';

/**
 * Fetch the workouts planned on Intervals.icu from last week to eight weeks ahead and keep
 * them on this device, replacing the previous copy only once the new one arrived. They are
 * shown read-only beside the coach's plan; the coach never reads or changes them.
 * A background run reuses a copy younger than PLANNED_FRESH_MS instead of spending a request
 * (owner decision 2026-12-31, sync efficiency); `force` always fetches, as the Calendar's
 * own Refresh button does.
 */
export const RefreshPlannedWorkouts =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key. */
		store: ConnectionStore;
		/** Keeps the copy of the planned workouts. */
		planned: PlannedStore;
		/** Announces that there is a new copy. */
		bus: EventBus;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (input: { force?: boolean } = {}): Promise<Result<PlannedCalendar>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const now = deps.clock.now();
		if (!input.force) {
			const stored = deps.planned.read();
			if (!stored.ok) return stored;
			const copy = stored.value;
			if (
				copy &&
				copy.athleteId === linked.value.athleteId &&
				now - copy.fetchedAt < PLANNED_FRESH_MS
			)
				return ok(copy);
		}
		const { oldest, newest } = plannedRange(localDay(now));
		const fetched = await deps.gateway.plannedWorkouts(linked.value, oldest, newest);
		if (!fetched.ok) return fetched;
		const calendar: PlannedCalendar = {
			athleteId: linked.value.athleteId,
			fetchedAt: now,
			oldest,
			newest,
			workouts: fetched.value
		};
		const kept = deps.planned.write(calendar);
		if (!kept.ok) return kept;
		deps.bus.emit('IntervalsPlannedRefreshed', { oldest, newest, count: fetched.value.length });
		return ok(calendar);
	};
