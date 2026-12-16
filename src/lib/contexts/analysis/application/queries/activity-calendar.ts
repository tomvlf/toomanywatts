// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { SPORTS, getSport, sportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { RecordingRepository } from '../../domain/ports';
import {
	loadGap,
	type CalendarActivity,
	type CalendarDay,
	type LoadGap
} from '../../domain/activity-calendar';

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

/** One saved activity as the Activities page lists it: summary fields only, never samples. */
export type ActivityListItemDto = CalendarActivity &
	Readonly<{ sportLabel: string; loadMethod: string | null; loadGap: LoadGap | null }>;

/** The viewer's local calendar day of a timestamp: the calendar follows the athlete's clock. */
export function localDay(time: number): CalendarDay {
	const date = new Date(time);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * List every saved activity, newest first with undated ones last. Missing measurements
 * stay null; a sport the registry no longer knows keeps its stored ID as its label.
 */
export const readActivityCalendar =
	(repo: RecordingRepository, registry: SportRegistry = SPORTS) =>
	async (): Promise<Result<ActivityListItemDto[]>> => {
		try {
			const records = await repo.list();
			const items = records.map((record): ActivityListItemDto => {
				const sport = sportId(record.sport);
				const known = getSport(sport, registry);
				return {
					id: record.id,
					sport,
					sportLabel: known.ok ? known.value.label : sport,
					recordedAt: record.recordedAt ?? null,
					durationMinutes: record.durationMinutes ?? null,
					tss: record.tss ?? null,
					loadMethod: record.loadMethod ?? null,
					loadGap: loadGap(record, known.ok && known.value.metrics.includes('load')),
					simulated: record.simulated === true
				};
			});
			items.sort((a, b) => (b.recordedAt ?? -Infinity) - (a.recordedAt ?? -Infinity));
			return ok(items);
		} catch (error) {
			return err(`Cannot read activities: ${String(error)}`);
		}
	};
