// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides how much lighter the last weeks before a goal become. That lighter time is called the
 * taper.
 */

import type { PlanningEvidence } from '../model';
import { dateTimestamp, daysBetween } from './dates';
import { TAPER_TARGET_DEFAULT } from './phase-policy';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/**
 * Taper volume reduction band from the Bosquet 2007 meta-analysis (41-60%): the
 * individualized target always stays inside it. The mapping from estimated fatigue
 * to a point inside the band is this app's product choice, not a published formula.
 */
export const TAPER_REDUCTION_BAND = { min: 0.41, max: 0.6 } as const;
/** Acute:chronic load ratio at or below which the taper uses the band's smallest reduction. */
export const TAPER_FATIGUE_FRESH = 0.8;
/** Acute:chronic load ratio at or above which the taper uses the band's largest reduction. */
export const TAPER_FATIGUE_FATIGUED = 1.6;

/** A sport's acute load against its chronic load, or null when missing or over a week old. */
function fatigueRatio(evidence: PlanningEvidence | undefined, today: string): number | null {
	if (!evidence?.asOf || dateTimestamp(evidence.asOf) === null) return null;
	const age = daysBetween(evidence.asOf, today);
	if (age < 0 || age > 7) return null;
	const { acuteTss: acute, chronicTss: chronic } = evidence;
	if (acute == null || chronic == null || chronic <= 0 || acute < 0) return null;
	return acute / chronic;
}

/**
 * The share of normal volume the last taper week keeps, from estimated pre-taper fatigue: each
 * sport's acute (7-day) against its chronic (42-day) load. The ratio is computed within one
 * load method, so sports never mix load systems, and a sport without usable data is left out
 * instead of counting as fresh. The most fatigued sport decides; with no ratio at all the
 * fixed default applies.
 */
export function taperTarget(
	evidence: readonly (PlanningEvidence | undefined)[],
	today: string
): number {
	const ratios = evidence.flatMap((item) => fatigueRatio(item, today) ?? []);
	if (!ratios.length) return TAPER_TARGET_DEFAULT;
	const fatigue = Math.min(
		1,
		Math.max(
			0,
			(Math.max(...ratios) - TAPER_FATIGUE_FRESH) / (TAPER_FATIGUE_FATIGUED - TAPER_FATIGUE_FRESH)
		)
	);
	const { min, max } = TAPER_REDUCTION_BAND;
	return 1 - (min + fatigue * (max - min));
}
