// SPDX-License-Identifier: Apache-2.0
/**
 * @file Colors and number formats for climbs.
 */

import { formatClock } from '$lib/shared-kernel/units';
import type { StoredClimb } from '../../application/dto';

/**
 * Grade colour classes after gpx-climb-analyzer's palette. Each scheme sets the colours
 * (`--color-grade-N`); CSS uses `color`, Canvas resolves `token` through `cssColors`.
 */
export const GRADE_CLASSES = [
	{ max: 3, token: '--color-grade-1', color: 'var(--color-grade-1)', label: 'Under 3%' },
	{ max: 6, token: '--color-grade-2', color: 'var(--color-grade-2)', label: '3-6%' },
	{ max: 9, token: '--color-grade-3', color: 'var(--color-grade-3)', label: '6-9%' },
	{ max: 12, token: '--color-grade-4', color: 'var(--color-grade-4)', label: '9-12%' },
	{ max: 16, token: '--color-grade-5', color: 'var(--color-grade-5)', label: '12-16%' },
	{ max: Infinity, token: '--color-grade-6', color: 'var(--color-grade-6)', label: '16% or more' }
] as const;

/** Colour of a grade in percent: the first class whose maximum the grade stays below. */
export const gradeColor = (grade: number) =>
	GRADE_CLASSES.find((band) => Math.abs(grade) < band.max)!.color;

/** Badge colours per Strava-style category; unclassified climbs stay neutral. */
export const categoryColor = (category: StoredClimb['category']) =>
	({
		HC: '#b5002a',
		'Cat 1': '#ff2a2a',
		'Cat 2': '#ff8a12',
		'Cat 3': '#2fbf3a',
		'Cat 4': '#2f7fd1',
		null: '#6b7280'
	})[category ?? 'null'];

/** One decimal of kilometres: 5270 m reads as "5.3 km". */
export const km = (metres: number) => `${(metres / 1000).toFixed(1)} km`;

/** Whole metres with unit; gains and lengths are shown rounded, never invented. */
export const metres = (value: number) => `${Math.round(value)} m`;

/** One decimal of percent for grades and FIETS-style indices. */
export const percent = (value: number) => `${value.toFixed(1)}%`;

/** Elapsed time as the app's clock: "1:30", "--" when unknown. */
export const clock = (ms: number | null) => formatClock(ms === null ? null : ms / 1000);
