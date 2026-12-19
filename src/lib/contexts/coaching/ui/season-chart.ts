// SPDX-License-Identifier: Apache-2.0
import type { PlanPreviewWeek } from '../application/dto';

type Phase = PlanPreviewWeek['phase'];

/** Phase names, letters and colors; the letter and the name carry the meaning, not the color. */
export const PHASES: Readonly<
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

/** Minutes as `h:mm`, the way the rest of the coach states durations. */
export function hoursMinutes(minutes: number): string {
	const whole = Math.round(minutes);
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** A week's dates as "12–18 Feb", in UTC like the plan calendar. */
export function weekRange(week: Pick<PlanPreviewWeek, 'startDate' | 'endDate'>): string {
	const day = (date: string) =>
		new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'short',
			timeZone: 'UTC'
		});
	const [startDay, startMonth] = day(week.startDate).split(' ');
	const end = day(week.endDate);
	return end.endsWith(startMonth) && week.startDate !== week.endDate
		? `${startDay}–${end}`
		: week.startDate === week.endDate
			? end
			: `${day(week.startDate)} – ${end}`;
}
