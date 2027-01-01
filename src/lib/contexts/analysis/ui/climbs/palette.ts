// SPDX-License-Identifier: Apache-2.0
/**
 * @file Colors and number formats for climbs.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { formatClock } from '$lib/shared-kernel/units';
import type { StoredClimb } from '../../application/dto';
import { messages } from '../messages';

/**
 * Grade colour classes after gpx-climb-analyzer's palette. Each scheme sets the colours
 * (`--color-grade-N`); CSS uses `color`, Canvas resolves `token` through `cssColors`.
 */
export const GRADE_CLASSES = [
	{ max: 3, token: '--color-grade-1', color: 'var(--color-grade-1)' },
	{ max: 6, token: '--color-grade-2', color: 'var(--color-grade-2)' },
	{ max: 9, token: '--color-grade-3', color: 'var(--color-grade-3)' },
	{ max: 12, token: '--color-grade-4', color: 'var(--color-grade-4)' },
	{ max: 16, token: '--color-grade-5', color: 'var(--color-grade-5)' },
	{ max: Infinity, token: '--color-grade-6', color: 'var(--color-grade-6)' }
] as const;

/** The name of a grade class in the active locale. */
export function gradeClassLabel(index: number): string {
	const m = messages();
	const band = GRADE_CLASSES[index];
	if (!band) return '';
	if (index === 0) return m.grade_under(band.max);
	const low = GRADE_CLASSES[index - 1]!.max;
	if (index === GRADE_CLASSES.length - 1) return m.grade_or_more(low);
	return `${low}-${band.max}%`;
}

/** Colour of a grade in percent: the first class whose maximum the grade stays below. */
export const gradeColor = (grade: number) =>
	GRADE_CLASSES.find((band) => Math.abs(grade) < band.max)!.color;

/** Badge colours per Strava-style category, each dark enough for white text; unclassified
 * climbs stay neutral. */
export const categoryColor = (category: StoredClimb['category']) =>
	({
		HC: '#b5002a',
		'Cat 1': '#d81e1e',
		'Cat 2': '#b45309',
		'Cat 3': '#1a7f28',
		'Cat 4': '#2470bd',
		null: '#6b7280'
	})[category ?? 'null'];

/** One decimal of kilometres: 5270 m reads as "5.3 km". */
export const km = (metres: number) => `${formatNumber(metres / 1000, 1, true)} km`;

/** Whole metres with unit; gains and lengths are shown rounded, never invented. */
export const metres = (value: number) => `${Math.round(value)} m`;

/** One decimal of percent for grades and FIETS-style indices. */
export const percent = (value: number) => `${formatNumber(value, 1, true)}%`;

/** Elapsed time as the app's clock: "1:30", "--" when unknown. */
export const clock = (ms: number | null) => formatClock(ms === null ? null : ms / 1000);
