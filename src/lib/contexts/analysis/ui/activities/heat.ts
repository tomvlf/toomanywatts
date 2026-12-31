// SPDX-License-Identifier: Apache-2.0
/**
 * @file Colors and words for the calendar in which busy days are darker.
 */

import type { DayTotals, HeatLevel, HeatMetric } from '../../application/queries/activity-calendar';
import { HEAT_LIMITS } from '../../application/queries/activity-calendar';
import { messages, type Messages } from '../messages';

/** The catalog keys that hold a plain word. */
type Word = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
/** Read a word when it is shown, so a language switch re-mounts with the new words. */
const w = (key: Word): string => messages()[key];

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

/** Label and unit of each calendar metric; the label is read when shown. */
export const METRICS: Readonly<Record<HeatMetric, { label: string; unit: string }>> = {
	load: {
		get label() {
			return w('stat_load');
		},
		unit: 'TSS'
	},
	time: {
		get label() {
			return w('stat_time');
		},
		unit: 'min'
	},
	count: {
		get label() {
			return w('activities');
		},
		unit: ''
	}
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

/** Full sentence for screen readers and tooltips, naming partial sums honestly. */
export function describeTotals(totals: Omit<DayTotals, 'day'> | undefined): string {
	const m = messages();
	if (!totals?.activities) return m.no_activities;
	const count = m.activities_count(totals.activities);
	const time =
		totals.minutesMissing && totals.minutes != null
			? m.heat_time_missing(formatMinutes(totals.minutes), totals.minutesMissing)
			: m.heat_time(formatMinutes(totals.minutes));
	const load =
		totals.tssMissing && totals.tss != null
			? m.heat_load_missing(formatLoad(totals.tss), totals.tssMissing)
			: m.heat_load(formatLoad(totals.tss));
	return `${count}, ${time}, ${load}`;
}

/** Legend entries for the fixed level bounds of a metric. */
export function legend(metric: HeatMetric): { level: HeatLevel; label: string }[] {
	const m = messages();
	const [a, b, c] = HEAT_LIMITS[metric];
	const unit = METRICS[metric].unit;
	/** Writes the number as time or as a count. */
	const show = (n: number) => (metric === 'time' ? formatMinutes(n) : String(n));
	const suffix = unit && metric !== 'time' ? ` ${unit}` : '';
	return [
		{ level: 0, label: m.heat_none },
		{ level: 1, label: metric === 'count' ? '1' : m.heat_under(`${show(a)}${suffix}`) },
		{ level: 2, label: metric === 'count' ? '2' : `${show(a)}-${show(b)}${suffix}` },
		{ level: 3, label: metric === 'count' ? '3' : `${show(b)}-${show(c)}${suffix}` },
		{
			level: 4,
			label: m.heat_or_more(`${show(c)}${metric === 'count' ? '' : suffix}`)
		},
		{ level: 'unknown', label: m.heat_not_measured }
	];
}
