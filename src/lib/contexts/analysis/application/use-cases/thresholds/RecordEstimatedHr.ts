// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves an estimated threshold heart rate after the athlete has accepted it.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import { HR_RANGE } from '../../../domain/hr-estimate';
import { thresholdEntryId, utcMidnight, type ThresholdEntry } from '../../../domain/thresholds';
import '../../../domain/events';

/** One reviewed threshold heart rate estimate the athlete chose to keep. */
export type EstimatedHrInput = Readonly<{
	/** The sport. */
	sport: SportId;
	/** UTC midnight from which the estimate applies. */
	effectiveFrom: number;
	/** Whole bpm. */
	hr: number;
}>;

/** Saved, or kept because a typed heart rate already holds that date. */
export type EstimatedHrOutcome = Readonly<{ saved: boolean }>;

/**
 * Save a threshold heart rate estimate the athlete reviewed as a dated entry marked as
 * an estimate, then announce the change so background analysis scores hrTSS from that
 * date. A typed heart rate on the same date is never replaced; other values on that
 * date stay.
 */
export function RecordEstimatedHr(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: EstimatedHrInput): Promise<Result<EstimatedHrOutcome>> => {
		const sport = getSport(input.sport, registry);
		if (!sport.ok) return sport;
		if (!sport.value.outdoorSensors.includes('hr'))
			return err(`${sport.value.label} does not use heart rate.`);
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		const { effectiveFrom, hr } = input;
		if (!Number.isFinite(effectiveFrom) || utcMidnight(effectiveFrom) !== effectiveFrom)
			return err('The estimate has an invalid start date.');
		if (effectiveFrom > utcMidnight(now)) return err('The estimate starts in the future.');
		if (!Number.isInteger(hr) || hr < HR_RANGE.min || hr > HR_RANGE.max)
			return err('The estimated heart rate is outside the plausible range.');
		const id = thresholdEntryId(sport.value.id, effectiveFrom);
		let existing: ThresholdEntry | undefined;
		try {
			existing = await repo.get(id);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
		if (existing && existing.hr !== null && existing.hrOrigin !== 'estimate')
			return ok({ saved: false });
		const saved = await repo.save({
			id,
			sport: sport.value.id,
			effectiveFrom,
			ftp: existing?.ftp ?? null,
			paceSeconds: existing?.paceSeconds ?? null,
			hr,
			...(existing?.weightKg != null && { weightKg: existing.weightKg }),
			enteredAt: now,
			...(existing?.ftpOrigin && { ftpOrigin: existing.ftpOrigin }),
			...(existing?.paceOrigin && { paceOrigin: existing.paceOrigin }),
			hrOrigin: 'estimate'
		});
		if (!saved.ok) return saved;
		bus.emit('ThresholdsChanged', { sport: sport.value.id, from: effectiveFrom });
		return ok({ saved: true });
	};
}
