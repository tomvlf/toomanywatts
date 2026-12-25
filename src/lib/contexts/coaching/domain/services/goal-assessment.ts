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

import {
	getSport,
	SPORTS,
	sportId,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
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
 * Load methods are never mixed. Only entries compatible with the sport's
 * registry load method feed the scalar fields: an exact registry-method
 * match first, then `hrTSS` as the allowed substitute (the legacy
 * `supportedOn` rule). History under any other method is listed in
 * `loadByMethod` for transparency but never yields demonstrated capacity;
 * when no compatible entry exists the vector stays all-null. A sport
 * without a registry load method keeps the deterministic first-sorted
 * behaviour.
 */
export function demonstratedFromHistory(
	history: readonly GoalHistoryEntry[],
	sport: SportId,
	registry: SportRegistry = SPORTS
): CapacityVector {
	const entries = history.filter((entry) => sportId(entry.sport) === sportId(sport));
	if (entries.length === 0) {
		return emptyCapacity();
	}
	// Sort by load method for determinism and transparency.
	const sorted = [...entries].sort((a, b) => a.loadMethod.localeCompare(b.loadMethod));
	const loadByMethod = sorted.map((entry) => ({
		sport: entry.sport,
		loadMethod: entry.loadMethod,
		weeklyTss: entry.weeklyTss
	}));
	const descriptor = getSport(sport, registry);
	const preferred =
		descriptor.ok && descriptor.value.load !== 'none' ? descriptor.value.load : undefined;
	if (preferred === undefined) {
		const primary = sorted[0]!;
		return {
			weeklyMinutes: primary.weeklyMinutes,
			longestSessionMinutes: primary.longestSessionMinutes,
			intensityMinutes: primary.intensityMinutes,
			loadByMethod
		};
	}
	const compatible = sorted.filter(
		(entry) => entry.loadMethod === preferred || entry.loadMethod === 'hrTSS'
	);
	// An exact registry-method match wins over the hrTSS substitute.
	const primary = compatible.find((entry) => entry.loadMethod === preferred) ?? compatible[0];
	if (!primary) {
		// The sport has history, but none under a compatible load method.
		return { ...emptyCapacity(), loadByMethod };
	}
	return {
		weeklyMinutes: primary.weeklyMinutes,
		longestSessionMinutes: primary.longestSessionMinutes,
		intensityMinutes: primary.intensityMinutes,
		loadByMethod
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
	required: CapacityVector;
	demonstrated: CapacityVector;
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
	const activeWeeks = history.reduce((most, entry) => Math.max(most, entry.activeWeeks), 0);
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

/** Empty capacity vector: all nulls, no load methods. */
function emptyCapacity(): CapacityVector {
	return {
		weeklyMinutes: null,
		longestSessionMinutes: null,
		intensityMinutes: null,
		loadByMethod: []
	};
}
