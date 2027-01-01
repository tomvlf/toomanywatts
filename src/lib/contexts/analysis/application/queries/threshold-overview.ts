// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows the athlete's thresholds, and what would change with another one. A threshold is the effort
 * someone can hold for about an hour.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	getSport,
	sportId,
	SPORTS,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import type { Recording } from '../../domain/model';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { ESTIMATE_SPAN_DAYS, FTP_RANGE, TWENTY_MINUTE_FACTOR } from '../../domain/ftp-estimate';
import { estimateCriticalSpeed, type RunPaceCurve } from '../../domain/pace-estimate';
import { estimateCss, type SwimEffortCurve } from '../../domain/css-estimate';
import {
	suggestThreshold,
	thresholdFact,
	type ThresholdEstimate,
	type ThresholdFact,
	type ThresholdSuggestion
} from '../../domain/threshold-review';
import { resolveThresholds, utcMidnight, type ThresholdEntry } from '../../domain/thresholds';
import {
	checkThresholdEntry,
	type ThresholdEntryInput
} from '../use-cases/thresholds/RecordThresholdEntry';
import { zonesFor, type SportZones } from './zones';
import { hrEstimatesFrom } from './thresholds';
import { fullBetween } from './full-recordings';
import type { RecordingSummary } from '../../domain/recording-summary';

/** One day in milliseconds. */
const dayMs = 86_400_000;

/**
 * One sport's thresholds as they stand today, for the Athlete stats strip. `primary` is FTP
 * for watts sports and threshold pace for pace sports. `suggestion` is what the athlete's
 * last 90 days support (95% of the best 20 minutes, or critical speed), to review only:
 * reading it saves nothing.
 */
export type ThresholdOverview = Readonly<{
	/** The sport. */
	sport: SportId;
	/** Whether the sport is measured in watts or in pace. */
	unit: 'watts' | 'pace';
	/** Whether the sport uses heart rate. */
	usesHr: boolean;
	/** The moment this is about, in Unix milliseconds. */
	asOf: number;
	/** The FTP or the threshold pace; null when unknown. */
	primary: ThresholdFact | null;
	/** The threshold heart rate; null when unknown. */
	hr: ThresholdFact | null;
	/** A better value that recent activities support; null without one. */
	suggestion: ThresholdSuggestion | null;
	/**
	 * Threshold heart rate the last 90 days support: heart rate at FTP or at threshold pace
	 * when it can be read, otherwise 95% of the best 20 minutes. Null for sports without HR.
	 */
	hrSuggestion: ThresholdSuggestion | null;
}>;

/** Whether an activity is real, has a date and belongs to the sport. */
const inSport = (
	row: Pick<RecordingSummary, 'simulated' | 'recordedAt' | 'sport'>,
	sport: SportId
) => !row.simulated && typeof row.recordedAt === 'number' && sportId(row.sport ?? 'ride') === sport;

/** 95% of the best 20-minute power of the last 90 days, dated on that ride. */
function ftpEstimate(
	rows: readonly Recording[],
	sport: SportId,
	now: number
): ThresholdEstimate | null {
	const since = now - ESTIMATE_SPAN_DAYS * dayMs;
	let best: { watts: number; at: number } | null = null;
	for (const row of rows) {
		if (!inSport(row, sport) || row.recordedAt! < since || row.recordedAt! > now) continue;
		const watts = row.performance?.powerCurve?.find(({ seconds }) => seconds === 1200)?.value;
		if (typeof watts === 'number' && Number.isFinite(watts) && (!best || watts > best.watts))
			best = { watts, at: row.recordedAt! };
	}
	if (!best) return null;
	const value = Math.round(best.watts * TWENTY_MINUTE_FACTOR);
	return value >= FTP_RANGE.min && value <= FTP_RANGE.max
		? { value, basisFrom: utcMidnight(best.at) }
		: null;
}

/** Critical speed from the best 5-, 10- and 20-minute paces of the last 90 days. */
function paceEstimate(
	rows: readonly Recording[],
	sport: SportId,
	now: number
): ThresholdEstimate | null {
	if (sport === 'swim') {
		const swims: SwimEffortCurve[] = rows.flatMap((row) =>
			inSport(row, sport) && row.performance?.distanceEfforts?.length
				? [
						{
							recordingId: row.id,
							at: row.recordedAt!,
							distanceEfforts: row.performance.distanceEfforts
						}
					]
				: []
		);
		const estimate = estimateCss(swims, now);
		return estimate.ok
			? { value: estimate.value.paceSeconds, basisFrom: estimate.value.effectiveFrom }
			: null;
	}
	const runs: RunPaceCurve[] = rows.flatMap((row) =>
		inSport(row, sport) && row.performance?.paceCurve?.length
			? [{ recordingId: row.id, at: row.recordedAt!, paceCurve: row.performance.paceCurve }]
			: []
	);
	const estimate = estimateCriticalSpeed(runs, now);
	return estimate.ok
		? { value: estimate.value.paceSeconds, basisFrom: estimate.value.effectiveFrom }
		: null;
}

