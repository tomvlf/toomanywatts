// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates the FTP: the power an athlete can hold for about an hour.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import { thresholdEntryId, utcMidnight, type ThresholdEntry } from './thresholds';

// Sources and labels of these numbers: docs/coach-evidence.md.

/**
 * FTP as 95% of the best 20-minute mean power: the field estimate from Allen & Coggan,
 * Training and Racing with a Power Meter (3rd ed., 2019). It is an estimate from riding,
 * not a measured threshold, and is only ever saved after the athlete reviews it.
 */
export const TWENTY_MINUTE_FACTOR = 0.95;
/** The best effort counts for this many days, like a training block's fitness. */
export const ESTIMATE_SPAN_DAYS = 90;
/** A month whose estimate moved less than this share keeps the previous one: fewer entries. */
export const ESTIMATE_MIN_CHANGE = 0.02;
/** Watts an FTP can plausibly be, typed or estimated. */
export const FTP_RANGE = { min: 30, max: 2500 } as const;

/** One day in milliseconds. */
const dayMs = 86_400_000;

/** One dated recording of the sport; null watts means it holds no 20-minute power. */
export type TwentyMinuteEffort = Readonly<{
	/** The unique name of the activity. */
	recordingId: ID;
	/** When it was, in Unix milliseconds. */
	at: number;
	/** The best average power over 20 minutes, in watts. */
	watts: number | null;
}>;

/** One proposed history entry and the effort it rests on, for the athlete to check. */
export type FtpSuggestion = Readonly<{
	/** UTC midnight of the first day of a month. */
	effectiveFrom: number;
	/** The estimated FTP, in watts. */
	ftp: number;
	/** The effort it comes from. */
	basis: Readonly<{ recordingId: ID; at: number; watts: number }>;
}>;

/** UTC midnight on the first day of the month containing `at`. */
const monthStart = (at: number) => {
	const date = new Date(at);
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
};
/** The first day of the next month. */
const nextMonth = (start: number) => {
	const date = new Date(start);
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
};

/**
 * Propose a monthly FTP history for the stretch before the athlete's first FTP entry, so
 * older activities can get a load score. Each month's estimate is 95% of the best
 * 20-minute power in the 90 days ending with that month, dated the first of the month;
 * a month repeating the previous estimate within 2% adds nothing, because the earlier
 * entry keeps applying. A typed FTP is never replaced or extended backwards: only
 * efforts and months before the earliest FTP entry count. Months without a 20-minute
 * effort in their 90 days propose nothing rather than guessing.
 */
export function suggestFtpHistory(
	efforts: readonly TwentyMinuteEffort[],
	entries: readonly ThresholdEntry[]
): FtpSuggestion[] {
	const cutoff = entries.reduce(
		(earliest, entry) => (entry.ftp !== null ? Math.min(earliest, entry.effectiveFrom) : earliest),
		Infinity
	);
	const dated = efforts
		.filter((effort) => Number.isFinite(effort.at) && effort.at < cutoff)
		.sort((a, b) => a.at - b.at);
	if (!dated.length) return [];
	const measured = dated.filter(
		(effort): effort is TwentyMinuteEffort & { watts: number } =>
			effort.watts !== null && Number.isFinite(effort.watts) && effort.watts > 0
	);
	const suggestions: FtpSuggestion[] = [];
	const last = dated.at(-1)!.at;
	for (let start = monthStart(dated[0].at); start <= last && start < cutoff;) {
		const end = Math.min(nextMonth(start), cutoff);
		const from = end - ESTIMATE_SPAN_DAYS * dayMs;
		let best: (typeof measured)[number] | null = null;
		for (const effort of measured)
			if (effort.at >= from && effort.at < end && (!best || effort.watts > best.watts))
				best = effort;
		if (best) {
			const ftp = Math.round(best.watts * TWENTY_MINUTE_FACTOR);
			const previous = suggestions.at(-1);
			const changed =
				!previous || Math.abs(ftp - previous.ftp) / previous.ftp >= ESTIMATE_MIN_CHANGE;
			if (ftp >= FTP_RANGE.min && ftp <= FTP_RANGE.max && changed)
				suggestions.push({
					effectiveFrom: start,
					ftp,
					basis: { recordingId: best.recordingId, at: best.at, watts: best.watts }
				});
		}
		start = nextMonth(start);
	}
	return suggestions;
}

/** An FTP the athlete typed, as opposed to one estimated from riding. */
const typedFtp = (entry: ThresholdEntry) => entry.ftp !== null && entry.ftpOrigin !== 'estimate';

/** The FTP in effect at `at`: the newest entry with an FTP dated on or before it. */
function ftpInEffect(
	entries: readonly Pick<ThresholdEntry, 'effectiveFrom' | 'ftp'>[],
	at: number
): number | null {
	let found: Pick<ThresholdEntry, 'effectiveFrom' | 'ftp'> | null = null;
	for (const entry of entries)
		if (entry.ftp !== null && entry.effectiveFrom <= at)
			if (!found || entry.effectiveFrom > found.effectiveFrom) found = entry;
	return found?.ftp ?? null;
}

/**
 * The estimate one ride supports when it beats the FTP in effect on its day, dated that
 * UTC day; null when it does not, or has no plausible 20-minute power. FTP only ever
 * rises from a single ride: one easy day says nothing about lost fitness.
 */
