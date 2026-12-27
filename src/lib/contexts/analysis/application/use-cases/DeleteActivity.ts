// SPDX-License-Identifier: Apache-2.0
/** @file Deletes one saved activity and announces the committed change. */
import type { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '../../domain/ports';
import '../../domain/events';

/** Remove an activity, returning an error when storage fails or it is already gone. */
export function DeleteActivity(
	recordings: Pick<RecordingRepository, 'delete'>,
	clock: ClockPort,
	bus: EventBus
) {
	return async (id: ID): Promise<Result<void>> => {
		const deleted = await recordings.delete(id);
		if (!deleted.ok) return err(deleted.error);
		if (!deleted.value) return err('Activity not found.');
		bus.emit('ActivityDeleted', { id, at: clock.now() });
		return ok(undefined);
	};
}
