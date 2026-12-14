// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { ThresholdEntry } from './thresholds';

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
/** The same plausible FTP range Settings accepts for a typed value. */
const FTP_RANGE = { min: 30, max: 2500 } as const;

const dayMs = 86_400_000;

/** One dated recording of the sport; null watts means it holds no 20-minute power. */
export type TwentyMinuteEffort = Readonly<{
	recordingId: ID;
	at: number;
	watts: number | null;
}>;

/** One proposed history entry and the effort it rests on, for the athlete to check. */
export type FtpSuggestion = Readonly<{
	/** UTC midnight of the first day of a month. */
	effectiveFrom: number;
	ftp: number;
	basis: Readonly<{ recordingId: ID; at: number; watts: number }>;
}>;

/** UTC midnight on the first day of the month containing `at`. */
const monthStart = (at: number) => {
	const date = new Date(at);
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1);
};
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
