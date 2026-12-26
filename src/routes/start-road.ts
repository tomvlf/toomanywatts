// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the Start button of a road does, wherever that road is shown: a climb, an activity or a
 * route. It opens the Train page with that road in front; the rider connects the sensors there.
 */

import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import type { CourseSource } from '$lib/activity';
import { defaultSport } from '$lib/shared-kernel/sports';
import type { Again } from './activity/[id]/again';

/**
 * Opens the Train page on this road. The sport goes along because only a bike trainer can imitate a
 * slope, whatever sport the rider looked at last.
 */
export const startRoad = (course: CourseSource) =>
	goto(resolve('/player'), { state: { course, sport: defaultSport } });

/** Opens the Train page on what an activity did: its workout, which knows its own sport, or its road. */
export const startAgain = (again: Again) =>
	'course' in again
		? startRoad(again.course)
		: goto(resolve('/player'), { state: { workoutId: again.workoutId } });
