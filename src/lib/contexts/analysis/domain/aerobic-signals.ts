// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares the heart rate at the same effort with what is normal for this athlete. A higher one can
 * mean tiredness, heat or illness.
 */

import type { ID } from '$lib/shared-kernel/types';
import { fitLine, HR_ESTIMATE_SPAN_DAYS, MIN_POINTS, MIN_R2 } from './hr-estimate';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** Steady stretches an activity needs before its heart rate is compared with your usual. */
export const MIN_OWN_STRETCHES = 3;
/** Beats per minute above the usual line that count as raised, on each of the last activities. */
export const RAISED_BPM = 5;
/** How many of the newest activities must all be raised: one activity is not a trend. */
export const RAISED_ACTIVITIES = 3;
/** Sessions at least this long show their decoupling. */
export const LONG_MINUTES = 90;
/** Decoupling under this percentage marks an aerobic base that holds (Friel). */
export const DECOUPLING_MARK = 5;

/** One day in milliseconds. */
const dayMs = 86_400_000;

/** One dated activity: its steady stretches (watts or hill-adjusted m/s against heart rate). */
export type AerobicHistory = Readonly<{
	/** The unique name of the activity. */
	recordingId: ID;
	/** When it was, in Unix milliseconds. */
	at: number;
	/** How long, in minutes; null when unknown. */
	durationMinutes: number | null;
	/** The stretches in which the effort hardly changed. */
	stretches: readonly Readonly<{ value: number; hr: number }>[];
	/** Percent drop in effort per heartbeat from the first to the second half; null if unknown. */
	decoupling: number | null;
}>;

/** Heart rate at the same effort against your usual, for one activity. */
export type HrOffset = Readonly<{ recordingId: ID; at: number; bpm: number }>;

/** What the last 90 days say about heart rate at effort, for information only. */
export type AerobicSignals = Readonly<{
	/** The last three activities with steady stretches, newest first, those that could be compared. */
	offsets: readonly HrOffset[];
	/** The last three compared activities were each at least 5 bpm above usual. */
	raised: boolean;
	/** The newest session of 90 minutes or more with a decoupling value; null without one. */
	decoupling: Readonly<{
		/** The unique name of the activity. */
		recordingId: ID;
		/** When it was, in Unix milliseconds. */
		at: number;
		/** How long, in minutes. */
		durationMinutes: number;
		/** How much the effort per heartbeat dropped, in percent. */
		percent: number;
		/** Whether the drop is below the mark. */
		underMark: boolean;
	}> | null;
}>;

/**
 * Compare the last three activities with steady stretches against your usual: the line of
 * heart rate on effort (as the threshold estimate fits it) through the steady stretches of
 * every other activity of the last 90 days. Each gets the mean distance of its own stretches
 * from that line, in whole bpm; leaving the three out keeps a run of raised days from lifting
 * its own baseline. Only stretches inside the baseline's effort range count, so the line is
 * never extrapolated; an activity needs three, the baseline the fit's eight and its r². Pure
 * and informational: heat, caffeine, illness or a new sensor raise heart rate as well.
 */
export function aerobicSignals(items: readonly AerobicHistory[], now: number): AerobicSignals {
	const from = now - HR_ESTIMATE_SPAN_DAYS * dayMs;
	const recent = items
		.filter((item) => Number.isFinite(item.at) && item.at >= from && item.at <= now)
		.sort((a, b) => b.at - a.at || a.recordingId.localeCompare(b.recordingId));
	const compared = recent
		.filter((item) => item.stretches.length >= MIN_OWN_STRETCHES)
		.slice(0, RAISED_ACTIVITIES);
	const baseline = recent.filter((item) => !compared.includes(item)).flatMap((i) => i.stretches);
	const offsets: HrOffset[] = [];
	const line = baseline.length >= MIN_POINTS ? fitLine(baseline) : null;
	if (line && line.slope > 0 && line.r2 >= MIN_R2) {
		const values = baseline.map((p) => p.value);
		const low = Math.min(...values);
		const high = Math.max(...values);
		for (const item of compared) {
			const own = item.stretches.filter((p) => p.value >= low && p.value <= high);
			if (own.length < MIN_OWN_STRETCHES) continue;
			const mean = own.reduce((sum, p) => sum + (p.hr - line.at(p.value)), 0) / own.length;
			offsets.push({ recordingId: item.recordingId, at: item.at, bpm: Math.round(mean) });
		}
	}
	const last = offsets.slice(0, RAISED_ACTIVITIES);
	const long = recent.find(
		(item) =>
			item.durationMinutes !== null &&
			item.durationMinutes >= LONG_MINUTES &&
			typeof item.decoupling === 'number' &&
			Number.isFinite(item.decoupling)
	);
	return {
		offsets,
		raised: last.length === RAISED_ACTIVITIES && last.every((o) => o.bpm >= RAISED_BPM),
		decoupling: long
			? {
					recordingId: long.recordingId,
					at: long.at,
					durationMinutes: long.durationMinutes!,
					percent: Math.round(long.decoupling! * 10) / 10,
					underMark: long.decoupling! < DECOUPLING_MARK
				}
			: null
	};
}
