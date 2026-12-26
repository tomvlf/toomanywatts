// SPDX-License-Identifier: Apache-2.0
/**
 * @file The message this part sends to the rest of the app.
 */

import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	/** Adds this message to the app's message board. */
	interface EventMap {
		/** A workout was added. */
		WorkoutAdded: { id: ID };
	}
}
