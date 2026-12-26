// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names and colors for the parts of a season.
 */

import { formatDate } from '$lib/shared-kernel/format';
import type { PlanPreviewWeek } from '../application/dto';

/** One of the parts of a season. */
type Phase = PlanPreviewWeek['phase'];

/** Phase names, letters and colors; the letter and the name carry the meaning, not the color. */
export const PHASES: Readonly<
	/** The name, letter, color and meaning of each part. */
	Record<Phase, Readonly<{ name: string; letter: string; color: string; why: string }>>
> = {
	base: {
		name: 'Base',
		letter: 'B',
		color: 'var(--color-series-1)',
		why: 'Base: mostly easy endurance work to build the aerobic engine.'
	},
	build: {
		name: 'Build',
		letter: 'U',
		color: 'var(--color-series-3)',
		why: 'Build: sweet spot and threshold work join the endurance rides.'
	},
	peak: {
		name: 'Peak',
		letter: 'P',
		color: 'var(--color-series-5)',
		why: 'Peak: the most specific, hardest work before the taper.'
	},
	recovery: {
		name: 'Recovery',
		letter: 'R',
		color: 'var(--color-series-2)',
		why: 'Recovery: every fourth week drops to 70% of the prior weeks to absorb the training.'
	},
	taper: {
		name: 'Taper',
		letter: 'T',
		color: 'var(--color-series-4)',
		why: 'Taper: volume steps down toward 55% of the last normal week, so you arrive fresh.'
	}
};

/** Whole minutes for display; the planner may schedule a library workout's half minute. */
export const wholeMinutes = (minutes: number): number => Math.round(minutes);

/** A week's dates as "12–18 Feb", in UTC like the plan calendar. */
export function weekRange(week: Pick<PlanPreviewWeek, 'startDate' | 'endDate'>): string {
	/** Writes a date as a day and month. */
	const day = (date: string) => formatDate(date, 'day');
	const [startDay, startMonth] = day(week.startDate).split(' ');
	const end = day(week.endDate);
	return end.endsWith(startMonth) && week.startDate !== week.endDate
		? `${startDay}–${end}`
		: week.startDate === week.endDate
			? end
			: `${day(week.startDate)} – ${end}`;
}
