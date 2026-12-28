// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about the plan.
 */

import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	/** Post-save notifications carry IDs so subscribers can trace a change to its persisted reasoning. */
	interface EventMap {
		/** A new plan was saved. */
		PlanGenerated: { id: ID; revision: number; auditId: ID };
		/** A plan was imported from Intervals.icu and saved as the first local revision. */
		PlanImported: { planId: ID };
		/** All plans were deleted. */
		PlanReset: { plans: number };
		/** The coach changed the plan. */
		PlanAdapted: { id: ID; planId: ID; revision: number; auditId: ID };
		/** Saved evidence snapshots were reread from Analysis; sessions and targets are unchanged. */
		PlanEvidenceRefreshed: { id: ID; planId: ID; revision: number; auditId: ID };
		/** Weeks after today were recalculated from measured history; earlier sessions are unchanged. */
		PlanReplanned: { id: ID; planId: ID; revision: number; auditId: ID };
		/** A standalone goal warning audit was appended; the plan revision is unchanged. */
		GoalWarningsEvaluated: { planId: ID; revision: number; auditId: ID };
		/** The AI advisor revised planned sessions through its bound command port; the audit names the model and tool call. */
		PlanRevised: { id: ID; planId: ID; revision: number; auditId: ID; source: string };
		/** The coach decided what to do today. */
		CoachDecisionMade: { id: ID; planId: ID; revision: number; date: string; auditId: ID };
		/** A finished session was compared with the plan. */
		SessionReviewed: {
			/** The unique name of the message. */
			id: ID;
			/** The plan. */
			planId: ID;
			/** The planned session. */
			plannedSessionId: ID;
			/** The recorded activity. */
			recordingId: ID;
			/** The entry in the coach's record. */
			auditId: ID;
		};
	}
}
