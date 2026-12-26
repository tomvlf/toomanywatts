// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads what stands beside the plan: form, heart rate and new estimates.
 */

import type { application } from '$lib/composition';
import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
import { err, type Result } from '$lib/shared-kernel/types';
import type { CoachOverviewDto } from '$lib/contexts/coaching/application/dto';
import {
	hasSignals,
	movedEstimate,
	planSports,
	type MovedEstimate,
	type SportAerobic
} from '$lib/contexts/coaching/application/queries/plan-signals';

/** Everything the app can do for this page. */
type App = Awaited<ReturnType<typeof application>>;

/** What the Coach page shows beside the plan. An unreadable part stays empty and says why. */
export type PlanSignals = Readonly<{
	/** Form adds every sport's load up: fatigue from a ride carries into the next run. */
	form: CombinedFormDto | null;
	/** What the heart rate says about each sport's endurance. */
	aerobic: readonly SportAerobic[];
	/** The thresholds that have clearly changed. */
	moved: readonly MovedEstimate[];
	/** Why the form, or the heart rate and estimates, could not be read; empty when they were. */
	formError: string;
	/** The same for the heart rate and the estimates. */
	heartError: string;
}>;

/** Nothing read yet. */
export const NO_SIGNALS: PlanSignals = {
	form: null,
	aerobic: [],
	moved: [],
	formError: '',
	heartError: ''
};

/** One failed read must not take the others down. */
const attempt = <T>(read: Promise<Result<T>>): Promise<Result<T>> =>
	read.catch((error: unknown) => err(String(error)));
/** The first thing that went wrong; empty when all is well. */
const firstError = (reads: readonly Result<unknown>[]) => {
	const failed = reads.find((read) => !read.ok);
	return failed && !failed.ok ? failed.error : '';
};

/** Reads everything at once. */
export async function readSignals(app: App, plan: CoachOverviewDto['plan']): Promise<PlanSignals> {
	const sports = planSports(plan);
	const [form, thresholds, aerobic] = await Promise.all([
		attempt(app.combinedForm()),
		Promise.all(sports.map((sport) => attempt(app.readThresholdOverview(sport)))),
		Promise.all(sports.map((sport) => attempt(app.readAerobicSignals(sport))))
	]);
	return {
		form: form.ok ? form.value : null,
		aerobic: aerobic.flatMap((read, index) =>
			read.ok && hasSignals(read.value) ? [{ sport: sports[index]!, signals: read.value }] : []
		),
		moved: thresholds.flatMap((read) => (read.ok ? (movedEstimate(read.value) ?? []) : [])),
		formError: firstError([form]),
		heartError: firstError([...aerobic, ...thresholds])
	};
}
