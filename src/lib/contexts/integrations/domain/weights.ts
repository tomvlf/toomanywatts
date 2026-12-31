// SPDX-License-Identifier: Apache-2.0
/**
 * @file Chooses which of many years of weighings are worth keeping.
 */

import { addDays, type Day } from './history';

/** How many years of weights to fetch. */
export const WEIGHT_YEARS = 10;
/** Weights are kept at most this often: daily ups and downs are water, not training. */
export const WEIGHT_STEP_DAYS = 7;
/** Days in one year of the span. */
const YEAR_DAYS = 365;

/** A day on the scales. */
export type Weighing = Readonly<{ day: Day; kg: number }>;

/**
 * The connection whose older weights are in. They come once per connection, so a weight the
 * athlete removes stays removed; connecting again fetches them again.
 */
export type WeightImport = Readonly<{ athleteId: string; connectedAt: number }>;

/**
 * The whole span to ask for in ONE request: the last WEIGHT_YEARS years up to today. The
 * wellness endpoint takes a date range, so ten years of weighings cost one request, not ten.
 */
export const weightRange = (today: Day): Readonly<{ oldest: Day; newest: Day }> => ({
	oldest: addDays(today, -WEIGHT_YEARS * YEAR_DAYS + 1),
	newest: today
});

/**
 * The weighings worth keeping, oldest first: the first one, then a changed weight at least a
 * week after the last one kept, and always the newest, which is the weight from then on.
 */
export function keptWeights(weighings: readonly Weighing[]): Weighing[] {
	const sorted = [...weighings].sort((a, b) => (a.day < b.day ? -1 : 1));
	const kept: Weighing[] = [];
	for (const [index, { day, kg }] of sorted.entries()) {
		const last = kept.at(-1);
		const rounded = Math.round(kg * 10) / 10;
		const due = !last || (rounded !== last.kg && day >= addDays(last.day, WEIGHT_STEP_DAYS));
		if (due || index === sorted.length - 1) kept.push({ day, kg: rounded });
	}
	return kept;
}
