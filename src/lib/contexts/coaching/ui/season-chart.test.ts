// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { PlanPreviewDto, PlanPreviewWeek } from '../application/dto';
import {
	axisLabelEvery,
	hoursMinutes,
	wholeMinutes,
	minuteAxis,
	percentOf,
	phaseRuns,
	tierBand,
	weekRange
} from './season-chart';

const week = (
	number: number,
	phase: PlanPreviewWeek['phase'],
	minutes: number
): PlanPreviewWeek => ({
	number,
	startDate: '2026-01-01',
	endDate: '2026-01-07',
	days: 7,
	phase,
	targetMinutes: minutes,
	scheduledMinutes: minutes,
	hardMinutes: 0,
	sessions: 3,
	hardSessions: 0,
	emptyDays: 0
});

const preview = (overrides: Partial<PlanPreviewDto> = {}): PlanPreviewDto => ({
	weeks: [week(1, 'base', 360), week(2, 'base', 378), week(3, 'recovery', 277)],
	ceilingMinutes: 600,
	tier: { name: 'high', min: 660, max: 900 },
	belowTier: true,
	confidence: 'low',
	rampPercent: 5,
	taperDays: 3,
	peak: { week: 2, minutes: 378 },
	totalMinutes: 1015,
	totalSessions: 9,
	hardSessions: 0,
	notes: [],
	...overrides
});

it('starts the axis at zero and reaches the tier minimum when the ceiling falls short', () => {
	const axis = minuteAxis(preview());
	expect(axis.ticks[0]).toBe(0);
	expect(axis.max).toBeGreaterThanOrEqual(660);
	expect(axis.ticks.at(-1)).toBe(axis.max);
	// Within the tier the band is not forced into view: the ceiling and targets decide.
	expect(minuteAxis(preview({ belowTier: false, ceilingMinutes: 300 })).max).toBeLessThan(660);
});

it('fits the bars when the ceiling and tier sit far above them, as without history', () => {
	const small = preview({ weeks: [week(1, 'base', 90), week(2, 'base', 92)], ceilingMinutes: 435 });
	const axis = minuteAxis(small);
	expect(axis.max).toBeGreaterThanOrEqual(92);
	expect(axis.max).toBeLessThan(435);
	expect(tierBand(small, axis.max)).toBeNull();
});

it('clamps heights to the plot and hides a tier band that sits above it', () => {
	expect(percentOf(150, 300)).toBe(50);
	expect(percentOf(900, 300)).toBe(100);
	expect(percentOf(-5, 300)).toBe(0);
	expect(tierBand(preview(), 700)).toEqual({ from: (660 / 700) * 100, to: 100 });
	expect(tierBand(preview(), 600)).toBeNull();
});

it('merges consecutive weeks of one phase into one ribbon run', () => {
	expect(
		phaseRuns([week(1, 'base', 1), week(2, 'base', 1), week(3, 'recovery', 1), week(4, 'base', 1)])
	).toEqual([
		{ phase: 'base', from: 1, to: 2 },
		{ phase: 'recovery', from: 3, to: 3 },
		{ phase: 'base', from: 4, to: 4 }
	]);
});

it('thins axis labels for long seasons and formats durations and dates', () => {
	expect(axisLabelEvery(18)).toBe(1);
	expect(axisLabelEvery(52)).toBe(5);
	expect(hoursMinutes(605)).toBe('10:05');
	expect(wholeMinutes(99.5)).toBe(100);
	expect(weekRange({ startDate: '2026-02-12', endDate: '2026-02-18' })).toBe('12–18 Feb');
	expect(weekRange({ startDate: '2026-02-26', endDate: '2026-03-04' })).toBe('26 Feb – 4 Mar');
	expect(weekRange({ startDate: '2026-03-04', endDate: '2026-03-04' })).toBe('4 Mar');
});
