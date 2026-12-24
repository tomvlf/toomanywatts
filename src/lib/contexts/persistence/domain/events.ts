// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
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
