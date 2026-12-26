// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about recovery copies and restored data.
 */

import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** Manual creation succeeded; consumers can refresh metadata without sharing private bytes. */
		SnapshotCreated: { id: ID };
		/**
		 * A backup file or recovery snapshot replaced all training data. What this device derived
		 * from the old rows no longer holds.
		 */
		TrainingDataRestored: { records: number };
	}
}
