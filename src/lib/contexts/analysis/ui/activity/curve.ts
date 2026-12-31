// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares the best power of this activity with the weeks before.
 */

import { formatSpan } from '$lib/shared-kernel/units';
import type { CurveRow } from '../../application/queries/activity-detail';
import { messages } from '../messages';

/** This activity's power as a whole percent of the recent best; null without a best. */
export const ofBest = (row: CurveRow) =>
	row.best === null || row.best <= 0 ? null : Math.round((row.value / row.best) * 100);

/** The comparison in one plain sentence, for the section's lead. */
export function curveTakeaway(rows: readonly CurveRow[], days: number): string {
	const m = messages();
	const compared = rows.filter((row) => row.best !== null);
	if (!compared.length) return m.no_earlier_ride(days);
	const beaten = compared.filter((row) => row.value > row.best!);
	if (beaten.length)
		return m.higher_than_before(
			days,
			beaten.map((row) => formatSpan(row.seconds)).join(', ')
		);
	const closest = [...compared].sort((a, b) => ofBest(b)! - ofBest(a)!)[0];
	return m.closest_to_best(days, formatSpan(closest.seconds), String(ofBest(closest)));
}
