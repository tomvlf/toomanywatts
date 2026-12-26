// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides what the Start button on an activity does: the same thing again. That is the same
 * workout when the activity followed one, and otherwise the same road.
 */

import type { CourseSource } from '$lib/activity';
import { getSport, sportId } from '$lib/shared-kernel/sports';

/** What the Train page opens on: a workout or a road, never both. */
export type Again = Readonly<{ workoutId: string } | { course: CourseSource }>;

/**
 * What doing this activity again means, or null when there is nothing to repeat; then there is no
 * button. The watts that were ridden are never copied: the workout or the road sets the effort.
 */
export function againFrom(activity: {
	/** The unique name of the activity. */
	id: string;
	/** Its sport. */
	sport?: string;
	/** The workout it followed, and its title; the title is null when the workout is gone. */
	workout: Readonly<{ id: string; name: string | null }> | null;
	/** The road it followed on the trainer. */
	course: CourseSource | null;
	/** Whether heights were measured along its own GPS track. */
	measuredRoad: boolean;
}): Again | null {
	const { id, workout, course } = activity;
	if (workout && workout.name !== null) return { workoutId: workout.id };
	if (course) return { course };
	const sport = getSport(sportId(activity.sport));
	// Only a bike trainer can imitate a slope, so the road of a run is not offered.
	const hills = sport.ok && sport.value.indoorControl.includes('slope');
	return hills && activity.measuredRoad ? { course: { kind: 'activity', id } } : null;
}
