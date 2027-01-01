// SPDX-License-Identifier: Apache-2.0

/**
 * Pure goal assessment (GB 3.1).
 *
 * Compares required, demonstrated and projected capacity using CapacityVector.
 * Reports gaps without emitting a success probability or guarantee.
 * Read-only: no writes, no events, no plan mutation.
 *
 * Status values:
 * - 'unknown': insufficient data to assess
 * - 'behind': demonstrated capacity is below the trajectory checkpoint
 * - 'on-track': demonstrated capacity meets or exceeds the checkpoint
 */

import { total } from '$lib/shared-kernel/arrays';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type {
	CapacityVector,
	GoalAssessment,
	GoalGap,
	GoalTemplate,
	AppliedRule
} from '../goal-model';
import type { GoalHistoryEntry } from '../goal-ports';
import { GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS } from './goal-templates';
import { projectCapacity } from './goal-trajectory';

/** Fields compared between required and demonstrated/projected capacity. */
const COMPARABLE_FIELDS = ['weeklyMinutes', 'longestSessionMinutes', 'intensityMinutes'] as const;

/**
 * Build the required CapacityVector from a goal template.
 * Template constants are owner-approved; see docs/coach-evidence.md.
 */
export function requiredFromTemplate(template: GoalTemplate): CapacityVector {
	return { ...template.required };
}

/**
 * Build the demonstrated CapacityVector from 56-day history entries for the
 * goal's own sport. Missing values stay null; another sport's history is
 * never borrowed for it.
 *
 * Minutes are minutes however an activity was scored, so weekly time, the longest session and
 * the measured hard minutes count every activity of the sport. Load is not: scores of different
 * methods are never added up and stay apart in `loadByMethod`.
 */
export function demonstratedFromHistory(
	history: readonly GoalHistoryEntry[],
	sport: SportId
): CapacityVector {
	// Sorted by load method for determinism and transparency.
	const entries = history
		.filter((entry) => sportId(entry.sport) === sportId(sport))
		.sort((a, b) => a.loadMethod.localeCompare(b.loadMethod));
	/** All known values of one measurement; missing ones are left out. */
	const known = (field: (typeof COMPARABLE_FIELDS)[number]) =>
		entries.flatMap((entry) => entry[field] ?? []);
	/** The sum, or null when nothing is known. */
	const sum = (values: readonly number[]) => (values.length ? total(values) : null);
	const longest = known('longestSessionMinutes');
	return {
		weeklyMinutes: sum(known('weeklyMinutes')),
		longestSessionMinutes: longest.length ? Math.max(...longest) : null,
		intensityMinutes: sum(known('intensityMinutes')),
		loadByMethod: entries.map(({ sport, loadMethod, weeklyTss }) => ({
			sport,
			loadMethod,
			weeklyTss
		}))
	};
}

/**
 * Compare required vs demonstrated vs projected and produce gaps + status.
 * Pure function: no I/O, no clock, no randomness.
 */
export function assessGoal(
	required: CapacityVector,
	demonstrated: CapacityVector,
	projected: CapacityVector,
	activeWeeks: number,
	assumptions: readonly AppliedRule[] = []
): GoalAssessment {
	const gaps = computeGaps(required, demonstrated, projected);
	const confidence = activeWeeks >= GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS ? 'medium' : 'low';

	// Status determination: 'unknown' when demonstrated is entirely null,
	// 'on-track' when no gap remains, otherwise 'behind'.
	const status = determineStatus(demonstrated, gaps);

	return {
		required,
		demonstrated,
		projectedSchedule: projected,
		gaps,
		status,
		confidence,
		assumptions
	};
}

/** What a template asks, what the history shows, and the assessment of the two. */
export type GoalBaseline = Readonly<{
	/** What the goal asks. */
	required: CapacityVector;
	/** What the athlete has shown. */
	demonstrated: CapacityVector;
	/** The two compared. */
	assessment: GoalAssessment;
}>;

/** The one reading of template and history that every goal use case plans and assesses from. */
export function goalBaseline(
	template: GoalTemplate,
	history: readonly GoalHistoryEntry[],
	sport: SportId,
	assumptions: readonly AppliedRule[] = []
): GoalBaseline {
	const required = requiredFromTemplate(template);
	const demonstrated = demonstratedFromHistory(history, sport);
	// Weeks of another sport say little about this goal.
	const activeWeeks = history
		.filter((entry) => sportId(entry.sport) === sport)
		.reduce((most, entry) => Math.max(most, entry.activeWeeks), 0);
	return {
		required,
		demonstrated,
		assessment: assessGoal(
			required,
			demonstrated,
			projectCapacity(demonstrated, required, 1),
			activeWeeks,
			assumptions
		)
	};
}

/** Compute per-field gaps between required and demonstrated/projected. */
function computeGaps(
	required: CapacityVector,
	demonstrated: CapacityVector,
	projected: CapacityVector
): readonly GoalGap[] {
	const gaps: GoalGap[] = [];
	for (const field of COMPARABLE_FIELDS) {
		const req = required[field];
		const dem = demonstrated[field];
		const proj = projected[field];
		// A gap exists when required is known and demonstrated is below it.
		if (req !== null && (dem === null || dem < req)) {
			gaps.push({ field, required: req, demonstrated: dem, projected: proj });
		}
	}
	return gaps;
}

/** Determine the overall assessment status from the gaps. */
function determineStatus(
	demonstrated: CapacityVector,
	gaps: readonly GoalGap[]
): GoalAssessment['status'] {
	// All demonstrated values null → unknown.
	const anyDemonstrated = COMPARABLE_FIELDS.some((f) => demonstrated[f] !== null);
	if (!anyDemonstrated) return 'unknown';

	// No gaps → on-track; otherwise the demonstrated capacity is behind.
	if (gaps.length === 0) return 'on-track';
	return 'behind';
}
