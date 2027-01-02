// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists all activities for the Activities page and the calendar.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { isActivityKind, kindLabel, type ActivityKind } from '$lib/shared-kernel/activity-kind';
import {
	SPORTS,
	getSport,
	sportId,
	sportName,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { trainedMinutes } from '../../domain/activity-summary';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { weighedEntries, type ThresholdEntry } from '../../domain/thresholds';
import {
	loadGap,
	type CalendarActivity,
	type CalendarDay,
	type LoadGap
} from '../../domain/activity-calendar';
import type { PeriodItem } from '../../domain/activity-periods';

export {
	addDays,
	addMonths,
	dailyTotals,
	heatLevel,
	heatValue,
	HEAT_LIMITS,
	isCalendarDay,
	isoWeek,
	monthWeeks,
	rangeTotals,
	weekDays,
	weekStart,
	weekdayIndex,
	weekStreak,
	yearWeeks
} from '../../domain/activity-calendar';
export type {
	CalendarDay,
	DayTotals,
	HeatLevel,
	HeatMetric,
	LoadGap
} from '../../domain/activity-calendar';
export {
	buttonSpans,
	columnsOf,
	daysBetween,
	FULL_COLUMN,
	hereSpan,
	itemAt,
	layoutBlocks,
	monthBoxes,
	offsetOf,
	periodAt,
	railDay,
	railIndex,
	railMarks,
	railMonths,
	rangeOf,
	stepPeriod,
	zoomIn
} from '../../domain/activity-periods';
export type {
	Block,
	MonthBox,
	Period,
	PeriodItem,
	RailMark,
	Sizes,
	Span,
	Unit,
	View,
	ViewUnit
} from '../../domain/activity-periods';

/**
 * One saved activity as the Activities page lists it: summary fields only, never samples.
 * Measured values are null until analysis stored them, or when nothing measured them.
 */
export type ActivityListItemDto = CalendarActivity &
	Readonly<{
		/** The title the source gave it; null when it has none. */
		name: string | null;
		/** The name of the sport. */
		sportLabel: string;
		/** Mountain bike, gravel, indoor and the like; null when the source did not say. */
		kind: ActivityKind | null;
		/** The kind's name ("Gravel ride"), else the sport's label. */
		kindLabel: string;
		typed?: boolean;
		/** How the load was measured; null without load. */
		loadMethod: string | null;
		/** Why there is no load; null when there is. */
		loadGap: LoadGap | null;
		/** Distance in metres; null when unknown. */
		distanceM: number | null;
		/** Seconds in motion; null when unknown. */
		movingSeconds: number | null;
		/** Metres climbed; null when unknown. */
		elevationGainM: number | null;
		/** Average speed, in km/h; null when unknown. */
		avgSpeedKmh: number | null;
		/** Average heart rate; null when unknown. */
		avgHr: number | null;
		/** Average power, in watts; null when unknown. */
		avgPower: number | null;
		/** Energy put into the pedals, in kilojoules; null when unknown. */
		workKj: number | null;
		/** Best 5-second power from the stored power curve. */
		best5sWatts: number | null;
		/** The same per kg of the body weight in effect on its date; null without one. */
		best5sWattsPerKg: number | null;
	}>;

/** The dated activities as the period functions need them, in the same order: newest first. */
export const periodItems = (
	items: readonly ActivityListItemDto[],
	dayOf: (time: number) => CalendarDay
): PeriodItem[] =>
	items
		.filter((item) => item.recordedAt !== null)
		.map((item) => ({
			id: item.id,
			sport: item.sport,
			day: dayOf(item.recordedAt!),
			minutes: item.durationMinutes,
			simulated: item.simulated
		}));

/** The viewer's local calendar day of a timestamp: the calendar follows the athlete's clock. */
export function localDay(time: number): CalendarDay {
	const date = new Date(time);
	/** A number with two digits. */
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * List every saved activity, newest first with undated ones last. Missing measurements
 * stay null; a sport the registry no longer knows keeps its stored ID as its label.
 */
export const readActivityCalendar =
	(
		repo: RecordingRepository,
		/** The known sports, and where the body weights are kept. */
		options: Readonly<{ registry?: SportRegistry; thresholds?: ThresholdHistoryRepository }> = {}
	) =>
	async (): Promise<Result<ActivityListItemDto[]>> => {
		const registry = options.registry ?? SPORTS;
		try {
			const [records, entries] = await Promise.all([
				repo.summaries(),
				options.thresholds?.list() ?? ([] as ThresholdEntry[])
			]);
			// Sorted once: years of weights times thousands of activities adds up.
			const weights = weighedEntries(entries);
			const items = records.map((record): ActivityListItemDto => {
				const sport = sportId(record.sport);
				const known = getSport(sport, registry);
				const summary = record.summary ?? null;
				const sportLabel = sportName(sport, known.ok ? known.value.label : sport);
				const kind = isActivityKind(record.kind) ? record.kind : null;
				const best = record.bestFiveSecondWatts;
				const recordedAt = record.recordedAt ?? null;
				const weight =
					best != null && recordedAt !== null
						? (weights.find((entry) => entry.effectiveFrom <= recordedAt)?.weightKg ?? null)
						: null;
				return {
					id: record.id,
					name: record.name?.trim() || null,
					sport,
					sportLabel,
					kind,
					kindLabel: kindLabel(sport, kind, sportLabel),
					recordedAt: record.recordedAt ?? null,
					durationMinutes: trainedMinutes(record),
					tss: record.tss ?? null,
					...(record.typed === true ? { typed: true } : {}),
					loadMethod: record.loadMethod ?? null,
					loadGap: loadGap(record, known.ok && known.value.metrics.includes('load')),
					simulated: record.simulated === true,
					distanceM: summary?.distanceM ?? null,
					movingSeconds: summary?.movingSeconds ?? null,
					elevationGainM: summary?.elevationGainM ?? null,
					avgSpeedKmh: summary?.avgSpeedKmh ?? null,
					avgHr: summary?.avgHr ?? null,
					avgPower: summary?.avgPower ?? null,
					workKj: summary?.workKj ?? null,
					best5sWatts: best ?? null,
					best5sWattsPerKg: best != null && weight ? best / weight : null
				};
			});
			items.sort((a, b) => (b.recordedAt ?? -Infinity) - (a.recordedAt ?? -Infinity));
			return ok(items);
		} catch (error) {
			return err(`Cannot read activities: ${String(error)}`);
		}
	};
