// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "does the athlete want beeps?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { CockpitChoiceStore } from '../../domain/ports';

/** Whether the rider chose countdown beeps. Never chosen means off: sound is opt-in. */
export const readCountdownBeep = (store: CockpitChoiceStore) => (): Result<boolean> => {
	const stored = store.read();
	return stored.ok ? ok(stored.value ?? false) : stored;
};
