// SPDX-License-Identifier: Apache-2.0
/**
 * @file Suggests training days from the days on which the athlete usually trains.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { Availability } from '../../domain/model';
import type { Clock, DoneActivityReader } from '../../domain/ports';
import { suggestAvailability } from '../../domain/services/availability-suggestion';

/**
 * The training days a first plan's form starts from, read from saved activities. An empty
 * list means too little history; an unreadable history is an error, never an empty week.
 */
export function SuggestAvailability(
	activities: DoneActivityReader,
	clock: Clock,
	localDay: (at: number) => string
) {
	return async (sports: readonly SportId[]): Promise<Result<Availability[]>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const done = await activities.list();
		if (!done.ok) return err(`Cannot read your saved activities: ${done.error}`);
		return ok(suggestAvailability(done.value, localDay(at), sports));
	};
}
