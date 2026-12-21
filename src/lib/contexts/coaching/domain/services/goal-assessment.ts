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
 * - 'calendar-gap': not enough selected weekdays to reach required volume
 * - 'catalog-gap': no honest workout variant exists for a required session
 * - 'specificity-gap': no goal-specific training possible with available data
 */

import type {
	CapacityVector,
	GoalAssessment,
	GoalGap,
	GoalTemplate,
	AppliedRule
} from '../goal-model';
import type { GoalHistoryEntry } from '../goal-ports';
import { GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS } from './goal-templates';

/** Fields compared between required and demonstrated/projected capacity. */
const COMPARABLE_FIELDS = [
	'weeklyMinutes',
	'longestSessionMinutes',
	'goalSpecificMinutes',
	'elevationM',
	'intensityMinutes'
] as const;

type ComparableField = (typeof COMPARABLE_FIELDS)[number];

/**
 * Build the required CapacityVector from a goal template.
 * Template constants are owner-approved; see docs/coach-evidence.md.
 */
export function requiredFromTemplate(template: GoalTemplate): CapacityVector {
	return { ...template.required };
}

/**
 * Build the demonstrated CapacityVector from 56-day history entries.
 * Missing values stay null; incompatible load methods are never combined.
 * When multiple load methods exist for a sport, the first (sorted) is used
 * and the others are listed in loadByMethod for transparency.
 */
export function demonstratedFromHistory(
	history: readonly GoalHistoryEntry[]
): CapacityVector {
	if (history.length === 0) {
		return emptyCapacity();
	}
	// Sort by sport then method for determinism.
	const sorted = [...history].sort((a, b) =>
		`${a.sport}:${a.loadMethod}`.localeCompare(`${b.sport}:${b.loadMethod}`)
	);
	const primary = sorted[0]!;
	return {
		weeklyMinutes: primary.weeklyMinutes,
		longestSessionMinutes: primary.longestSessionMinutes,
		goalSpecificMinutes: primary.goalSpecificMinutes,
		elevationM: primary.elevationM,
		intensityMinutes: primary.intensityMinutes,
		loadByMethod: sorted.map((e) => ({
			sport: e.sport as never,
			loadMethod: e.loadMethod,
			weeklyTss: e.weeklyTss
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

	// Status determination:
	// 1. If demonstrated is entirely null → 'unknown'
	// 2. If any gap where projected also cannot meet required → 'behind'
	// 3. If demonstrated meets all required → 'on-track'
	// 4. Otherwise → 'behind' (projected may close the gap)
	const status = determineStatus(required, demonstrated, projected, gaps);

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
	required: CapacityVector,
	demonstrated: CapacityVector,
	projected: CapacityVector,
	gaps: readonly GoalGap[]
): GoalAssessment['status'] {
	// All demonstrated values null → unknown.
	const anyDemonstrated = COMPARABLE_FIELDS.some((f) => demonstrated[f] !== null);
	if (!anyDemonstrated) return 'unknown';

	// No gaps → on-track.
	if (gaps.length === 0) return 'on-track';

	// Check if projected closes all gaps → still 'behind' today but recoverable.
	// Check if projected also fails → 'behind'.
	const projectedClosesAll = gaps.every((gap) => {
		const proj = projected[gap.field as ComparableField];
		return proj !== null && gap.required !== null && proj >= gap.required;
	});

	// If projected cannot close gaps and the gap is about weekly volume vs
	// available days, it could be a calendar gap. That determination needs
	// planner context; here we report 'behind' and let the caller refine.
	return projectedClosesAll ? 'behind' : 'behind';
}

/** Empty capacity vector: all nulls, no load methods. */
function emptyCapacity(): CapacityVector {
	return {
		weeklyMinutes: null,
		longestSessionMinutes: null,
		goalSpecificMinutes: null,
		elevationM: null,
		intensityMinutes: null,
		loadByMethod: []
	};
}
