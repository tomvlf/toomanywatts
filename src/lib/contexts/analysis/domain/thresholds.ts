// SPDX-License-Identifier: Apache-2.0
/**
 * @file The athlete's thresholds with their dates. A threshold is the effort someone can hold for about
 * an hour, and it changes over the years.
 */

import type { ID } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { Thresholds } from './model';

/** One day in milliseconds. */
const dayMs = 86_400_000;

/**
 * One dated calibration the athlete entered on Athlete: starting at `effectiveFrom` (UTC
 * midnight) on, these values describe the athlete for this sport. Null means this entry
 * says nothing about that value, so an earlier entry still applies. One entry per sport
 * and UTC date; saving the same date again replaces it.
 */
export type ThresholdEntry = Readonly<{
	/** `${sport}:${YYYY-MM-DD}`, so a sport has at most one entry per date. */
	id: ID;
	/** The sport. */
	sport: SportId;
	/** UTC midnight of the first day these values apply, in milliseconds. */
	effectiveFrom: number;
	/** Functional threshold power in watts. */
	ftp: number | null;
	/** Threshold pace in seconds per kilometre. */
	paceSeconds: number | null;
	/** Threshold heart rate in beats per minute. */
	hr: number | null;
	/**
	 * Body weight in kg from this date on. Body weight is not sport-specific: the newest entry
	 * of any sport applies. Absent on entries saved without a weight.
	 */
	weightKg?: number | null;
	/** When the athlete saved this entry. */
	enteredAt: number;
	/**
	 * Set when the athlete saved an FTP estimated from their rides rather than typed;
	 * absent for typed values. Typing an FTP on the same date replaces the estimate.
	 */
	ftpOrigin?: 'estimate';
	/**
	 * Set when the athlete saved a threshold pace estimated from their runs (critical
	 * speed or a chosen 30-minute test); absent for typed values.
	 */
	paceOrigin?: 'estimate';
	/**
	 * Set when the athlete saved a threshold heart rate estimated from their activities
	 * (heart rate at FTP or 95% of the best 20 minutes); absent for typed values.
	 */
	hrOrigin?: 'estimate';
}>;

/** The values one entry can hold. */
export type ThresholdValueField = 'ftp' | 'paceSeconds' | 'hr' | 'weightKg';

/** The field that remembers where each value comes from. */
const origins = { ftp: 'ftpOrigin', paceSeconds: 'paceOrigin', hr: 'hrOrigin' } as const;

/**
 * The entry with one value typed or, with null, cleared. The other values keep their origin,
 * so an estimate beside it stays an estimate. Null when no value is left.
 */
export function withThresholdValue(
	entry: ThresholdEntry,
	field: ThresholdValueField,
	value: number | null,
	at: number
): ThresholdEntry | null {
	const next = { ...entry, [field]: value };
	if (field !== 'weightKg') delete next[origins[field]];
	else if (value === null) delete next.weightKg;
	if (value !== null) return { ...next, enteredAt: at };
	const empty = next.ftp === null && next.paceSeconds === null && next.hr === null;
	return empty && next.weightKg == null ? null : next;
}

/** The origins of `stored` that still hold for an entry carrying the same values over. */
export function keptOrigins(
	entry: Pick<ThresholdEntry, 'ftp' | 'paceSeconds' | 'hr'>,
	stored: ThresholdEntry | undefined
): Pick<ThresholdEntry, 'ftpOrigin' | 'paceOrigin' | 'hrOrigin'> {
	const kept: { -readonly [K in 'ftpOrigin' | 'paceOrigin' | 'hrOrigin']?: 'estimate' } = {};
	for (const field of fields) {
		const origin = origins[field];
		if (stored?.[origin] && entry[field] !== null && entry[field] === stored[field])
			kept[origin] = stored[origin];
	}
	return kept;
}

/** Weighed entries of every sport, newest first; on one date the one saved last leads. */
export const weighedEntries = (entries: readonly ThresholdEntry[]): ThresholdEntry[] =>
	entries
		.filter((entry) => entry.weightKg != null)
		.sort((a, b) => b.effectiveFrom - a.effectiveFrom || b.enteredAt - a.enteredAt);

/** The body weight in effect at one moment from the newest weighed entry of any sport; null if none. */
export function bodyWeightAt(entries: readonly ThresholdEntry[], at: number): number | null {
	return weighedEntries(entries).find((entry) => entry.effectiveFrom <= at)?.weightKg ?? null;
}

/** Thresholds in effect at one moment, with the entries they came from for audit. */
export type ResolvedThresholds = Readonly<{
	/** The thresholds. */
	thresholds: Thresholds;
	/** IDs of the entries that supplied a value, newest first; empty when none applied. */
	sources: readonly ID[];
}>;

/** UTC `YYYY-MM-DD` of a millisecond timestamp. */
export const utcDate = (at: number) => new Date(at).toISOString().slice(0, 10);

/** The stable entry ID for one sport and UTC date. */
export const thresholdEntryId = (sport: SportId, effectiveFrom: number) =>
	`${sportId(sport)}:${utcDate(effectiveFrom)}`;

/** Midnight UTC of a strict `YYYY-MM-DD` date, or null for anything else. */
export function parseUtcDate(date: string): number | null {
	const start = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
	return Number.isFinite(start) && utcDate(start) === date ? start : null;
}

/** Midnight UTC of the day containing `at`. */
export const utcMidnight = (at: number) => Math.floor(at / dayMs) * dayMs;

/** The thresholds that can be looked up. */
const fields = ['ftp', 'paceSeconds', 'hr'] as const;

/**
 * Resolve each threshold separately to the newest entry of this sport that took effect
 * on or before `at`. An entry dated after `at` never applies to it, so an activity older
 * than every entry has no thresholds rather than a later calibration.
 */
export function resolveThresholds(
	entries: readonly ThresholdEntry[],
	sport: SportId,
	at: number
): ResolvedThresholds {
	const key = sportId(sport);
	const applicable = entries
		.filter((entry) => sportId(entry.sport) === key && entry.effectiveFrom <= at)
		.sort((a, b) => b.effectiveFrom - a.effectiveFrom);
	const thresholds: Thresholds = {};
	const used = new Set<ID>();
	for (const field of fields) {
		const entry = applicable.find((candidate) => candidate[field] !== null);
		if (!entry) continue;
		thresholds[field] = entry[field]!;
		used.add(entry.id);
	}
	// Report sources in the same newest-first order as the history.
	const sources = applicable.filter((entry) => used.has(entry.id)).map((entry) => entry.id);
	return { thresholds, sources };
}
