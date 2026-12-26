// SPDX-License-Identifier: Apache-2.0
/**
 * @file Changes one value, such as the FTP, on one date.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import {
	parseUtcDate,
	thresholdEntryId,
	withThresholdValue,
	type ThresholdEntry,
	type ThresholdValueField
} from '../../../domain/thresholds';
import { checkThresholdEntry } from './RecordThresholdEntry';
import '../../../domain/events';

/** One value of one dated entry, as an Athlete sheet edits it; null clears it. */
export type ThresholdEditInput = Readonly<{
	/** The sport. */
	sport: SportId;
	/** UTC `YYYY-MM-DD` of the entry. */
	effectiveFrom: string;
	/** Which value. */
	field: ThresholdValueField;
	/** The new value; null takes it away. */
	value: number | null;
}>;

/**
 * Set or clear one value on one date and leave the date's other values, with their origin,
 * as they are stored now. Clearing the last value removes the entry. Returns what is stored
 * afterwards: the entry, or null when none is left.
 */
export function EditThreshold(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus,
	registry: SportRegistry = SPORTS
) {
	return async (input: ThresholdEditInput): Promise<Result<ThresholdEntry | null>> => {
		const { field } = input;
		const now = clock.now();
		let value = input.value;
		if (value !== null) {
			const none = { ftp: null, paceSeconds: null, hr: null, weightKg: null };
			const { sport, effectiveFrom } = input;
			const checked = checkThresholdEntry(
				{ sport, effectiveFrom, ...none, [field]: value },
				now,
				registry
			);
			if (!checked.ok) return checked;
			value = checked.value[field] ?? null;
		}
		const sport = getSport(input.sport, registry);
		if (!sport.ok) return sport;
		const from = parseUtcDate(input.effectiveFrom);
		if (from === null) return err('Choose a valid start date.');
		const id = thresholdEntryId(sport.value.id, from);
		let existing: ThresholdEntry | undefined;
		try {
			existing = await repo.get(id);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
		if (value === null && existing?.[field] == null)
			return err('This threshold entry no longer exists.');
		const base: ThresholdEntry = existing ?? {
			id,
			sport: sport.value.id,
			effectiveFrom: from,
			ftp: null,
			paceSeconds: null,
			hr: null,
			enteredAt: now
		};
		const next = withThresholdValue(base, field, value, now);
		const stored = next ? await repo.save(next) : await repo.remove(id);
		if (!stored.ok) return stored;
		if (field === 'weightKg') bus.emit('WeightsChanged', { days: 1 });
		else bus.emit('ThresholdsChanged', { sport: sport.value.id, from });
		return ok(next);
	};
}
