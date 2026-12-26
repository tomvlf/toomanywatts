// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores a finished ride.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { isCourseKind, isCoursePart } from '../../domain/course-ride';
import type { RideSession } from '../../domain/model';
import type { RideSessionRepository } from '../../domain/ports';
import '../../domain/events';
import { getSport, sportId, type SportRegistry } from '$lib/shared-kernel/sports';

/** A complete ride session, as the cockpit hands it over to be saved. */
export type SaveSessionInput = RideSession;

/**
 * Validate links and commit an immutable session before notifying local consumers.
 * An identical retry republishes the event so a missed review can be recovered.
 */
export const SaveSession =
	(repository: RideSessionRepository, bus: EventBus, registry?: SportRegistry) =>
	async (session: SaveSessionInput): Promise<Result<void>> => {
		const sport = getSport(sportId(session.sport), registry);
		if (!sport.ok) return sport;
		if (!session.id.trim()) return err('Ride session ID is required.');
		if (!session.recordingId.trim()) return err('Saved recording ID is required.');
		if (session.mode !== 'indoor' && session.mode !== 'outdoor')
			return err('Ride session mode must be indoor or outdoor.');
		// An unplanned activity has neither link. One alone cannot identify the plan entry to review.
		if ((session.planId === undefined) !== (session.plannedSessionId === undefined))
			return err('A planned ride must include both planId and plannedSessionId.');
		if (session.planId !== undefined && !session.planId.trim())
			return err('Plan ID must not be empty.');
		if (session.plannedSessionId !== undefined && !session.plannedSessionId.trim())
			return err('Planned session ID must not be empty.');
		if (session.trackId !== undefined && !session.trackId.trim())
			return err('Track ID must not be empty.');
		const workout = session.workout;
		if (workout !== undefined) {
			if (!workout.workoutId.trim()) return err('Workout ID must not be empty.');
			if (session.mode !== 'indoor') return err('Only indoor sessions run workout steps.');
			if (!workout.laps.every((lap) => Number.isFinite(lap.seconds) && lap.seconds >= 0))
				return err('Workout laps need non-negative durations.');
			if (
				!workout.targetWatts.every(
					(watts) => watts === null || (Number.isFinite(watts) && watts >= 0)
				)
			)
				return err('Workout targets must be watts or empty.');
		}

		const course = session.course;
		if (course !== undefined) {
			if (!isCourseKind(course.kind)) return err('This kind of course is unknown.');
			if (!course.id.trim()) return err('Course ID must not be empty.');
			if (course.part && !isCoursePart(course.part))
				return err('A part of a course needs a start before its end.');
			if (session.mode !== 'indoor') return err('Only indoor sessions follow a course.');
			if (workout !== undefined) return err('A course cannot run beside a workout.');
		}

		let saved: Result<void>;
		try {
			saved = await repository.save({ ...session, sport: sport.value.id });
		} catch (error) {
			return err(`Cannot save ride session: ${String(error)}`);
		}
		if (!saved.ok) return err(`Cannot save ride session: ${saved.error}`);

		// Coaching looks up Analysis data, not the session envelope. Keep the event keyed accordingly.
		bus.emit('SessionSaved', {
			id: session.recordingId,
			...(session.trackId === undefined ? {} : { trackId: session.trackId }),
			...(session.planId === undefined ? {} : { planId: session.planId }),
			...(session.plannedSessionId === undefined
				? {}
				: { plannedSessionId: session.plannedSessionId }),
			...(course === undefined ? {} : { course: { kind: course.kind, id: course.id } })
		});
		return ok(undefined);
	};
