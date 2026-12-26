// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the list of climbs the athlete wants to ride.
 */

import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { ClimbWishRepository } from '../../../domain/ports';

/** What this action needs from the outside. */
type Dependencies = Readonly<{
	/** Where the list is kept. */
	wishes: Pick<ClimbWishRepository, 'save' | 'remove'>;
	/** The current time. */
	clock: ClockPort;
}>;

/** "Want to ride": put a catalog climb on the athlete's list, or take it off again. */
export const WishForClimb =
	({ wishes, clock }: Dependencies) =>
	(id: ID, wanted: boolean): Promise<Result<void>> =>
		wanted ? wishes.save({ id, savedAt: clock.now() }) : wishes.remove(id);
