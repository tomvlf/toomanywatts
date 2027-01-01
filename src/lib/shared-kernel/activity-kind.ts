// SPDX-License-Identifier: Apache-2.0
/**
 * @file The finer names for a ride or run, such as "Mountain bike ride" or "Trail run". They only change
 * the words on screen: totals and fitness treat every kind of ride as a ride.
 */

import { getLocale, type Locale } from './locale';
import type { SportId } from './sports';

/**
 * What kind of ride or run an activity was, as its source recorded it: a refinement of
 * the sport for display, never a different sport. Absent when the source did not say.
 */
export const ACTIVITY_KINDS = [
	'road',
	'mtb',
	'gravel',
	'ebike',
	'indoor',
	'trail',
	'pool',
	'open-water',
	'on-water'
] as const;
/** What kind of ride or run an activity was, for display. */
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/** Whether a stored value is a known activity kind. */
export const isActivityKind = (value: unknown): value is ActivityKind =>
	typeof value === 'string' && (ACTIVITY_KINDS as readonly string[]).includes(value);

/** The words on screen for each kind of ride, in English. */
const RIDE_LABELS: Readonly<Partial<Record<ActivityKind, string>>> = {
	road: 'Road ride',
	mtb: 'Mountain bike ride',
	gravel: 'Gravel ride',
	ebike: 'E-bike ride',
	indoor: 'Indoor ride',
	trail: 'Trail ride'
};
/**
 * The words on screen for each kind of run, in English. Kinds that make no sense for running
 * just say "Run".
 */
const RUN_LABELS: Readonly<Partial<Record<ActivityKind, string>>> = {
	road: 'Road run',
	mtb: 'Run',
	gravel: 'Gravel run',
	ebike: 'Run',
	indoor: 'Indoor run',
	trail: 'Trail run'
};

/** The ride-kind words on screen, per locale. */
const RIDE_WORDS: Record<Locale, Partial<Record<ActivityKind, string>>> = {
	en: RIDE_LABELS,
	fr: {
		road: 'Sortie sur route',
		mtb: 'Sortie VTT',
		gravel: 'Sortie gravel',
		ebike: 'Sortie VAE',
		indoor: 'Sortie sur home trainer',
		trail: 'Sortie trail'
	},
	nl: {
		road: 'Wegrit',
		mtb: 'Mountainbikerit',
		gravel: 'Gravelrit',
		ebike: 'E-bikerit',
		indoor: 'Indoorrit',
		trail: 'Trailrit'
	}
};

/** The run-kind words on screen, per locale. */
const RUN_WORDS: Record<Locale, Partial<Record<ActivityKind, string>>> = {
	en: RUN_LABELS,
	fr: {
		road: 'Course sur route',
		mtb: 'Course à pied',
		gravel: 'Course gravel',
		ebike: 'Course à pied',
		indoor: 'Course sur tapis',
		trail: 'Course trail'
	},
	nl: {
		road: 'Wegrun',
		mtb: 'Run',
		gravel: 'Gravelrun',
		ebike: 'Run',
		indoor: 'Indoorrun',
		trail: 'Trailrun'
	}
};

const SWIM_WORDS: Record<Locale, Partial<Record<ActivityKind, string>>> = {
	en: { pool: 'Pool swim', 'open-water': 'Open-water swim' },
	fr: {
		pool: 'Nage en bassin',
		'open-water': 'Nage en eau libre'
	},
	nl: {
		pool: 'Zwemmen in bad',
		'open-water': 'Openwaterzwemmen'
	}
};

const ROW_WORDS: Record<Locale, Partial<Record<ActivityKind, string>>> = {
	en: { indoor: 'Indoor row', 'on-water': 'Row on the water' },
	fr: { indoor: 'Rameur', 'on-water': 'Aviron sur l’eau' },
	nl: { indoor: 'Indoorroeien', 'on-water': 'Roeien op het water' }
};

/**
 * The kind's name for its sport in a locale; the sport's own label when there is no kind.
 * Pass the sport label already localized (sportName) so the fallback speaks too.
 */
export function kindLabel(
	sport: SportId,
	kind: ActivityKind | null,
	sportLabel: string,
	locale: Locale = getLocale()
): string {
	if (!kind) return sportLabel;
	if (sport === 'ride') return RIDE_WORDS[locale][kind] ?? sportLabel;
	if (sport === 'run') return RUN_WORDS[locale][kind] ?? sportLabel;
	if (sport === 'swim') return SWIM_WORDS[locale][kind] ?? sportLabel;
	if (sport === 'row') return ROW_WORDS[locale][kind] ?? sportLabel;
	return sportLabel;
}
