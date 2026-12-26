// SPDX-License-Identifier: Apache-2.0
/**
 * @file Warns when a goal plan grows fast.
 */

import type { AppliedRule } from '../goal-model';
import { RAMP_RATE } from './phase-policy';
import { SESSION_SPIKE_LIMITS } from './session-spike';

/**
 * Goal plans follow a straight line to what the goal asks, however steep. This says so when the
 * line is steeper than a season plan may be; it never changes the plan. Sources and labels:
 * docs/coach-evidence.md.
 */

/** What one week asks; null when unknown. */
export type GrowthWeek = Readonly<{ minutes: number | null; longest: number | null }>;

/** Season plans compare a week with the most of the four weeks before it. */
const ENVELOPE_WEEKS = 4;

/**
 * The steepest step of a week above the most of the four weeks before it, as a share, when it
 * passes the limit; null when none does. A step from nothing has no share. Targets are whole
 * minutes, so one minute over the limit is rounding, not growth.
 */
function steepest(values: readonly (number | null)[], limit: number): number | null {
	let most: number | null = null;
	for (let week = 1; week < values.length; week++) {
		const value = values[week] ?? 0;
		const before = Math.max(
			...values.slice(Math.max(0, week - ENVELOPE_WEEKS), week).map((minutes) => minutes ?? 0)
		);
		if (before <= 0 || value <= before * (1 + limit) + 1) continue;
		most = Math.max(most ?? 0, value / before - 1);
	}
	return most;
}

/**
 * The warning for a plan that grows faster than a season plan with good evidence may: 5% a week
 * in total time or 10% in the longest session. `start` is the week before the first one.
 */
export function goalGrowth(start: GrowthWeek, weeks: readonly GrowthWeek[]): AppliedRule | null {
	const all = [start, ...weeks];
	const longestLimit = SESSION_SPIKE_LIMITS.default! - 1;
	const minutes = steepest(
		all.map((week) => week.minutes),
		RAMP_RATE.supported
	);
	const longest = steepest(
		all.map((week) => week.longest),
		longestLimit
	);
	if (minutes === null && longest === null) return null;
	/** Writes a share as a whole percentage. */
	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const steps = [
		...(minutes === null
			? []
			: [`weekly time up to ${percent(minutes)} a week (limit ${percent(RAMP_RATE.supported)})`]),
		...(longest === null
			? []
			: [`longest session up to ${percent(longest)} (limit ${percent(longestLimit)})`])
	];
	return { id: 'goal-growth-fast', explanation: `Grows fast: ${steps.join(', ')}.` };
}
