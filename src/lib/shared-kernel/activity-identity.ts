// SPDX-License-Identifier: Apache-2.0
/**
 * @file Says when two activities are the same one: the same sport, begun in the same second. Every part
 * that stores, imports or deletes activities uses this one rule.
 */

import { sportId } from './sports';

/** What makes an activity the same one: the second it started and its sport. */
export const activityIdentity = (startedAt: number, sport: string): string =>
	`${Math.floor(startedAt / 1000)}:${sportId(sport)}`;

/**
 * Every identity the same activity may have. A file from another service keeps whole seconds
 * where this app keeps milliseconds, so a start one second away is the same activity.
 */
export const activityIdentities = (startedAt: number, sport: string): readonly string[] =>
	[0, -1000, 1000].map((off) => activityIdentity(startedAt + off, sport));
