// SPDX-License-Identifier: Apache-2.0
/**
 * @file Extra signs of how the athlete is doing, shown beside the plan.
 */

import type { AerobicSignals, ThresholdOverview } from '$lib/contexts/analysis/application/dto';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import { formatPace } from '$lib/shared-kernel/units';
import type { Plan } from '../../domain/model';
import { sportLabel } from '../dto';
import { coachWords } from '../words';

/** Heart rate at effort and decoupling of one planned sport; shown only, never planned on. */
export type SportAerobic = Readonly<{ sport: SportId; signals: AerobicSignals }>;
/** A threshold estimate that moved away from the saved value of one planned sport. */
export type MovedEstimate = Readonly<{ sport: SportId; text: string }>;

/** Every sport the plan names, in its days or in its sessions. */
export const planSports = (plan: Plan): readonly SportId[] => [
	...new Set(
		[...plan.availability, ...plan.weeks.flatMap((week) => week.sessions)].map(({ sport }) =>
			sportId(sport)
		)
	)
];

/** "Ride FTP 247 W" when an estimate differs from the saved threshold; null when none does. */
export function movedEstimate(view: ThresholdOverview): MovedEstimate | null {
	const { suggestion, hrSuggestion, sport } = view;
	const words = coachWords();
	/** True when the estimate is clearly different from the value in use. */
	const differs = (comparison: string | null | undefined) =>
		!!comparison && comparison !== 'similar';
	const parts: string[] = [];
	if (suggestion && differs(suggestion.comparison))
		parts.push(
			view.unit === 'pace'
				? words.threshold_pace(formatPace(suggestion.value))
				: `FTP ${suggestion.value} W`
		);
	if (hrSuggestion && differs(hrSuggestion.comparison))
		parts.push(words.threshold_hr(hrSuggestion.value));
	return parts.length ? { sport, text: `${sportLabel(sport)} ${parts.join(', ')}` } : null;
}

/** Whether a sport has anything to show; a sport without readings gets no empty row. */
export const hasSignals = ({ offsets, decoupling }: AerobicSignals) =>
	offsets.length > 0 || decoupling !== null;