export function raiseFtp(
	effort: TwentyMinuteEffort,
	entries: readonly Pick<ThresholdEntry, 'effectiveFrom' | 'ftp'>[]
): FtpSuggestion | null {
	if (effort.watts === null || !Number.isFinite(effort.watts) || !Number.isFinite(effort.at))
		return null;
	const ftp = Math.round(effort.watts * TWENTY_MINUTE_FACTOR);
	if (ftp < FTP_RANGE.min || ftp > FTP_RANGE.max) return null;
	const current = ftpInEffect(entries, effort.at);
	if (current !== null && ftp <= current) return null;
	return {
		effectiveFrom: utcMidnight(effort.at),
		ftp,
		basis: { recordingId: effort.recordingId, at: effort.at, watts: effort.watts }
	};
}

/**
 * The whole estimated FTP history of one sport from its rides. Before the first typed
 * FTP, each month gets 95% of the best 20 minutes in the 90 days ending with it (see
 * suggestFtpHistory), so the newest month is the current FTP when nothing was typed.
 * From the first typed FTP on, estimates only raise it: a ride whose estimate beats the
 * FTP in effect that day (typed, or raised by an earlier ride) adds an entry on its day.
 * A date holding a typed FTP is never proposed. Deterministic for the same rides.
 */
export function estimateFtpHistory(
	efforts: readonly TwentyMinuteEffort[],
	entries: readonly ThresholdEntry[]
): FtpSuggestion[] {
	const typed = entries.filter(typedFtp);
	const typedDays = new Set(typed.map((entry) => entry.effectiveFrom));
	const cutoff = typed.reduce(
		(earliest, entry) => Math.min(earliest, entry.effectiveFrom),
		Infinity
	);
	const raises: FtpSuggestion[] = [];
	const later = efforts
		.filter((effort) => Number.isFinite(effort.at) && effort.at >= cutoff)
		.sort((a, b) => a.at - b.at);
	for (const effort of later) {
		const raise = raiseFtp(effort, [...typed, ...raises]);
		if (!raise || typedDays.has(raise.effectiveFrom)) continue;
		// A better ride later the same day replaces that day's raise.
		if (raises.at(-1)?.effectiveFrom === raise.effectiveFrom) raises.pop();
		raises.push(raise);
	}
	return [...suggestFtpHistory(efforts, typed), ...raises];
}

/** Entries to write and remove for one sport, and the earliest date whose FTP changed. */
export type FtpEstimateChanges = Readonly<{
	/** Entries to save. */
	save: readonly ThresholdEntry[];
	/** Entries to take away. */
	remove: readonly ID[];
	/** UTC midnight of the earliest changed date; null when nothing changed. */
	from: number | null;
}>;

/**
 * Turn estimates into history changes. `replace` makes the estimates the whole estimated
 * history: older estimates not proposed again are dropped (an entry that also holds a
 * pace, heart rate or body weight keeps them and only loses its FTP); `add` only writes the given
 * ones. A typed FTP is never touched, a same-date entry keeps its other thresholds, and
 * an estimate already stored with the same FTP is no change.
 */
export function ftpEstimateChanges(
	sport: SportId,
	estimates: readonly FtpSuggestion[],
	entries: readonly ThresholdEntry[],
	now: number,
	mode: 'replace' | 'add'
): FtpEstimateChanges {
	const byId = new Map(entries.map((entry) => [entry.id, entry]));
	const wanted = new Map(
		estimates.map((estimate) => [thresholdEntryId(sport, estimate.effectiveFrom), estimate])
	);
	const save: ThresholdEntry[] = [];
	const remove: ID[] = [];
	let from = Infinity;
	if (mode === 'replace')
		for (const entry of entries) {
			if (entry.ftpOrigin !== 'estimate' || wanted.has(entry.id)) continue;
			from = Math.min(from, entry.effectiveFrom);
			if (entry.hr === null && entry.paceSeconds === null && entry.weightKg == null)
				remove.push(entry.id);
			else {
				save.push({
					id: entry.id,
					sport: entry.sport,
					effectiveFrom: entry.effectiveFrom,
					ftp: null,
					paceSeconds: entry.paceSeconds,
					hr: entry.hr,
					...(entry.weightKg != null && { weightKg: entry.weightKg }),
					enteredAt: now,
					...(entry.paceOrigin && { paceOrigin: entry.paceOrigin }),
					...(entry.hrOrigin && { hrOrigin: entry.hrOrigin })
				});
			}
		}
	for (const [id, estimate] of wanted) {
		const existing = byId.get(id);
		if (existing && typedFtp(existing)) continue;
		if (existing?.ftpOrigin === 'estimate' && existing.ftp === estimate.ftp) continue;
		from = Math.min(from, estimate.effectiveFrom);
		save.push({
			id,
			sport,
			effectiveFrom: estimate.effectiveFrom,
			ftp: estimate.ftp,
			paceSeconds: existing?.paceSeconds ?? null,
			hr: existing?.hr ?? null,
			...(existing?.weightKg != null && { weightKg: existing.weightKg }),
			enteredAt: now,
			ftpOrigin: 'estimate',
			...(existing?.paceOrigin && { paceOrigin: existing.paceOrigin }),
			...(existing?.hrOrigin && { hrOrigin: existing.hrOrigin })
		});
	}
	return { save, remove, from: Number.isFinite(from) ? from : null };
}
