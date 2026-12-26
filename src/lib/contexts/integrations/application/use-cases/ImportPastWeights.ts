// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the athlete's older weights from Intervals.icu, so that watts per kilo are right for past
 * rides too.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { localDay } from '../../domain/history';
import { keptWeights, weightYears, type Weighing } from '../../domain/weights';
import type {
	Clock,
	ConnectionStore,
	IntervalsGateway,
	PastWeights,
	RideInProgress,
	WeightImportStore
} from '../../domain/ports';

/**
 * Bring the weights of the last ten years from Intervals.icu into Analysis, each on its own
 * day, once per connection. ImportThresholds keeps the current weight up to date; this fills
 * the days before. Nothing is saved until every year is in, so a failure or a ride that starts
 * leaves it for the next sync. Returns how many days got a weight, or null when there was
 * nothing to do or a ride cut in.
 */
export const ImportPastWeights =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key. */
		store: ConnectionStore;
		/** Stores the weights. */
		pastWeights: PastWeights;
		/** Remembers that this was already done. */
		weightImport: WeightImportStore;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (): Promise<Result<number | null>> => {
		if (deps.riding()) return err('Intervals.icu waits until the ride ends.');
		const linked = deps.store.read();
		if (!linked.ok) return linked;
		if (!linked.value) return err('Connect Intervals.icu in Settings first.');
		const { athleteId, connectedAt } = linked.value;
		const done = deps.weightImport.read();
		if (!done.ok) return done;
		if (done.value?.athleteId === athleteId && done.value.connectedAt === connectedAt)
			return ok(null);
		const weighings: Weighing[] = [];
		for (const { oldest, newest } of weightYears(localDay(deps.clock.now()))) {
			if (deps.riding()) return ok(null);
			const year = await deps.gateway.weights(linked.value, oldest, newest);
			if (!year.ok) return year;
			weighings.push(...year.value);
		}
		if (deps.riding()) return ok(null);
		const saved = await deps.pastWeights.record(
			keptWeights(weighings).map(({ day, kg }) => ({ day, weightKg: kg }))
		);
		if (!saved.ok) return saved;
		const marked = deps.weightImport.write({ athleteId, connectedAt });
		return marked.ok ? saved : marked;
	};
