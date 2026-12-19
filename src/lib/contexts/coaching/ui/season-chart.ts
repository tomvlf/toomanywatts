// SPDX-License-Identifier: Apache-2.0
import type { PlanPreviewDto, PlanPreviewWeek } from '../application/dto';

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

/** Phase order for the legend: the order a season usually runs through. */
export const PHASE_ORDER: readonly Phase[] = ['base', 'build', 'peak', 'recovery', 'taper'];

/** A round axis step that gives about four gridlines. */
function niceStep(max: number): number {
	const raw = max / 4;
	const power = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((f) => f * power).find((candidate) => candidate >= raw);
	return step ?? 10 * power;
}

/** References further than this multiple above the tallest bar point off the chart instead. */
const REFERENCE_REACH = 2.2;

/**
 * The minute axis: from zero to just above the tallest week. The ceiling, and the tier
 * minimum when the ceiling falls short of it, join the axis while they sit within reach of
 * the bars; one far above them is marked off the chart instead of flattening every bar.
 */
export function minuteAxis(preview: PlanPreviewDto): Readonly<{ max: number; ticks: number[] }> {
	const tallest = Math.max(
		1,
		...preview.weeks.map((week) => Math.max(week.targetMinutes, week.scheduledMinutes))
	);
	const references = [preview.ceilingMinutes, preview.belowTier ? preview.tier.min : 0].filter(
		(minutes) => minutes <= tallest * REFERENCE_REACH
	);
	const highest = Math.max(tallest, ...references);
	const step = niceStep(highest);
	const max = Math.ceil((highest * 1.08) / step) * step;
	return { max, ticks: Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step) };
}

/** Whole minutes for display; the planner may schedule a library workout's half minute. */
export const wholeMinutes = (minutes: number): number => Math.round(minutes);

/** A value's height as a percentage of the axis, clamped to the plot. */
export const percentOf = (minutes: number, max: number): number =>
	Math.max(0, Math.min(100, (minutes / max) * 100));

/** The tier band within the axis; null when the whole band sits above it. */
export function tierBand(
	preview: PlanPreviewDto,
	max: number
): Readonly<{ from: number; to: number }> | null {
	if (preview.tier.min >= max) return null;
	return { from: percentOf(preview.tier.min, max), to: percentOf(preview.tier.max, max) };
}

/** Consecutive weeks of one phase, as one ribbon run (1-based, inclusive). */
export type PhaseRun = Readonly<{ phase: Phase; from: number; to: number }>;

export function phaseRuns(weeks: readonly PlanPreviewWeek[]): PhaseRun[] {
	const runs: PhaseRun[] = [];
	for (const week of weeks) {
		const last = runs.at(-1);
		if (last && last.phase === week.phase && last.to === week.number - 1)
			runs[runs.length - 1] = { ...last, to: week.number };
		else runs.push({ phase: week.phase, from: week.number, to: week.number });
	}
	return runs;
}

/** Label every week while they fit, else every nth plus the last one. */
export function axisLabelEvery(weeks: number): number {
	return weeks <= 20 ? 1 : Math.ceil(weeks / 12);
}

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