/** The first heart rate estimate that holds: at FTP or threshold pace, then the best 20 minutes. */
function hrEstimate(
	rows: readonly Recording[],
	entries: readonly ThresholdEntry[],
	sport: SportId,
	unit: 'watts' | 'pace',
	now: number
): ThresholdEstimate | null {
	const { atFtp, atPace, bestTwenty } = hrEstimatesFrom(rows, entries, sport, unit, now);
	const found = [atFtp, atPace, bestTwenty].find((item) => item?.ok);
	return found?.ok ? { value: found.value.hr, basisFrom: found.value.effectiveFrom } : null;
}

/** The Athlete page's view of one sport's thresholds today. Reads summaries, never samples. */
export const readThresholdOverview =
	(
		thresholds: ThresholdHistoryRepository,
		recordings: RecordingRepository,
		clock: ClockPort,
		registry: SportRegistry = SPORTS
	) =>
	async (sport: SportId): Promise<Result<ThresholdOverview>> => {
		const descriptor = getSport(sportId(sport), registry);
		if (!descriptor.ok) return descriptor;
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		const { id, unit } = descriptor.value;
		let entries: ThresholdEntry[];
		let rows: Recording[];
		try {
			[entries, rows] = await Promise.all([
				thresholds.list(),
				// Every estimate below looks back this far and no further.
				fullBetween(recordings, id, now - ESTIMATE_SPAN_DAYS * dayMs, now)
			]);
		} catch (error) {
			return err(`Cannot read your thresholds and activities: ${String(error)}`);
		}
		const usesHr = descriptor.value.outdoorSensors.includes('hr');
		const primary = thresholdFact(entries, id, unit === 'watts' ? 'ftp' : 'paceSeconds', now);
		const estimate = unit === 'watts' ? ftpEstimate(rows, id, now) : paceEstimate(rows, id, now);
		const hr = usesHr ? thresholdFact(entries, id, 'hr', now) : null;
		return ok({
			sport: id,
			unit,
			usesHr,
			asOf: now,
			primary,
			hr,
			suggestion: suggestThreshold(primary, estimate, now),
			hrSuggestion: usesHr
				? suggestThreshold(hr, hrEstimate(rows, entries, id, unit, now), now)
				: null
		});
	};

/** The values an entry can hold. */
const VALUES = ['ftp', 'paceSeconds', 'hr', 'weightKg'] as const;

/** What saving one entry would do, shown before the athlete saves it. */
export type ThresholdPreview = Readonly<{
	/** The entry on the same date that saving replaces as a whole; null when none. */
	replaces: ThresholdEntry | null;
	/** UTC midnight of the next newer entry with one of these values, which takes over; null when none. */
	nextFrom: number | null;
	/** Activities of the sport from that date on whose load is recalculated. */
	rescored: number;
	/** Zones in effect today before and after saving. */
	before: SportZones;
	/** The zones after saving. */
	after: SportZones;
}>;

/**
 * Preview one threshold entry without saving it: the same checks as saving, the entry
 * it replaces, the newer entry that limits it, how many activities the background
 * analysis would score again (that sport's dated, non-simulated recordings from the
 * date on, except those with their own cockpit thresholds), and today's zones before
 * and after.
 */
export const previewThresholdEntry =
	(
		thresholds: ThresholdHistoryRepository,
		recordings: RecordingRepository,
		clock: ClockPort,
		registry: SportRegistry = SPORTS
	) =>
	async (input: ThresholdEntryInput): Promise<Result<ThresholdPreview>> => {
		const now = clock.now();
		const checked = checkThresholdEntry(input, now, registry);
		if (!checked.ok) return checked;
		const entry: ThresholdEntry = { ...checked.value, enteredAt: now };
		const descriptor = getSport(entry.sport, registry);
		if (!descriptor.ok) return descriptor;
		let entries: ThresholdEntry[];
		let rows: RecordingSummary[];
		try {
			[entries, rows] = await Promise.all([thresholds.list(), recordings.summaries()]);
		} catch (error) {
			return err(`Cannot read your thresholds and activities: ${String(error)}`);
		}
		const own = entries.filter((item) => sportId(item.sport) === entry.sport);
		const next = own
			.filter(
				(item) =>
					item.effectiveFrom > entry.effectiveFrom &&
					// A later weight does not end an FTP, nor the other way round.
					VALUES.some((field) => entry[field] != null && item[field] != null)
			)
			.reduce((min, item) => Math.min(min, item.effectiveFrom), Infinity);
		const rescored = rows.filter(
			(row) =>
				inSport(row, entry.sport) &&
				row.recordedAt! >= entry.effectiveFrom &&
				row.analysis?.thresholdSource !== 'session'
		).length;
		const after = [...own.filter((item) => item.id !== entry.id), entry];
		return ok({
			replaces: own.find((item) => item.id === entry.id) ?? null,
			nextFrom: Number.isFinite(next) ? next : null,
			rescored,
			before: zonesFor(descriptor.value, resolveThresholds(own, entry.sport, now).thresholds),
			after: zonesFor(descriptor.value, resolveThresholds(after, entry.sport, now).thresholds)
		});
	};
