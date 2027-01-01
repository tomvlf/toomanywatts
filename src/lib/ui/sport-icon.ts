// SPDX-License-Identifier: Apache-2.0
/** @file The shared line icons for rides, runs, swims, rows and other activities. */

import type { ActivityKind } from '$lib/shared-kernel/activity-kind';

const bike =
	'M2 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0zM15 17a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0z' +
	'M5.5 17L9 9.5h7.5L18.5 17M9 9.5l3.5 7.5H5.5M16.5 9.5L15 5.5h3M9 9.5l.3-3M8 6.5h3';
const runner =
	'M14 4.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0zM7 21l3.5-6 3 2.5V22' +
	'M10.5 15l1.5-6.5 3.5 3 3.5 1M12 8.5l-4 1-2.5 3.5';
const swim =
	'M14.5 4.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0z' +
	'M3 11l4-3 4 2 4-1M7 8l2-3M2 15c3-3 5 3 8 0s5 3 8 0 4 0 4 0M2 19c3-3 5 3 8 0s5 3 8 0 4 0 4 0';
const rower =
	'M11.7 4.5a1.8 1.8 0 1 0 3.6 0 1.8 1.8 0 1 0-3.6 0z' +
	'M14 8.5L15.5 14.5L9.5 12L6 14.5M14 9L7.5 10.5M7.5 10.5L17.5 21M2.5 17.5H21.5';
const pulse = 'M3 12h4l3-7 4 14 3-7h4';
const rideMarks: Partial<Record<ActivityKind, string>> = {
	mtb: 'M1.5 8.5l2.5-4 1.5 2 1.2-1.5 1.8 3.5',
	trail: 'M1.5 8.5l2.5-4 1.5 2 1.2-1.5 1.8 3.5',
	gravel: 'M2.5 23h.01M6.5 23h.01M10.5 23h.01M14.5 23h.01M18.5 23h.01M22 23h.01',
	ebike: 'M5 1.5L2.5 5.5h3L4 9.5',
	indoor: 'M5.5 17L3 23M5.5 17L8 23M1.5 23h8M15.5 23h6'
};
const runMarks: Partial<Record<ActivityKind, string>> = {
	trail: 'M15.5 23l3.5-5 3.5 5',
	indoor: 'M2 23h17l2-8'
};

/** Returns the icon path for a sport and its optional activity kind. */
export function sportIconPath(sport: string, kind: ActivityKind | null = null): string {
	return sport === 'ride'
		? bike + ((kind && rideMarks[kind]) ?? '')
		: sport === 'run'
			? runner + ((kind && runMarks[kind]) ?? '')
			: sport === 'swim'
				? swim
				: sport === 'row'
					? rower
					: pulse;
}
