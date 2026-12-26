// SPDX-License-Identifier: Apache-2.0
import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { ClimbWishRepository } from '../../../domain/ports';

type Dependencies = Readonly<{
	wishes: Pick<ClimbWishRepository, 'save' | 'remove'>;
	clock: ClockPort;
}>;

/** "Want to ride": put a catalog climb on the athlete's list, or take it off again. */
export const WishForClimb =
	({ wishes, clock }: Dependencies) =>
	(id: ID, wanted: boolean): Promise<Result<void>> =>
		wanted ? wishes.save({ id, savedAt: clock.now() }) : wishes.remove(id);
