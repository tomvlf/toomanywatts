// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out what the page of one activity shows beside the plain numbers.
 */

import type { ID } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { trainedMinutes } from './activity-summary';
import type { AnalysisMarker, Recording, Thresholds } from './model';
import { resolveThresholds, type ThresholdEntry } from './thresholds';

/** The four power bands the worker stores minutes for, named after Coggan's levels. */
export type PowerBandId = 'z1z2' | 'z3' | 'z4' | 'z5plus' | 'z1' | 'z2' | 'z5' | 'z6' | 'z7';

/**
 * Measured minutes in one band of FTP. `fromPercent` is exclusive and `toPercent` inclusive,
 * matching the stored bands (Z1-Z2 at or below 75%, Z4+ above 90%, Z5+ above 105%).
 */
export type PowerBand = Readonly<{
	/** The unique name of the band. */
	id: PowerBandId;
	/** Its short name, such as "Z3". */
	zone: string;
	/** Its full name. */
	name: string;
	/** Where it begins, in percent of the FTP; null for the lowest. */
	fromPercent: number | null;
	/** Where it ends, in percent of the FTP; null for the highest. */
	toPercent: number | null;
	/** Minutes in this band. */
	minutes: number;
}>;

/** Minutes with measured power split into bands; the total counts only seconds with power. */
export type PowerBands = Readonly<{ totalMinutes: number; bands: readonly PowerBand[] }>;

/** The stored minutes this works with. */
type StoredZones = Pick<
	Recording,
	'zoneMinutesTotal' | 'z1z2Minutes' | 'z4plusMinutes' | 'z5plusMinutes'
>;

/**
 * Split the stored cumulative zone minutes into four disjoint bands. Z3 and Z4 are the
 * differences the stored fields imply. Without a stored total (no FTP or no power) there
 * are no bands at all, never four zeros; a missing band field leaves the split unknown.
 */
export function powerBands(recording: StoredZones): PowerBands | null {
	const total = recording.zoneMinutesTotal;
	const low = recording.z1z2Minutes;
	const four = recording.z4plusMinutes;
	const five = recording.z5plusMinutes;
	if (total == null || low == null || four == null || five == null) return null;
	// Floating-point differences of equal sums can come out a hair below zero.
	const minutes = (value: number) => Math.max(0, value);
	return {
		totalMinutes: total,
		bands: [
			{
				id: 'z1z2',
				zone: 'Z1-Z2',
				name: 'Recovery and endurance',
				fromPercent: null,
				toPercent: 75,
				minutes: minutes(low)
			},
			{
				id: 'z3',
				zone: 'Z3',
				name: 'Tempo',
				fromPercent: 75,
				toPercent: 90,
				minutes: minutes(total - low - four)
			},
			{
				id: 'z4',
				zone: 'Z4',
				name: 'Threshold',
				fromPercent: 90,
				toPercent: 105,
				minutes: minutes(four - five)
			},
			{
				id: 'z5plus',
				zone: 'Z5+',
				name: 'VO2max and above',
				fromPercent: 105,
				toPercent: null,
				minutes: minutes(five)
			}
		]
	};
}

/** One threshold an analysis used, and where it came from. */
export type UsedThreshold = Readonly<{
	/** The threshold; null when none was used. */
	value: number | null;
	/** Start date of the Athlete history entry that supplied it, when it came from history. */
	effectiveFrom: number | null;
	/** Whether it was estimated and not typed. */
	estimated: boolean;
}>;

/** What a stored analysis was based on, for the "How this was calculated" disclosure. */
export type CalculationNotes = Readonly<{
	/** Null until the background analysis has run on this recording. */
	analysis: AnalysisMarker | null;
	/** The FTP that was used. */
	ftp: UsedThreshold;
	/** The threshold pace that was used. */
	paceSeconds: UsedThreshold;
	/** The threshold heart rate that was used. */
	hr: UsedThreshold;
	/** History entries the marker names that are no longer stored. */
	missingEntries: number;
}>;

/** What is shown for a threshold that was not used. */
const unused: UsedThreshold = { value: null, effectiveFrom: null, estimated: false };

/**
 * Explain which thresholds a stored analysis used. Session thresholds are on the recording;
 * history thresholds are resolved again from only the entries the marker names, so a later
 * calibration never appears as if it had been used. An entry removed since is counted,
 * not guessed.
 */
export function calculationNotes(
	recording: Pick<Recording, 'analysis' | 'thresholds' | 'sport' | 'recordedAt'>,
	history: readonly ThresholdEntry[]
): CalculationNotes {
	const analysis = recording.analysis ?? null;
	const notes = { analysis, ftp: unused, paceSeconds: unused, hr: unused, missingEntries: 0 };
	if (!analysis || analysis.thresholdSource === 'none') return notes;
	if (analysis.thresholdSource === 'session') {
		const session: Thresholds = recording.thresholds ?? {};
		/** A threshold given directly, without a date. */
		const used = (value: number | undefined): UsedThreshold => ({
			value: value ?? null,
			effectiveFrom: null,
			estimated: false
		});
		return {
			...notes,
			ftp: used(session.ftp),
			paceSeconds: used(session.paceSeconds),
			hr: used(session.hr)
		};
	}
	const named = new Set<ID>(analysis.thresholdEntryIds);
	const entries = history.filter((entry) => named.has(entry.id));
	const at = recording.recordedAt ?? Number.POSITIVE_INFINITY;
	const sport: SportId = sportId(recording.sport);
	const resolved = resolveThresholds(entries, sport, at);
	/** The threshold that applied on the day of the activity, and since when. */
	const from = (field: 'ftp' | 'paceSeconds' | 'hr'): UsedThreshold => {
		const value = resolved.thresholds[field];
		if (value === undefined) return unused;
		// resolveThresholds picks the newest entry dated on or before the activity with a value.
		const entry = entries
			.filter((candidate) => candidate[field] !== null && candidate.effectiveFrom <= at)
			.sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0];
		const estimated =
			field === 'ftp'
				? entry?.ftpOrigin === 'estimate'
				: field === 'paceSeconds'
					? entry?.paceOrigin === 'estimate'
					: entry?.hrOrigin === 'estimate';
		return { value, effectiveFrom: entry?.effectiveFrom ?? null, estimated };
	};
	return {
		...notes,
		ftp: from('ftp'),
		paceSeconds: from('paceSeconds'),
		hr: from('hr'),
		missingEntries: named.size - entries.length
	};
}

