// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves the thresholds the athlete types, after checking them.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import {
	keptOrigins,
	parseUtcDate,
	thresholdEntryId,
	utcMidnight,
	type ThresholdEntry
} from '../../../domain/thresholds';
import { FTP_RANGE } from '../../../domain/ftp-estimate';
import { CSS_RANGE } from '../../../domain/css-estimate';
import '../../../domain/events';

/** One dated threshold entry as the Athlete form submits it; blank fields stay null. */
export type ThresholdEntryInput = Readonly<{
	/** The sport. */
	sport: SportId;
	/** UTC `YYYY-MM-DD` from which the values apply. */
	effectiveFrom: string;
	/** The power the athlete can hold for about an hour, in watts; null when left blank. */
	ftp: number | null;
	/** The pace they can hold for about an hour, in seconds per kilometre; null when left blank. */
	paceSeconds: number | null;
	/** Their heart rate at that effort; null when left blank. */
	hr: number | null;
	/** Body weight in kg; optional and valid for every sport. */
	weightKg?: number | null;
}>;

/** Plausible ranges catch typos such as an extra digit without judging the athlete. */
const ranges = {
	ftp: { ...FTP_RANGE, message: 'FTP must be from 30 to 2500 W.' },
	paceSeconds: {
		min: 60,
		max: 1800,
		message: 'Threshold pace must be from 1:00 to 30:00 per km.'
	},
	hr: { min: 60, max: 250, message: 'Threshold heart rate must be from 60 to 250 bpm.' },
	weightKg: { min: 30, max: 250, message: 'Body weight must be from 30 to 250 kg.' }
} as const;

/**
 * Check one entry against the sport and the clock without saving it: only values that
 * sport can use, each in its plausible range, at least one, and a start date that is not
 * in the future. The Athlete page preview and the save use the same rules.
 */
export function checkThresholdEntry(
	input: ThresholdEntryInput,
	now: number,
	registry: SportRegistry = SPORTS
): Result<Omit<ThresholdEntry, 'enteredAt'>> {
	const sport = getSport(input.sport, registry);
	if (!sport.ok) return sport;
	if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
	const effectiveFrom = parseUtcDate(input.effectiveFrom);
	if (effectiveFrom === null) return err('Choose a valid start date.');
	if (effectiveFrom > utcMidnight(now)) return err('Choose today or an earlier date.');
	const usable = {
		ftp: sport.value.unit === 'watts',
		paceSeconds: sport.value.unit === 'pace',
		hr: sport.value.outdoorSensors.includes('hr')
	};
	for (const field of ['ftp', 'paceSeconds', 'hr'] as const) {
		const value = input[field];
		if (value === null) continue;
		if (!usable[field]) return err(`${sport.value.label} does not use this threshold.`);
		const range =
			field === 'paceSeconds' && sport.value.id === 'swim'
				? { ...CSS_RANGE, message: 'CSS must be from 0:50 to 4:00 per 100 m.' }
				: ranges[field];
		if (!Number.isFinite(value) || value < range.min || value > range.max)
			return err(range.message);
	}
	const weightKg = input.weightKg ?? null;
	if (weightKg !== null) {
		const range = ranges.weightKg;
		if (!Number.isFinite(weightKg) || weightKg < range.min || weightKg > range.max)
			return err(range.message);
	}
	if (input.ftp === null && input.paceSeconds === null && input.hr === null && weightKg === null)
		return err('Enter at least one threshold.');
	return ok({
		id: thresholdEntryId(sport.value.id, effectiveFrom),
		sport: sport.value.id,
		effectiveFrom,
		ftp: input.ftp,
		paceSeconds: input.paceSeconds,
		hr: input.hr,
		...(weightKg !== null && { weightKg: Math.round(weightKg * 10) / 10 })
	});
}

/**
 * Save the athlete's thresholds for one sport from a UTC date on (see checkThresholdEntry).
 * Saving the same sport and date again replaces that entry; an estimate the caller carried
 * over unchanged stays marked as an estimate, so estimation keeps maintaining it.
 */
export function RecordThresholdEntry(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: ThresholdEntryInput): Promise<Result<ThresholdEntry>> => {
		const at = clock.now();
		const checked = checkThresholdEntry(input, at, registry);
		if (!checked.ok) return checked;
		let stored: ThresholdEntry | undefined;
		try {
			stored = await repo.get(checked.value.id);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
		const entry: ThresholdEntry = {
			...checked.value,
			enteredAt: at,
			...keptOrigins(checked.value, stored)
		};
		const saved = await repo.save(entry);
		if (!saved.ok) return saved;
		const same = (['ftp', 'paceSeconds', 'hr'] as const).every(
			(field) => entry[field] === (stored?.[field] ?? null)
		);
		if (same) bus.emit('WeightsChanged', { days: 1 });
		else bus.emit('ThresholdsChanged', { sport: entry.sport, from: entry.effectiveFrom });
		return ok(entry);
	};
}
