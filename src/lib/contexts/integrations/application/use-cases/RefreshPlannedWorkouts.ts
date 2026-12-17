// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { localDay } from '../../domain/history';
import { plannedRange, type PlannedCalendar } from '../../domain/planned';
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
 */
export const RefreshPlannedWorkouts =
	(deps: {
		gateway: IntervalsGateway;
		store: ConnectionStore;
		planned: PlannedStore;
		bus: EventBus;
		clock: Clock;
		riding: RideInProgress;
	}) =>
	async (): Promise<Result<PlannedCalendar>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const now = deps.clock.now();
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