/** A neighbouring activity for previous/next links. */
export type ActivityNeighbour = Readonly<{ id: ID; recordedAt: number; sport: SportId }>;

/**
 * The activities recorded just before and just after this one, across all sports, by start
 * time. Undated activities have no place in that order, so they get no neighbours and are
 * never offered as one. Equal start times fall back to ID order so the walk is stable.
 */
export function neighbours(
	recordings: readonly Pick<Recording, 'id' | 'recordedAt' | 'sport'>[],
	id: ID
): { older: ActivityNeighbour | null; newer: ActivityNeighbour | null } {
	const dated = recordings
		.filter(
			(recording): recording is typeof recording & { recordedAt: number } =>
				typeof recording.recordedAt === 'number'
		)
		.map((recording) => ({
			id: recording.id,
			recordedAt: recording.recordedAt,
			sport: sportId(recording.sport)
		}))
		.sort((a, b) => a.recordedAt - b.recordedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const index = dated.findIndex((recording) => recording.id === id);
	if (index < 0) return { older: null, newer: null };
	return { older: dated[index - 1] ?? null, newer: dated[index + 1] ?? null };
}

/** The window the power curve is compared with: six weeks, the usual fitness horizon. */
export const CURVE_WINDOW_DAYS = 42;

/** One duration of this activity's power curve beside the best of the weeks before it. */
export type CurveRow = Readonly<{
	/** The length of the effort, in seconds. */
	seconds: number;
	/** The best average power of this activity, in watts. */
	value: number;
	/** Null when no earlier activity in the window recorded this duration. */
	best: number | null;
	/** The activity with that best value; null without one. */
	bestId: ID | null;
	/** When that was, in Unix milliseconds; null without one. */
	bestAt: number | null;
}>;

/**
 * Compare a power curve with the best of the same sport's earlier activities in the
 * window, excluding the activity itself and simulated ones. An undated activity has no
 * "before", so every best is null. Null when the activity has no power curve.
 */
export function curveComparison(
	recordings: readonly Pick<
		Recording,
		'id' | 'recordedAt' | 'sport' | 'simulated' | 'performance'
	>[],
	recording: Pick<Recording, 'id' | 'recordedAt' | 'sport' | 'performance'>
): CurveRow[] | null {
	const curve = recording.performance?.powerCurve;
	if (!curve?.length) return null;
	const at = recording.recordedAt;
	const since = at == null ? null : at - CURVE_WINDOW_DAYS * 86_400_000;
	const earlier =
		at == null || since === null
			? []
			: recordings.filter(
					(other) =>
						other.id !== recording.id &&
						!other.simulated &&
						other.sport === recording.sport &&
						other.recordedAt != null &&
						other.recordedAt >= since &&
						other.recordedAt < at
				);
	return curve.map(({ seconds, value }) => {
		let best: { value: number; id: ID; at: number } | null = null;
		for (const other of earlier) {
			const effort = other.performance?.powerCurve?.find((e) => e.seconds === seconds);
			if (effort && (!best || effort.value > best.value))
				best = { value: effort.value, id: other.id, at: other.recordedAt! };
		}
		return {
			seconds,
			value,
			best: best?.value ?? null,
			bestId: best?.id ?? null,
			bestAt: best?.at ?? null
		};
	});
}

/** At most this many earlier rides of the same workout are listed. */
export const EARLIER_RIDES = 5;

/** An earlier ride of the same workout, from its stored summary. */
export type EarlierRide = Readonly<{
	/** The unique name of the activity. */
	id: ID;
	/** When it was, in Unix milliseconds. */
	recordedAt: number;
	/** Measured seconds; null when the summary has no duration. */
	activeSeconds: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
}>;

/**
 * Of the candidates (other rides of the same workout, as riding knows them), those
 * recorded before this activity, newest first. A simulated ride only compares with
 * simulated ones and a real ride only with real ones. An undated activity has no "before".
 */
export function earlierRides(
	recordings: readonly Pick<
		Recording,
		'id' | 'recordedAt' | 'simulated' | 'durationMinutes' | 'summary' | 'tss'
	>[],
	recording: Pick<Recording, 'id' | 'recordedAt' | 'simulated'>,
	candidates: readonly ID[],
	limit = EARLIER_RIDES
): EarlierRide[] {
	const at = recording.recordedAt;
	if (at == null) return [];
	const wanted = new Set(candidates);
	return recordings
		.filter(
			(other) =>
				other.id !== recording.id &&
				wanted.has(other.id) &&
				!!other.simulated === !!recording.simulated &&
				other.recordedAt != null &&
				other.recordedAt < at
		)
		.sort((a, b) => b.recordedAt! - a.recordedAt!)
		.slice(0, limit)
		.map((other) => {
			const minutes = trainedMinutes(other);
			return {
				id: other.id,
				recordedAt: other.recordedAt!,
				activeSeconds: minutes === null ? null : Math.round(minutes * 60),
				tss: other.tss ?? null
			};
		});
}
