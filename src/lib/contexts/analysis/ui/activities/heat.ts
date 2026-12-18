// SPDX-License-Identifier: Apache-2.0
import type { DayTotals, HeatLevel, HeatMetric } from '../../application/queries/activity-calendar';
import { HEAT_LIMITS } from '../../application/queries/activity-calendar';

/**
 * One ramp for every heat cell, from the --color-heat-* tokens in base.css. Each filled
 * level is at least 3:1 against the panel and its ink at least 4.5:1 against the fill. The
 * value is also written as text, so neighbouring levels never rely on colour alone.
 */
export const HEAT_COLORS: Readonly<Record<Exclude<HeatLevel, 'unknown'>, string>> = {
	0: 'var(--color-heat-0)',
	1: 'var(--color-heat-1)',
	2: 'var(--color-heat-2)',
	3: 'var(--color-heat-3)',
	4: 'var(--color-heat-4)'
};
/** The text colour drawn on a heat cell, chosen by level so the text stays readable. */
export const heatInk = (level: HeatLevel) =>
	level === 0 || level === 'unknown'
		? 'var(--color-heat-ink-low)'
		: level === 1
			? 'var(--color-heat-ink-mid)'
			: 'var(--color-heat-ink-high)';

/** Label and unit of each calendar metric. */
export const METRICS: Readonly<Record<HeatMetric, { label: string; unit: string }>> = {
	load: { label: 'Load', unit: 'TSS' },
	time: { label: 'Time', unit: 'min' },
	count: { label: 'Activities', unit: '' }
};

/** Hours and minutes, or `--` when nothing was measured. */
export function formatMinutes(minutes: number | null | undefined): string {
	if (minutes == null || !Number.isFinite(minutes)) return '--';
	const total = Math.round(minutes);
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Whole load points, or `--` when no load was computed. */
export const formatLoad = (tss: number | null | undefined) =>
	tss == null || !Number.isFinite(tss) ? '--' : String(Math.round(tss));

/** Short value for a cell; `--` for unmeasured, empty for a day without activity. */
export function cellValue(totals: Omit<DayTotals, 'day'> | undefined, metric: HeatMetric) {
	if (!totals?.activities) return '';
	if (metric === 'count') return String(totals.activities);
	return metric === 'load' ? formatLoad(totals.tss) : formatMinutes(totals.minutes);
}

/** Full sentence for screen readers and tooltips, naming partial sums honestly. */
export function describeTotals(totals: Omit<DayTotals, 'day'> | undefined): string {
	if (!totals?.activities) return 'No activities';
	const count = `${totals.activities} ${totals.activities === 1 ? 'activity' : 'activities'}`;
	const time = `time ${formatMinutes(totals.minutes)}${totals.minutesMissing && totals.minutes != null ? ` (${totals.minutesMissing} without time)` : ''}`;
	const load = `load ${formatLoad(totals.tss)}${totals.tssMissing && totals.tss != null ? ` (${totals.tssMissing} without load)` : ''}`;
	return `${count}, ${time}, ${load}`;
}

/** Legend entries for the fixed level bounds of a metric. */
export function legend(metric: HeatMetric): { level: HeatLevel; label: string }[] {
	const [a, b, c] = HEAT_LIMITS[metric];
	const unit = METRICS[metric].unit;
	const show = (n: number) => (metric === 'time' ? formatMinutes(n) : String(n));
	const suffix = unit && metric !== 'time' ? ` ${unit}` : '';
	return [
		{ level: 0, label: 'None' },
		{ level: 1, label: metric === 'count' ? '1' : `Under ${show(a)}${suffix}` },
		{ level: 2, label: metric === 'count' ? '2' : `${show(a)}-${show(b)}${suffix}` },
		{ level: 3, label: metric === 'count' ? '3' : `${show(b)}-${show(c)}${suffix}` },
		{ level: 4, label: `${show(c)}${metric === 'count' ? '' : suffix} or more` },
		{ level: 'unknown', label: 'Not measured' }
	];
}

/** Long, localized date for labels. Days are read at local noon to avoid zone edges. */
export const longDate = (day: string, options: Intl.DateTimeFormatOptions = {}) =>
	new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		...options
	});
