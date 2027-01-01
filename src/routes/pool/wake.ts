// SPDX-License-Identifier: Apache-2.0
/** @file Turns the pool screen wake lock on or off after an explicit tap. */

import type {
	ScreenWakeGateway,
	ScreenWakeHold
} from '$lib/composition/screen-wake';
import { ok, type Result } from '$lib/shared-kernel/types';

/** Releases the current hold, or asks the platform gateway for a new one. */
export async function togglePoolWake(
	current: ScreenWakeHold | null,
	gateway: ScreenWakeGateway,
	report: (message: string) => void
): Promise<Result<ScreenWakeHold | null>> {
	if (current) {
		current.release();
		return ok(null);
	}
	const held = await gateway.hold(report);
	return held.ok ? ok(held.value) : held;
}
