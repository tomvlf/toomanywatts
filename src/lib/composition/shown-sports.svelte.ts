// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers which sports the pages offer: a sport the app cannot record, such as swimming, shows
 * only once there is an activity, a threshold or a plan for it. Coach always offers every sport.
 */

import { offeredSports, type SportId } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';

/** The sports to choose from, kept between pages so their buttons do not jump. */
export const shownSports = $state({ list: offeredSports([]) });

/**
 * Look again which sports are used. The sport chosen last keeps its button meanwhile, and a failed
 * read changes nothing.
 */
export async function refreshShownSports(
	chosen: SportId,
	read: () => Promise<Result<readonly SportId[]>>
): Promise<void> {
	if (!shownSports.list.some(({ id }) => id === chosen))
		shownSports.list = offeredSports([...shownSports.list.map(({ id }) => id), chosen]);
	try {
		const used = await read();
		if (used.ok) shownSports.list = offeredSports(used.value);
	} catch {
		// The pages that need the activities report that they cannot be read.
	}
}
