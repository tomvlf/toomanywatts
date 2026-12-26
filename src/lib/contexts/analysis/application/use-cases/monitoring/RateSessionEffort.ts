// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves how hard an activity felt.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { RecordingRepository, SessionEffortWriter } from '../../../domain/ports';

/**
 * Set or clear the athlete's session RPE (CR-10: 0 = rest, 10 = maximal) on a
 * real saved recording. Simulated rides are excluded from coaching evidence,
 * so rating them would suggest an effect that never happens.
 */
export function RateSessionEffort(
	recordings: RecordingRepository,
	writer: SessionEffortWriter,
	bus: EventBus
) {
	return async (id: ID, sessionRpe: number | null): Promise<Result<number | null>> => {
		if (
			sessionRpe !== null &&
			!(Number.isInteger(sessionRpe) && sessionRpe >= 0 && sessionRpe <= 10)
		)
			return err('Session effort must be a whole number from 0 to 10.');
		let recording;
		try {
			recording = await recordings.get(id);
		} catch {
			return err('Reading the activity failed.');
		}
		if (!recording) return err('This activity no longer exists.');
		if (recording.simulated) return err('Simulated rides cannot be rated.');
		const rated = await writer.rate(id, sessionRpe);
		if (!rated.ok) return rated;
		if (!rated.value) return err('This activity no longer exists.');
		bus.emit('SessionEffortRated', { id, sessionRpe });
		return ok(sessionRpe);
	};
}
