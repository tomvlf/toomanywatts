// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import {
	thresholdEntryId,
	utcDate,
	utcMidnight,
	type ThresholdEntry
} from '../../../domain/thresholds';
import '../../../domain/events';

/** One reviewed estimate the athlete chose to keep. */
export type EstimatedFtpInput = Readonly<{
	/** UTC midnight from which the estimate applies. */
	effectiveFrom: number;
	ftp: number;
}>;

/** What saving the reviewed estimates did; a date with a typed FTP is never touched. */
export type EstimatedFtpOutcome = Readonly<{ saved: number; kept: number }>;

/**
 * Save the FTP estimates the athlete reviewed as dated history entries marked as
 * estimates, then announce one change from the earliest date so the background
 * analysis scores those activities once. An entry already holding an FTP on the same
 * date keeps it; an entry holding only other thresholds keeps them and gains the FTP.
 * Everything is validated before anything is written.
 */
export function RecordEstimatedFtpHistory(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: {
		sport: SportId;
		estimates: readonly EstimatedFtpInput[];
	}): Promise<Result<EstimatedFtpOutcome>> => {
		const sport = getSport(input.sport, registry);
		if (!sport.ok) return sport;
		if (sport.value.unit !== 'watts') return err(`${sport.value.label} does not use FTP.`);
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		if (!input.estimates.length) return err('Choose at least one estimate.');
		for (const { effectiveFrom, ftp } of input.estimates) {
			if (!Number.isFinite(effectiveFrom) || utcMidnight(effectiveFrom) !== effectiveFrom)
				return err('An estimate has an invalid start date.');
			if (effectiveFrom > utcMidnight(now)) return err('An estimate starts in the future.');
			if (!Number.isInteger(ftp) || ftp < 30 || ftp > 2500)
				return err(`The estimate from ${utcDate(effectiveFrom)} is not from 30 to 2500 W.`);
		}
		let saved = 0;
		let kept = 0;
		let from = Infinity;
		for (const { effectiveFrom, ftp } of input.estimates) {
			const id = thresholdEntryId(sport.value.id, effectiveFrom);
			let existing: ThresholdEntry | undefined;
			try {
				existing = await repo.get(id);
			} catch (error) {
				return err(`Cannot read your threshold history: ${String(error)}`);
			}
			if (existing && existing.ftp !== null) {
				kept++;
				continue;
			}
			const result = await repo.save({
				id,
				sport: sport.value.id,
				effectiveFrom,
				ftp,
				paceSeconds: existing?.paceSeconds ?? null,
				hr: existing?.hr ?? null,
				enteredAt: now,
				ftpOrigin: 'estimate'
			});
			if (!result.ok) {
				// Announce what was saved before the failure, so it is analyzed all the same.
				if (saved) bus.emit('ThresholdsChanged', { sport: sport.value.id, from });
				return result;
			}
			saved++;
			from = Math.min(from, effectiveFrom);
		}
		if (saved) bus.emit('ThresholdsChanged', { sport: sport.value.id, from });
		return ok({ saved, kept });
	};
}
