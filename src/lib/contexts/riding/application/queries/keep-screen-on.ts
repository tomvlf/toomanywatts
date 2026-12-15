// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { CockpitChoiceStore } from '../../domain/ports';

/** Whether the rider chose to keep the screen on during rides. Never chosen means off. */
export const readKeepScreenOn = (store: CockpitChoiceStore) => (): Result<boolean> => {
	const stored = store.read();
	return stored.ok ? ok(stored.value ?? false) : stored;
};
