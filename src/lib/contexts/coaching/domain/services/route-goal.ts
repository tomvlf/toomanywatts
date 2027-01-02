// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns a road the athlete wants to ride into a training goal. First it estimates how long that
 * road takes this rider, then it reads what to train for from the goals the owner approved. Rule
 * `goal-route`; every number here is a product choice, see docs/coach-evidence.md.
 */

import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { speedFromPower } from '$lib/shared-kernel/road-model';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { GoalRoute, GoalTemplate } from '../goal-model';
import {
	CENTURY_LONGEST_SESSION_MINUTES,
	CENTURY_WEEKLY_MINUTES,
	GRAN_FONDO_LONGEST_SESSION_MINUTES,
	GRAN_FONDO_WEEKLY_MINUTES,
	HOLIDAY_RIDES_LONGEST_SESSION_MINUTES,
	HOLIDAY_RIDES_WEEKLY_MINUTES,
	MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES,
	MOUNTAIN_STAGE_5_WEEKLY_MINUTES,
	getGoalTemplate
} from './goal-templates';

/** The share of FTP a rider holds all day long: steady, not racing. */
export const ROUTE_EFFORT = 0.65;
/** Nobody is assumed to ride downhill faster than this, in km/h: corners, traffic and care. */
export const ROUTE_MAX_KMH = 50;
/** Tyres and air on a real road: rougher and more upright than the indoor simulator's rider. */
const OUTSIDE = { crr: 0.005, cdA: 0.32 } as const;
/** Hard minutes as a share of the week, as in every approved goal. */
export const ROUTE_HARD_SHARE = 0.2;

/** Who rides, as far as the time on the road depends on it. */
export type RouteRider = Readonly<{
	/** The power the rider can hold for about an hour, in watts. */
	ftpWatts: number;
	/** Body weight, in kilograms. */
	riderKg: number;
	/** The weight of the bike, in kilograms. */
	bikeKg: number;
}>;

/**
 * How many minutes this road takes, riding steadily without stops. The speed is worked out once for each
 * tenth of a percent of steepness and then reused, so a road of 120 km costs under a millisecond.
 */
export function routeMinutes(points: readonly ProfilePoint[], rider: RouteRider): Result<number> {
	const { ftpWatts, riderKg, bikeKg } = rider;
	if (!(ftpWatts > 0)) return err('Your FTP is needed to estimate the time.');
	if (!(riderKg > 0) || !(bikeKg >= 0)) return err('Your weight is needed to estimate the time.');
	if (points.length < 2) return err('This route has no elevation to ride.');
	/** Metres per second for a steepness, in tenths of a percent. */
	const speeds = new Map<number, number>();
	let seconds = 0;
	for (let i = 1; i < points.length; i++) {
		const [from, to] = [points[i - 1]!, points[i]!];
		const steepness = Math.round((from.grade + to.grade) * 5);
		let speed = speeds.get(steepness);
		if (speed === undefined) {
			const kmh = speedFromPower(ftpWatts * ROUTE_EFFORT, steepness / 10, {
				...OUTSIDE,
				massKg: riderKg + bikeKg
			});
			if (!kmh.ok) return kmh;
			speed = Math.min(kmh.value, ROUTE_MAX_KMH) / 3.6;
			speeds.set(steepness, speed);
		}
		seconds += (to.d - from.d) / speed;
	}
	return Number.isFinite(seconds) ? ok(seconds / 60) : err('The time on this route is unknown.');
}

/**
 * The approved goals, each at the minutes its event takes a rider of 75 kg with an FTP of 220 W on a 9 kg
 * bike. The test works the first three out again from a plain test road; 480 is the owner's choice.
 */
export const ROUTE_GOAL_LADDER = [
	{
		minutes: 139,
		weekly: HOLIDAY_RIDES_WEEKLY_MINUTES,
		longest: HOLIDAY_RIDES_LONGEST_SESSION_MINUTES
	},
	{ minutes: 232, weekly: CENTURY_WEEKLY_MINUTES, longest: CENTURY_LONGEST_SESSION_MINUTES },
	{ minutes: 327, weekly: GRAN_FONDO_WEEKLY_MINUTES, longest: GRAN_FONDO_LONGEST_SESSION_MINUTES },
	{
		minutes: 480,
		weekly: MOUNTAIN_STAGE_5_WEEKLY_MINUTES,
		longest: MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES
	}
] as const;

