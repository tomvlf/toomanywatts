// SPDX-License-Identifier: Apache-2.0
import type { application } from '$lib/composition';
import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
import type { CoachOverviewDto } from '$lib/contexts/coaching/application/dto';
import {
	hasSignals,
	movedEstimate,
	planSports,
	type MovedEstimate,
	type SportAerobic
} from '$lib/contexts/coaching/application/queries/plan-signals';

type App = Awaited<ReturnType<typeof application>>;

/** What the Coach page shows beside the plan; an unreadable part stays empty and shows `--`. */
export type PlanSignals = Readonly<{
	/** Form adds every sport's load up: fatigue from a ride carries into the next run. */
	form: CombinedFormDto | null;
	aerobic: readonly SportAerobic[];
	moved: readonly MovedEstimate[];
}>;

/** One failed read must not take the others down. */
const attempt = <T>(read: Promise<T>): Promise<T | null> => read.catch(() => null);

export async function readSignals(
	app: App,
	plan: CoachOverviewDto['plan']
): Promise<PlanSignals> {
	const sports = planSports(plan);
	const [form, thresholds, aerobic] = await Promise.all([
		attempt(app.combinedForm()),
		Promise.all(sports.map((sport) => attempt(app.readThresholdOverview(sport)))),
		Promise.all(sports.map((sport) => attempt(app.readAerobicSignals(sport))))
	]);
	return {
		form: form?.ok ? form.value : null,
		aerobic: aerobic.flatMap((read, index) =>
			read?.ok && hasSignals(read.value) ? [{ sport: sports[index]!, signals: read.value }] : []
		),
		moved: thresholds.flatMap((read) => (read?.ok ? (movedEstimate(read.value) ?? []) : []))
	};
}
