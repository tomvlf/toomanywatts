// SPDX-License-Identifier: Apache-2.0
/**
 * @file Made-up GPS tracks for the tests of climbs and maps.
 */

import type { TerrainPoint } from '../climbs';

/** Metres per degree of latitude (or of longitude at the equator) for the mean earth radius. */
const M_PER_DEGREE = (Math.PI * 6_371_000) / 180;

/**
 * A straight synthetic track due north: one fix every `spacingM` metres, with `elevation`
 * sampled at each fix's own distance. Fixtures build exact known answers on the 10 m grid
 * by choosing `spacingM: 10`, which the detection pipeline resamples onto unchanged.
 */
export function trackAlongLatitude(options: {
	spacingM: number;
	count: number;
	elevation: (distanceM: number) => number | null;
	lat?: number;
}): TerrainPoint[] {
	const { spacingM, count, elevation, lat = 0 } = options;
	return Array.from({ length: count }, (_, i) => ({
		lat: lat + (i * spacingM) / M_PER_DEGREE,
		lng: 0,
		elevation: elevation(i * spacingM)
	}));
}

/** Metres of eastward offset expressed as degrees of longitude at the equator. */
export const eastDegrees = (metres: number) => metres / M_PER_DEGREE;

/** Elevation profile pieces: flat, then a constant grade, then flat again. */
export function rampElevation(options: {
	leadInM: number;
	climbM: number;
	gradePercent: number;
	startElevation?: number;
}): (distanceM: number) => number {
	const { leadInM, climbM, gradePercent, startElevation = 0 } = options;
	return (distanceM) => {
		if (distanceM <= leadInM) return startElevation;
		const climbed = Math.min(distanceM - leadInM, climbM) * (gradePercent / 100);
		return startElevation + climbed;
	};
}
