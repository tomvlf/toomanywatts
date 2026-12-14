// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { CuePreferenceStore } from '../../domain/ports';

/** Remember the rider's countdown beep choice on this device for the next ride. */
export const ChooseCountdownBeep =
	(store: CuePreferenceStore) =>
	(beep: boolean): Result<void> =>
		store.write(beep);
