// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the app remembers of a ride, besides the readings and the GPS track.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { WorkoutRecord } from './workout-run';
import type { CourseSource } from './course-ride';

/** Execution identity across sports. Analysis owns measurements and Outdoor owns any GPS path. */
export type RideSession = Readonly<{
	/** The unique name of the ride. */
	id: ID;
	/** The sport; missing in very old rides. */
	sport?: SportId;
	/** The activity with its readings. */
	recordingId: ID;
	/** On a trainer, or outside. */
	mode: 'indoor' | 'outdoor';
	/** Its GPS track, when there is one. */
	trackId?: ID;
	/** The plan it belongs to, when there is one. */
	planId?: ID;
	/** The planned session it was, when there is one. */
	plannedSessionId?: ID;
	/** The structured workout the cockpit ran during this session, if any. */
	workout?: WorkoutRecord;
	/** The route or own climb an indoor free ride followed; never beside a workout. */
	course?: CourseSource;
}>;