/** What a road asks of the athlete, in whole minutes. */
export type RouteRequirement = Readonly<{
	/** Training in the biggest week. */
	weeklyMinutes: number;
	/** The longest ride. */
	longestSessionMinutes: number;
	/** Hard minutes in a week. */
	intensityMinutes: number;
}>;

/**
 * What to train for, for a road that takes this many minutes. Between two approved goals the numbers slide
 * evenly. A shorter road asks no less than the lightest goal and a longer one no more than the heaviest:
 * nothing is asked that the owner never approved, so a very long day can still take more than this.
 */
export function routeRequirement(minutes: number): RouteRequirement {
	const top = ROUTE_GOAL_LADDER.length - 1;
	const above = ROUTE_GOAL_LADDER.findIndex((step) => minutes <= step.minutes);
	const high = ROUTE_GOAL_LADDER[above < 0 ? top : above]!;
	const low = ROUTE_GOAL_LADDER[above < 0 ? top : Math.max(0, above - 1)]!;
	const share = high === low ? 0 : (minutes - low.minutes) / (high.minutes - low.minutes);
	/** A number between those of the two goals. */
	const between = (a: number, b: number) => Math.round(a + (b - a) * share);
	const weeklyMinutes = between(low.weekly, high.weekly);
	return {
		weeklyMinutes,
		longestSessionMinutes: between(low.longest, high.longest),
		intensityMinutes: Math.round(weeklyMinutes * ROUTE_HARD_SHARE)
	};
}

/** Rides of at least this many minutes say how long days go: their pace is not that of a short ride. */
export const LONG_RIDE_MINUTES = 180;
/** The correction looks at this many of the newest long rides. */
export const OWN_RIDES = 10;
/** With fewer long rides than this there is no correction: one odd day would decide everything. */
export const OWN_RIDES_LEAST = 3;

/**
 * How much slower or faster than the plain estimate this athlete really rides long days: 1.2 means a
 * fifth longer. Each number is the time a long ride took, divided by the plain estimate for that same
 * road, newest first. The middle one counts, so a single odd day changes little. Rough ground, wind and
 * riding easier than the rule assumes are all in it, without knowing which.
 */
export function ownPace(ratios: readonly number[]): number {
	const usable = ratios.filter((ratio) => Number.isFinite(ratio) && ratio > 0).slice(0, OWN_RIDES);
	if (usable.length < OWN_RIDES_LEAST) return 1;
	const sorted = usable.toSorted((a, b) => a - b);
	const half = sorted.length >> 1;
	return sorted.length % 2 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
}

/**
 * The id a plan for the athlete's own road is saved with. It is no template: the list of goals does not
 * hold it, so the AI advisor cannot ask for it either.
 */
export const ROUTE_GOAL_ID = 'gpx-route';
/** What the goal is called. */
const ROUTE_NAMES: Record<Locale, string> = {
	en: 'Your route',
	fr: 'Votre itinéraire',
	nl: 'Jouw route'
};

/** The goal of a plan for the athlete's own road, in the shape the planner knows. */
function routeTemplate(route: GoalRoute): Result<GoalTemplate> {
	const { weeklyMinutes, longestSessionMinutes, intensityMinutes } = route.required;
	if (
		![weeklyMinutes, longestSessionMinutes, intensityMinutes].every(
			(minutes) => Number.isFinite(minutes) && minutes > 0
		)
	)
		return err('goal-route: the training for this route is unknown.');
	return ok({
		id: ROUTE_GOAL_ID,
		version: 1,
		name: ROUTE_NAMES[getLocale()],
		sport: 'ride',
		stages: 1,
		required: { weeklyMinutes, longestSessionMinutes, intensityMinutes, loadByMethod: [] }
	});
}

/** The numbers a goal plan trains for: those of the athlete's own road, or of the template they chose. */
export const goalTemplateFor = (
	goal: Readonly<{ goalTemplateId?: string; goalRoute?: GoalRoute }>
): Result<GoalTemplate> =>
	goal.goalRoute ? routeTemplate(goal.goalRoute) : getGoalTemplate(goal.goalTemplateId ?? '');
