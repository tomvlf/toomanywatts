// SPDX-License-Identifier: Apache-2.0
import {
	SPORTS,
	type LoadStrategy,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';

/** A sport the plan form offers per training day, with the load method its history uses. */
export type PlanSportOption = Readonly<{
	value: SportId;
	label: string;
	/** Plural for sentences such as "Your saved rides average…". */
	noun: string;
	method: Exclude<LoadStrategy, 'none'>;
}>;

/**
 * Every registered sport that scores load can be planned, so a sport added later is
 * offered with no change to the form; the planner still refuses one its catalog cannot
 * fill. A sport without load has nothing for the coach to plan against.
 */
export function planSportOptions(registry: SportRegistry = SPORTS): PlanSportOption[] {
	return Object.values(registry).flatMap((sport) =>
		sport.load === 'none'
			? []
			: [
					{
						value: sport.id,
						label: sport.label,
						noun: `${sport.label.toLowerCase()}s`,
						method: sport.load
					}
				]
	);
}
