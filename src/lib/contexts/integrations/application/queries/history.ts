// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "how far did the import get?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { addDays, daysBetween, monthsBetween, type Day } from '../../domain/history';
import type { ConnectionStore, ImportStateStore } from '../../domain/ports';

/** How far the connected athlete's history import got, for the Settings card. */
export type ImportStatus = Readonly<{
	/** The first day asked for. */
	from: Day;
	/** The last day fully imported; null before the first window finished. */
	through: Day | null;
}>;

/** The import's progress as months and as a bar fraction, for the progress bar. */
export type ImportMonths = Readonly<{
	/** Whole calendar months imported so far. */
	done: number;
	/** Whole calendar months in the whole span, from the first day to today. */
	total: number;
	/** 0 to 1, by days, for the bar's width. */
	fraction: number;
}>;

/**
 * How far the import got, in months and as a bar fraction. `today` is the athlete's local
 * day; a span of zero days reads as complete when something was imported, empty otherwise.
 */
export function importMonths(status: ImportStatus, today: Day): ImportMonths {
	const totalDays = daysBetween(status.from, today);
	const doneDays = status.through ? daysBetween(status.from, status.through) : 0;
	return {
		done: status.through ? monthsBetween(status.from, status.through) : 0,
		total: monthsBetween(status.from, today),
		fraction: totalDays === 0 ? (status.through ? 1 : 0) : Math.min(1, doneDays / totalDays)
	};
}

/** How far the Intervals.icu history import got; null when not connected. */
export const readImportStatus =
	(store: ConnectionStore, state: ImportStateStore) => (): Result<ImportStatus | null> => {
		const connection = store.read();
		if (!connection.ok) return connection;
		const read = state.read();
		if (!read.ok) return read;
		const row = read.value;
		if (!connection.value || !row || row.athleteId !== connection.value.athleteId) return ok(null);
		return ok({ from: row.from, through: row.next > row.from ? addDays(row.next, -1) : null });
	};
