// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out which thresholds and weights from Intervals.icu are new here.
 */

import type { Day } from './history';

/** One dated cycling calibration as Analysis keeps it; null says nothing about that value. */
export type DatedThreshold = Readonly<{
	/** The day they apply from. */
	day: Day;
	/** The power the athlete can hold for about an hour, in watts. */
	ftp: number | null;
	/** The pace the athlete can hold for about an hour, in seconds per kilometre. */
	paceSeconds: number | null;
	/** The heart rate at that effort. */
	hr: number | null;
	/** The athlete's weight in kilos. */
	weightKg: number | null;
}>;

/** What Intervals.icu reports now: cycling FTP, and the newest weighed day. */
export type RemoteThresholds = Readonly<{
	/** Threshold power there; null when none is set. */
	ftp: number | null;
	/** The newest weight there; null when there is none. */
	weight: Readonly<{ day: Day; kg: number }> | null;
}>;

/** What one value's update did: saved as of a day, already in effect, or absent remotely. */
export type ThresholdChange =
	/** It was new and has been saved. */
	| Readonly<{ kind: 'saved'; value: number; day: Day }>
	/** It was already the same here. */
	| Readonly<{ kind: 'unchanged'; value: number }>
	/** The website has no value. */
	| Readonly<{ kind: 'missing' }>;

/**
 * A background run reuses the last FTP seen on Intervals.icu while its marker is younger
 * than this, instead of spending a request every run (owner decision 2026-12-31, sync
 * efficiency). The athlete's own Update in Settings always fetches.
 */
export const THRESHOLDS_FRESH_MS = 6 * 3_600_000;

/** A weight with one decimal. */
const roundWeight = (kg: number) => Math.round(kg * 10) / 10;

/** The newest value at or before a day, from entries in any order. */
function inEffect(
	entries: readonly DatedThreshold[],
	day: Day,
	pick: (entry: DatedThreshold) => number | null
): number | null {
	let found: DatedThreshold | null = null;
	for (const entry of entries)
		if (pick(entry) !== null && entry.day <= day && (!found || entry.day > found.day))
			found = entry;
	return found ? pick(found) : null;
}

/**
 * The entries to save so the local history agrees with Intervals.icu: FTP from today, body
 * weight from the day it was weighed. A value already in effect on that day is left alone,
 * so a repeated refresh saves nothing. An entry the athlete already has on that day keeps
 * its other values: only FTP or weight is replaced, never the pace or heart rate beside it.
 */
export function thresholdUpdates(
	history: readonly DatedThreshold[],
	/** Body weight in effect on the remote weighing day, from entries of any sport. */
	currentWeight: number | null,
	remote: RemoteThresholds,
	today: Day
): Readonly<{ writes: DatedThreshold[]; ftp: ThresholdChange; weight: ThresholdChange }> {
	const writes = new Map<Day, DatedThreshold>();
	/** The thresholds already known for a day, or an empty set. */
	const base = (day: Day): DatedThreshold =>
		writes.get(day) ??
		history.find((entry) => entry.day === day) ?? {
			day,
			ftp: null,
			paceSeconds: null,
			hr: null,
			weightKg: null
		};
	let ftp: ThresholdChange = { kind: 'missing' };
	if (remote.ftp !== null) {
		const value = Math.round(remote.ftp);
		if (inEffect(history, today, (entry) => entry.ftp) === value)
			ftp = { kind: 'unchanged', value };
		else {
			writes.set(today, { ...base(today), ftp: value });
			ftp = { kind: 'saved', value, day: today };
		}
	}
	let weight: ThresholdChange = { kind: 'missing' };
	if (remote.weight !== null && remote.weight.day <= today) {
		const { day } = remote.weight;
		const value = roundWeight(remote.weight.kg);
		if (currentWeight !== null && roundWeight(currentWeight) === value)
			weight = { kind: 'unchanged', value };
		else {
			writes.set(day, { ...base(day), weightKg: value });
			weight = { kind: 'saved', value, day };
		}
	}
	return { writes: [...writes.values()], ftp, weight };
}
