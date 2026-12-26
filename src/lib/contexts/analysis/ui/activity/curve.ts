// SPDX-License-Identifier: Apache-2.0
/**
 * @file Compares the best power of this activity with the weeks before.
 */

import { formatSpan } from '$lib/shared-kernel/units';
import type { CurveRow } from '../../application/queries/activity-detail';

/** This activity's power as a whole percent of the recent best; null without a best. */
export const ofBest = (row: CurveRow) =>
	row.best === null || row.best <= 0 ? null : Math.round((row.value / row.best) * 100);

/** The comparison in one plain sentence, for the section's lead. */
export function curveTakeaway(rows: readonly CurveRow[], days: number): string {
	const compared = rows.filter((row) => row.best !== null);
	if (!compared.length) return `No earlier ride in the ${days} days before to compare with.`;
	const beaten = compared.filter((row) => row.value > row.best!);
	if (beaten.length)
		return `Higher than anything in the ${days} days before at ${beaten
			.map((row) => formatSpan(row.seconds))
			.join(', ')}.`;
	const closest = [...compared].sort((a, b) => ofBest(b)! - ofBest(a)!)[0];
	return `Closest to your best of the ${days} days before at ${formatSpan(closest.seconds)}: ${ofBest(closest)}%.`;
}
