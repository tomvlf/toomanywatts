// SPDX-License-Identifier: Apache-2.0
import type { Zone } from '../../application/queries/workout-profile';

/**
 * Zone colours as [r, g, b]: a local, dependency-free palette in the conventional
 * training-zone hues (grey-blue through purple). Band fills are translucent so the
 * target line and the AA text stay readable on top of them.
 */
const ZONE_RGB = [
	[138, 155, 179], // Z1 recovery
	[47, 134, 212], // Z2 endurance
	[69, 168, 107], // Z3 tempo
	[212, 167, 44], // Z4 threshold
	[224, 122, 47], // Z5 VO2 max
	[207, 68, 54], // Z6 anaerobic
	[143, 59, 176] // Z7 neuromuscular
] as const;

export const zoneColor = (zone: Zone) => {
	const [r, g, b] = ZONE_RGB[zone - 1]!;
	return `rgb(${r}, ${g}, ${b})`;
};

/** Translucent zone fill for the chart's background bands. */
export const zoneFill = (zone: Zone) => {
	const [r, g, b] = ZONE_RGB[zone - 1]!;
	return `rgba(${r}, ${g}, ${b}, 0.16)`;
};

export const zoneLabels: readonly (readonly [Zone, string])[] = [
	[1, 'Z1 recovery'],
	[2, 'Z2 endurance'],
	[3, 'Z3 tempo'],
	[4, 'Z4 threshold'],
	[5, 'Z5 VO2 max'],
	[6, 'Z6 anaerobic'],
	[7, 'Z7 max']
];

/** The prescribed target line, kept dark for AA contrast over the zone bands. */
export const targetLineColor = '#12395e';
/** The measured (live) overlay line, kept distinct from the target and AA on light fills. */
export const actualLineColor = '#8a4d00';
/** Tile fill for prescribed time without a zone (paces, heart rates). */
export const unzonedFill = '#5b7799';
/** Tile fill for prescribed time without a target: real duration, honestly flat. */
export const unprescribedFill = '#dde5ef';
