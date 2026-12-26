// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells how old a threshold is, and suggests a better one.
 */

import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { ESTIMATE_MIN_CHANGE, ESTIMATE_SPAN_DAYS } from './ftp-estimate';
import { utcMidnight, type ThresholdEntry } from './thresholds';

/** One day in milliseconds. */
const dayMs = 86_400_000;

/**
 * A threshold older than this many days is called stale: the same 90 days the FTP
 * and pace estimates look back over, so a stale threshold predates every effort an
 * estimate could use. Stale is a prompt to check, never a verdict that it is wrong.
 */
export const STALE_AFTER_DAYS = ESTIMATE_SPAN_DAYS;
/** The stats strip compares each threshold with the one in effect this many days ago. */
export const COMPARE_DAYS = 90;

/** The thresholds an entry can set: FTP, threshold pace and threshold HR. */
export type ThresholdField = 'ftp' | 'paceSeconds' | 'hr';

/** One threshold in effect now, where it came from and how it moved. */
export type ThresholdFact = Readonly<{
	/** Which threshold it is. */
	field: ThresholdField;
	/** Its value. */
	value: number;
	/** UTC midnight of the entry that supplies it. */
	since: number;
	/** Whether the athlete typed it or accepted an estimate. */
	origin: 'typed' | 'estimate';
	/** Whole days between `since` and now. */
	ageDays: number;
	/** Whether it is old enough to check again. */
	stale: boolean;
	/** The value in effect COMPARE_DAYS ago; null when none was. */
	earlier: number | null;
}>;

/** Whether a value was typed or estimated. */
const originOf = (entry: ThresholdEntry, field: ThresholdField): 'typed' | 'estimate' =>
	(field === 'ftp' && entry.ftpOrigin === 'estimate') ||
	(field === 'paceSeconds' && entry.paceOrigin === 'estimate') ||
	(field === 'hr' && entry.hrOrigin === 'estimate')
		? 'estimate'
		: 'typed';

/** The newest entry of the sport dated on or before `at` that holds the value. */
function entryInEffect(
	entries: readonly ThresholdEntry[],
	sport: SportId,
	field: ThresholdField,
	at: number
): ThresholdEntry | null {
	const key = sportId(sport);
	let found: ThresholdEntry | null = null;
	for (const entry of entries)
		if (sportId(entry.sport) === key && entry[field] !== null && entry.effectiveFrom <= at)
			if (!found || entry.effectiveFrom > found.effectiveFrom) found = entry;
	return found;
}

/**
 * One threshold of a sport as it stands at `now`, resolved like the analysis resolves it,
 * with its age and the value in effect COMPARE_DAYS earlier. Null when no entry holds it.
 */
export function thresholdFact(
	entries: readonly ThresholdEntry[],
	sport: SportId,
	field: ThresholdField,
	now: number
): ThresholdFact | null {
	const entry = entryInEffect(entries, sport, field, now);
	if (!entry) return null;
	const ageDays = Math.max(0, Math.floor((utcMidnight(now) - entry.effectiveFrom) / dayMs));
	return {
		field,
		value: entry[field]!,
		since: entry.effectiveFrom,
		origin: originOf(entry, field),
		ageDays,
		stale: ageDays > STALE_AFTER_DAYS,
		earlier: entryInEffect(entries, sport, field, now - COMPARE_DAYS * dayMs)?.[field] ?? null
	};
}

/** A threshold the athlete's recent efforts support, for them to review. */
export type ThresholdEstimate = Readonly<{
	/** The estimated value. */
	value: number;
	/** UTC midnight of the oldest effort it rests on. */
	basisFrom: number;
}>;

/** An estimate the athlete may adopt, dated so that it actually takes effect. */
export type ThresholdSuggestion = Readonly<{
	/** The suggested value. */
	value: number;
	/** UTC midnight to save it from. */
	effectiveFrom: number;
	/**
	 * How it compares with the current threshold: in fitness terms for FTP and pace, as
	 * higher or lower for heart rate, which says nothing about fitness. Null without one.
	 */
	comparison: 'stronger' | 'weaker' | 'higher' | 'lower' | 'similar' | null;
}>;

/**
 * Compare an estimate with the threshold in effect. Higher watts are stronger; for pace
 * fewer seconds per km are stronger. Within ESTIMATE_MIN_CHANGE (2%) the two are similar,
 * the same tolerance the monthly FTP estimate uses. The suggestion is dated on the day
 * of its oldest effort when that is after the current entry, otherwise today: dated on
 * or before the current entry, it would never take effect over it.
 */
export function suggestThreshold(
	current: ThresholdFact | null,
	estimate: ThresholdEstimate | null,
	now: number
): ThresholdSuggestion | null {
	if (!estimate || !Number.isFinite(estimate.value) || estimate.value <= 0) return null;
	const basis = utcMidnight(estimate.basisFrom);
	const today = utcMidnight(now);
	if (!current)
		return { value: estimate.value, effectiveFrom: Math.min(basis, today), comparison: null };
	const change = (estimate.value - current.value) / current.value;
	const faster = current.field === 'paceSeconds' ? -change : change;
	const comparison =
		Math.abs(change) < ESTIMATE_MIN_CHANGE
			? 'similar'
			: current.field === 'hr'
				? change > 0
					? 'higher'
					: 'lower'
				: faster > 0
					? 'stronger'
					: 'weaker';
	return {
		value: estimate.value,
		effectiveFrom: basis > current.since ? Math.min(basis, today) : today,
		comparison
	};
}
