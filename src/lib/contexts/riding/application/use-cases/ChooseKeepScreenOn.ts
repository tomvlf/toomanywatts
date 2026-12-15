// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { CockpitChoiceStore } from '../../domain/ports';

/** Remember on this device whether rides keep the screen on; it costs battery, so it is opt-in. */
export const ChooseKeepScreenOn =
	(store: CockpitChoiceStore) =>
	(on: boolean): Result<void> =>
		store.write(on);
