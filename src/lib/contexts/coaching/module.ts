import { GetCoachOverview } from './application/use-cases/GetCoachOverview';

type CoachRegistrar = Readonly<{
	bindCoachOverview(factory: typeof GetCoachOverview): void;
}>;

export function register(container: CoachRegistrar): void {
	container.bindCoachOverview(GetCoachOverview);
}
