// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import {
	parseUtcDate,
	thresholdEntryId,
	utcMidnight,
	type ThresholdEntry
} from '../../../domain/thresholds';
import '../../../domain/events';

export type ThresholdEntryInput = Readonly<{
	sport: SportId;
	/** UTC `YYYY-MM-DD` from which the values apply. */
	effectiveFrom: string;
	ftp: number | null;
	paceSeconds: number | null;
	hr: number | null;
}>;

/** Plausible ranges catch typos such as an extra digit without judging the athlete. */
const ranges = {
	ftp: { min: 30, max: 2500, message: 'FTP must be from 30 to 2500 W.' },
	paceSeconds: {
		min: 60,
		max: 1800,
		message: 'Threshold pace must be from 1:00 to 30:00 per km.'
	},
	hr: { min: 60, max: 250, message: 'Threshold heart rate must be from 60 to 250 bpm.' }
} as const;

/**
 * Save the athlete's thresholds for one sport from a UTC date on. Only values that
 * sport can use are accepted, at least one is required, and the date cannot be in
 * the future. Saving the same sport and date again replaces that entry.
 */
export function RecordThresholdEntry(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: ThresholdEntryInput): Promise<Result<ThresholdEntry>> => {
		const sport = getSport(input.sport, registry);
		if (!sport.ok) return sport;
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const effectiveFrom = parseUtcDate(input.effectiveFrom);
		if (effectiveFrom === null) return err('Choose a valid start date.');
		if (effectiveFrom > utcMidnight(at)) return err('Choose today or an earlier date.');
		const usable = {
			ftp: sport.value.unit === 'watts',
			paceSeconds: sport.value.unit === 'pace',
			hr: sport.value.outdoorSensors.includes('hr')
		};
		for (const field of ['ftp', 'paceSeconds', 'hr'] as const) {
			const value = input[field];
			if (value === null) continue;
			if (!usable[field]) return err(`${sport.value.label} does not use this threshold.`);
			const range = ranges[field];
			if (!Number.isFinite(value) || value < range.min || value > range.max)
				return err(range.message);
		}
		if (input.ftp === null && input.paceSeconds === null && input.hr === null)
			return err('Enter at least one threshold.');
		const entry: ThresholdEntry = {
			id: thresholdEntryId(sport.value.id, effectiveFrom),
			sport: sport.value.id,
			effectiveFrom,
			ftp: input.ftp,
			paceSeconds: input.paceSeconds,
			hr: input.hr,
			enteredAt: at
		};
		const saved = await repo.save(entry);
		if (!saved.ok) return saved;
		bus.emit('ThresholdsChanged', { sport: entry.sport, from: effectiveFrom });
		return ok(entry);
	};
}
