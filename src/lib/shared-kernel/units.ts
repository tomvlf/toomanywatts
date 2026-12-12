// SPDX-License-Identifier: Apache-2.0
/** Display a measured zero with its unit, reserving the placeholder for missing data. */
export const reading = (value: number | null, unit: string) =>
	value === null ? '--' : `${value} ${unit}`;

/** Share the same min/km display across workout targets, live speed conversions and curves. */
export function formatPace(secondsPerKm: number | null) {
	if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return '--';
	// Round before splitting so a fractional 59.9 seconds carries into the next minute.
	const seconds = Math.round(secondsPerKm);
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min/km`;
}
