// SPDX-License-Identifier: Apache-2.0
import type { StoredClimb } from '../../application/dto';

/**
 * The stats strip above the climbs profile (DESIGN.md rule 1): how many climbs, how much
 * they rise in total, the longest, the steepest 100 m and the hardest category. Values that
 * no climb measured stay null and display `--`; zero climbs is a measured zero.
 */
export type ClimbStats = Readonly<{
	count: number;
	riseM: number;
	longestM: number | null;
	steepestGrade: number | null;
	hardest: StoredClimb['category'];
}>;

const order = ['HC', 'Cat 1', 'Cat 2', 'Cat 3', 'Cat 4'] as const;

/** The overview figures for a list of climbs; see ClimbStats. */
export function climbStats(climbs: readonly StoredClimb[]): ClimbStats {
	const grades = climbs
		.map((climb) => climb.steepest100?.grade)
		.filter((grade): grade is number => grade != null);
	const categories = climbs
		.map((climb) => climb.category)
		.filter((category) => category !== null)
		.sort((a, b) => order.indexOf(a) - order.indexOf(b));
	return {
		count: climbs.length,
		// Net rise of each climb: cumulative up minus cumulative down telescopes to it.
		riseM: climbs.reduce((sum, climb) => sum + climb.gain - climb.loss, 0),
		longestM: climbs.length ? Math.max(...climbs.map((climb) => climb.lengthM)) : null,
		steepestGrade: grades.length ? Math.max(...grades) : null,
		hardest: categories[0] ?? null
	};
}
