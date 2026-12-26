// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves whether the athlete wants beeps.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { CockpitChoiceStore } from '../../domain/ports';

/** Remember the rider's countdown beep choice on this device for the next ride. */
export const ChooseCountdownBeep =
	(store: CockpitChoiceStore) =>
	(beep: boolean): Result<void> =>
		store.write(beep);
