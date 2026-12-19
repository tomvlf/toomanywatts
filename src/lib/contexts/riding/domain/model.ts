// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { WorkoutRecord } from './workout-run';
import type { CourseSource } from './course-ride';

/** Execution identity across sports. Analysis owns measurements and Outdoor owns any GPS path. */
export type RideSession = Readonly<{
	id: ID;
	sport?: SportId;
	recordingId: ID;
	mode: 'indoor' | 'outdoor';
	trackId?: ID;
	planId?: ID;
	plannedSessionId?: ID;
	/** The structured workout the cockpit ran during this session, if any. */
	workout?: WorkoutRecord;
	/** The route or own climb an indoor free ride followed; never beside a workout. */
	course?: CourseSource;
}>;
