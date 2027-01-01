// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the sports the coach can plan.
 */

import {
	SPORTS,
	sportName,
	type LoadStrategy,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { messages } from './messages';

/** A sport the plan form offers per training day, with the load method its history uses. */
export type PlanSportOption = Readonly<{
	/** The sport. */
	value: SportId;
	/** Its name on screen. */
	label: string;
	/** Plural for sentences such as "Your saved rides average…". */
	noun: string;
	/** How its load is measured. */
	method: Exclude<LoadStrategy, 'none'>;
}>;

/**
 * Every registered sport that scores load can be planned, so a sport added later is
 * offered with no change to the form; the planner still refuses one its catalog cannot
 * fill. A sport without load has nothing for the coach to plan against.
 */
export function planSportOptions(registry: SportRegistry = SPORTS): PlanSportOption[] {
	const m = messages();
	return Object.values(registry).flatMap((sport) =>
		sport.load === 'none' || sport.coached === false
			? []
			: [
					{
						value: sport.id,
						label: sportName(sport.id, sport.label),
						noun: m.sport_noun(sport.id, sport.label),
						method: sport.load
					}
				]
	);
}
