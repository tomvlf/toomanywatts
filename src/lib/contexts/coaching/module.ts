// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the app that the coach exists and what it can do.
 */

import { GetCoachOverview } from './application/use-cases/GetCoachOverview';
import { ReviewSession } from './application/use-cases/ReviewSession';
import { AdaptAfterMissedSessions } from './application/use-cases/AdaptAfterMissedSessions';
import { GeneratePlan } from './application/use-cases/GeneratePlan';
import { PreviewPlan } from './application/use-cases/PreviewPlan';
import { RefreshPlanEvidence } from './application/use-cases/RefreshPlanEvidence';
import { ReplanFutureWeeks } from './application/use-cases/ReplanFutureWeeks';
import { ResetCoachingPlan } from './application/use-cases/ResetCoachingPlan';
import { EvaluateGoalWarnings } from './application/use-cases/EvaluateGoalWarnings';

/** The places where the app connects each action of the coach. */
type CoachRegistrar = Readonly<{
	/** Supply the coach page's read model factory for dependency binding. */
	bindCoachOverview(factory: typeof GetCoachOverview): void;
	/** Supply the SessionSaved subscription factory for application startup. */
	bindReviewSession(factory: typeof ReviewSession): void;
	/** Supply the explicit missed-session command for the coach page. */
	bindAdaptAfterMissedSessions(factory: typeof AdaptAfterMissedSessions): void;
	/** Supply the create-only plan command for the coach page. */
	bindGeneratePlan(factory: typeof GeneratePlan): void;
	/** Supply the read-only preview of the season a plan request would generate. */
	bindPreviewPlan(factory: typeof PreviewPlan): void;
	/** Supply the command that rereads planning history into a saved plan. */
	bindRefreshPlanEvidence(factory: typeof RefreshPlanEvidence): void;
	/** Supply the command that recalculates the weeks after today. */
	bindReplanFutureWeeks(factory: typeof ReplanFutureWeeks): void;
	/** Supply the command that deletes every plan. */
	bindResetCoachingPlan(factory: typeof ResetCoachingPlan): void;
	/** Supply warning-only evaluation for goal-directed plans. */
	bindEvaluateGoalWarnings(factory: typeof EvaluateGoalWarnings): void;
}>;

/** Expose coach application factories to composition without starting side effects here. */
export function register(container: CoachRegistrar): void {
	container.bindCoachOverview(GetCoachOverview);
	container.bindReviewSession(ReviewSession);
	container.bindAdaptAfterMissedSessions(AdaptAfterMissedSessions);
	container.bindGeneratePlan(GeneratePlan);
	container.bindPreviewPlan(PreviewPlan);
	container.bindRefreshPlanEvidence(RefreshPlanEvidence);
	container.bindReplanFutureWeeks(ReplanFutureWeeks);
	container.bindResetCoachingPlan(ResetCoachingPlan);
	container.bindEvaluateGoalWarnings(EvaluateGoalWarnings);
}
