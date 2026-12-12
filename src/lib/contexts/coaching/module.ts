import { GetCoachOverview } from './application/use-cases/GetCoachOverview';
import { ReviewSession } from './application/use-cases/ReviewSession';

type CoachRegistrar = Readonly<{
	/** Supply the coach page's read model factory for dependency binding. */
	bindCoachOverview(factory: typeof GetCoachOverview): void;
	/** Supply the SessionSaved subscription factory for application startup. */
	bindReviewSession(factory: typeof ReviewSession): void;
}>;

/** Expose only the overview and review factories to composition, without starting a subscription here. */
export function register(container: CoachRegistrar): void {
	container.bindCoachOverview(GetCoachOverview);
	container.bindReviewSession(ReviewSession);
}
