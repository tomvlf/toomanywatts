// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the sports somebody does: those with a threshold, a planned session or an activity.
 */

import { sportId, SPORTS, type SportId } from '../shared-kernel/sports';
import { err, ok, type Result } from '../shared-kernel/types';
import type { AthleteInputRepositories, Bindings } from './container';

/** The stores that know a sport. */
type Stores = Readonly<{
	/** The dated thresholds. */
	thresholds: Pick<AthleteInputRepositories['thresholds'], 'list'>;
	/** The plans. */
	plans: Pick<Bindings['planRepository'], 'getLatest'>;
	/** The activities. */
	recordings: Pick<Bindings['recordingRepository'], 'summaries'>;
}>;

/** Reads the sports in use, the quickest stores first; it stops once every sport is found. */
export const readUsedSports =
	({ thresholds, plans, recordings }: Stores) =>
	async (): Promise<Result<readonly SportId[]>> => {
		const used = new Set<SportId>();
		const all = Object.keys(SPORTS);
		/** Whether nothing is left to look for. */
		const complete = () => all.every((id) => used.has(id));
		try {
			for (const { sport } of await thresholds.list()) used.add(sportId(sport));
			const plan = await plans.getLatest();
			if (!plan.ok) return plan;
			for (const week of plan.value?.weeks ?? [])
				for (const { sport } of week.sessions) used.add(sportId(sport));
			if (!complete())
				for (const { sport } of await recordings.summaries()) used.add(sportId(sport));
			return ok([...used]);
		} catch (cause) {
			return err(`Cannot read your sports: ${String(cause)}`);
		}
	};
