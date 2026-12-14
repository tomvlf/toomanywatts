// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	/** Post-save notifications carry IDs so subscribers can trace a change to its persisted reasoning. */
	interface EventMap {
		PlanGenerated: { id: ID; revision: number; auditId: ID };
		PlanAdapted: { id: ID; planId: ID; revision: number; auditId: ID };
		/** Saved evidence snapshots were reread from Analysis; sessions and targets are unchanged. */
		PlanEvidenceRefreshed: { id: ID; planId: ID; revision: number; auditId: ID };
		/** Weeks after today were recalculated from measured history; earlier sessions are unchanged. */
		PlanReplanned: { id: ID; planId: ID; revision: number; auditId: ID };
		CoachDecisionMade: { id: ID; planId: ID; revision: number; date: string; auditId: ID };
		SessionReviewed: {
			id: ID;
			planId: ID;
			plannedSessionId: ID;
			recordingId: ID;
			auditId: ID;
		};
	}
}
