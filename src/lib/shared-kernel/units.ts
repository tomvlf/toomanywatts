// SPDX-License-Identifier: Apache-2.0
/**
 * @file How measurements are written on screen: "250 W", "4:30" per kilometre, "1:05:20", "12.3 km". A
 * missing value always reads "--", so it can never be mistaken for a real zero. The unit words
 * follow the active locale (Dutch writes "u" for an hour); the symbols stay international.
 */

import { formatNumber } from './format';
import { unitWords } from './locale';

/** Display a measured zero with its unit, reserving the placeholder for missing data. */
export const reading = (value: number | null, unit: string) =>
	value === null ? '--' : `${value} ${unit}`;

/** Share the same min/km display across workout targets, live speed conversions and curves. */
export function formatPace(secondsPerKm: number | null, metres = 1000) {
	if (
		secondsPerKm === null ||
		!Number.isFinite(secondsPerKm) ||
		secondsPerKm <= 0 ||
		!Number.isFinite(metres) ||
		metres <= 0
	)
		return '--';
	// Round before splitting so a fractional 59.9 seconds carries into the next minute.
	const seconds = Math.round((secondsPerKm * metres) / 1000);
	const unit = metres === 1000 ? unitWords().perKm : `min/${metres} m`;
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} ${unit}`;
}

/** The pace at a share of the threshold speed: 105% is faster, so it takes fewer seconds. */
export const paceAtPercent = (thresholdPace: number, percent: number) =>
	(thresholdPace * 100) / percent;

/** Elapsed time as h:mm:ss, or m:ss under an hour; `--` when nothing was measured. */
export function formatClock(seconds: number | null | undefined) {
	if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--';
	const total = Math.round(seconds);
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = String(total % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** A duration label for efforts and curves: 5 s, 1 min 30 s, 20 min, 1 h 15 min. */
export function formatSpan(seconds: number) {
	const { hour, minute, second } = unitWords();
	const total = Math.round(seconds);
	if (total < 60) return `${total} ${second}`;
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	if (h) return m ? `${h} ${hour} ${m} ${minute}` : `${h} ${hour}`;
	return s ? `${m} ${minute} ${s} ${second}` : `${m} ${minute}`;
}

/** Distance labels: metres under a kilometre, otherwise kilometres with up to one decimal. */
export function formatMetres(metres: number) {
	if (metres < 1000) return `${Math.round(metres)} m`;
	const km = Math.round(metres / 100) / 10;
	return `${formatNumber(km, 1)} km`;
}
