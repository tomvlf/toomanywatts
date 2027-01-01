// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds activities that are stored more than once: the same file twice, or one ride recorded by
 * two devices.
 */

import { activityIdentities, activityIdentity } from '$lib/shared-kernel/activity-identity';
import { sportId } from '$lib/shared-kernel/sports';
import type { RecordingSummary } from './recording-summary';

/** This much of the shorter activity must lie inside the other: nobody rides twice at once. */
export const SHARED_TIME = 0.8;

/** When an activity began and ended; the end equals the start when its length is unknown. */
const span = (row: RecordingSummary) => {
	const from = row.recordedAt!;
	return { from, to: from + (row.durationMinutes ?? 0) * 60_000 };
};

/** Whether two activities of one sport are the same one. */
function isDouble(a: RecordingSummary, b: RecordingSummary): boolean {
	const sport = b.sport ?? 'ride';
	if (sportId(a.sport ?? 'ride') !== sportId(sport)) return false;
	if (activityIdentities(a.recordedAt!, sport).includes(activityIdentity(b.recordedAt!, sport)))
		return true;
	const one = span(a);
	const other = span(b);
	const shorter = Math.min(one.to - one.from, other.to - other.from);
	const shared = Math.min(one.to, other.to) - Math.max(one.from, other.from);
	return shorter > 0 && shared >= SHARED_TIME * shorter;
}

/**
 * The groups of activities that are one and the same, newest first. Simulated rides and those
 * without a start are left out.
 */
export function findDoubles(rows: readonly RecordingSummary[]): readonly RecordingSummary[][] {
	const dated = rows
		.filter((row) => !row.simulated && typeof row.recordedAt === 'number')
		.sort((a, b) => a.recordedAt! - b.recordedAt!);
	const groups: RecordingSummary[][] = [];
	/** The groups that a later activity can still belong to. */
	let open: { rows: RecordingSummary[]; to: number }[] = [];
	for (const row of dated) {
		const { from, to } = span(row);
		// Two seconds more, for copies whose length is unknown.
		open = open.filter((group) => group.to + 2000 >= from);
		const group = open.find((one) => one.rows.some((other) => isDouble(other, row)));
		if (group) {
			group.rows.push(row);
			group.to = Math.max(group.to, to);
		} else {
			const fresh = { rows: [row], to };
			open.push(fresh);
			groups.push(fresh.rows);
		}
	}
	return groups.filter((group) => group.length > 1).reverse();
}
