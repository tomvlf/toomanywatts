import { GetCoachOverview } from './application/use-cases/GetCoachOverview';
import { ReviewSession } from './application/use-cases/ReviewSession';

type CoachRegistrar = Readonly<{
	bindCoachOverview(factory: typeof GetCoachOverview): void;
	bindReviewSession(factory: typeof ReviewSession): void;
}>;

export function register(container: CoachRegistrar): void {
	container.bindCoachOverview(GetCoachOverview);
	container.bindReviewSession(ReviewSession);
}
