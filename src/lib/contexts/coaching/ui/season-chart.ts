// SPDX-License-Identifier: Apache-2.0
/**
 * @file Names and colors for the parts of a season. The names follow the active locale; read
 * them with `phaseName()` inside a component or function, never at module top level.
 */

import { formatDate } from '$lib/shared-kernel/format';
import type { PlanPreviewWeek } from '../application/dto';
import { messages } from './messages';

/** One of the parts of a season. */
export type Phase = PlanPreviewWeek['phase'];

/** Phase letters and colors; the letter and the name carry the meaning, not the color. */
export const PHASES: Readonly<
	Record<Phase, Readonly<{ letter: string; color: string }>>
> = {
	base: { letter: 'B', color: 'var(--color-series-1)' },
	build: { letter: 'U', color: 'var(--color-series-3)' },
	peak: { letter: 'P', color: 'var(--color-series-5)' },
	recovery: { letter: 'R', color: 'var(--color-series-2)' },
	taper: { letter: 'T', color: 'var(--color-series-4)' }
};

/** The catalog key of each phase's name and meaning. */
const PHASE_KEY = {
	base: 'phase_base',
	build: 'phase_build',
	peak: 'phase_peak',
	recovery: 'phase_recovery',
	taper: 'phase_taper'
} as const;

/** The phase's name on screen, in the active locale. */
export function phaseName(phase: Phase): string {
	return messages()[PHASE_KEY[phase]];
}

/** The phase's name as a standalone label, with a capital first letter. */
export function phaseTitle(phase: Phase): string {
	const name = phaseName(phase);
	return name.charAt(0).toUpperCase() + name.slice(1);
}

/** What the phase is for, in the active locale. */
export function phaseWhy(phase: Phase): string {
	const m = messages();
	switch (phase) {
		case 'base':
			return m.phase_base_why;
		case 'build':
			return m.phase_build_why;
		case 'peak':
			return m.phase_peak_why;
		case 'recovery':
			return m.phase_recovery_why;
		case 'taper':
			return m.phase_taper_why;
	}
}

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
