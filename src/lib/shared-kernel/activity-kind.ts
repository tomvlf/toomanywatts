// SPDX-License-Identifier: Apache-2.0
/**
 * @file The finer names for a ride or run, such as "Mountain bike ride" or "Trail run". They only change
 * the words on screen: totals and fitness treat every kind of ride as a ride.
 */

import type { SportId } from './sports';

/**
 * What kind of ride or run an activity was, as its source recorded it: a refinement of
 * the sport for display, never a different sport. Absent when the source did not say.
 */
export const ACTIVITY_KINDS = ['road', 'mtb', 'gravel', 'ebike', 'indoor', 'trail'] as const;
/** What kind of ride or run an activity was, for display. */
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** Whether a stored value is a known activity kind. */
export const isActivityKind = (value: unknown): value is ActivityKind =>
	typeof value === 'string' && (ACTIVITY_KINDS as readonly string[]).includes(value);

/** The words on screen for each kind of ride. */
const RIDE_LABELS: Readonly<Record<ActivityKind, string>> = {
	road: 'Road ride',
	mtb: 'Mountain bike ride',
	gravel: 'Gravel ride',
	ebike: 'E-bike ride',
	indoor: 'Indoor ride',
	trail: 'Trail ride'
};
/**
 * The words on screen for each kind of run. Kinds that make no sense for running just say "Run".
 */
const RUN_LABELS: Readonly<Record<ActivityKind, string>> = {
	road: 'Road run',
	mtb: 'Run',
	gravel: 'Gravel run',
	ebike: 'Run',
	indoor: 'Indoor run',
	trail: 'Trail run'
};

/** The kind's name for its sport; the sport's own label when there is no kind. */
export function kindLabel(sport: SportId, kind: ActivityKind | null, sportLabel: string): string {
	if (!kind) return sportLabel;
	if (sport === 'ride') return RIDE_LABELS[kind];
	if (sport === 'run') return RUN_LABELS[kind];
	return sportLabel;
}
