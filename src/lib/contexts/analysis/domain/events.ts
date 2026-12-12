// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		FitnessUpdated: { id: ID };
		WellnessCheckedIn: { id: ID; at: number };
		RecordingCoverageDeclared: { since: number | null; at: number };
		SessionEffortRated: { id: ID; sessionRpe: number | null };
	}
}
