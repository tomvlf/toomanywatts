// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves an estimated threshold pace after the athlete has accepted it.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import { PACE_RANGE } from '../../../domain/pace-estimate';
import { CSS_RANGE } from '../../../domain/css-estimate';
import { thresholdEntryId, utcMidnight, type ThresholdEntry } from '../../../domain/thresholds';
import '../../../domain/events';

/** One reviewed pace estimate the athlete chose to keep. */
export type EstimatedPaceInput = Readonly<{
	/** The sport. */
	sport: SportId;
	/** UTC midnight from which the estimate applies. */
	effectiveFrom: number;
	/** Whole seconds per kilometre. */
	paceSeconds: number;
}>;

/** Saved, or kept because a typed pace already holds that date. */
export type EstimatedPaceOutcome = Readonly<{ saved: boolean }>;

/**
 * Save a threshold pace estimate the athlete reviewed as a dated entry marked as an
 * estimate, then announce the change so background analysis scores rTSS from that date.
 * A typed pace on the same date is never replaced; other thresholds on that date stay.
 */
export function RecordEstimatedPace(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: EstimatedPaceInput): Promise<Result<EstimatedPaceOutcome>> => {
		const sport = getSport(input.sport, registry);
		if (!sport.ok) return sport;
		if (sport.value.unit !== 'pace')
			return err(`${sport.value.label} does not use threshold pace.`);
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		const { effectiveFrom, paceSeconds } = input;
		if (!Number.isFinite(effectiveFrom) || utcMidnight(effectiveFrom) !== effectiveFrom)
			return err('The estimate has an invalid start date.');
		if (effectiveFrom > utcMidnight(now)) return err('The estimate starts in the future.');
		const range = sport.value.id === 'swim' ? CSS_RANGE : PACE_RANGE;
		if (!Number.isInteger(paceSeconds) || paceSeconds < range.min || paceSeconds > range.max)
			return err('The estimated pace is outside the plausible range.');
		const id = thresholdEntryId(sport.value.id, effectiveFrom);
		let existing: ThresholdEntry | undefined;
		try {
			existing = await repo.get(id);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
		if (existing && existing.paceSeconds !== null && existing.paceOrigin !== 'estimate')
			return ok({ saved: false });
		const saved = await repo.save({
			id,
			sport: sport.value.id,
			effectiveFrom,
			ftp: existing?.ftp ?? null,
			paceSeconds,
			hr: existing?.hr ?? null,
			...(existing?.weightKg != null && { weightKg: existing.weightKg }),
			enteredAt: now,
			...(existing?.ftpOrigin && { ftpOrigin: existing.ftpOrigin }),
			...(existing?.hrOrigin && { hrOrigin: existing.hrOrigin }),
			paceOrigin: 'estimate'
		});
		if (!saved.ok) return saved;
		bus.emit('ThresholdsChanged', { sport: sport.value.id, from: effectiveFrom });
		return ok({ saved: true });
	};
}
