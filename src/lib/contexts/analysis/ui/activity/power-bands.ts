// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the time in each power zone into words.
 */

import { formatClock } from '$lib/shared-kernel/units';
import type { PowerBand, PowerBands } from '../../application/queries/activity-detail';
import { messages } from '../messages';

/** "76-90% FTP", with watts when the FTP the analysis used is known: "76-90% FTP · 191-225 W". */
export function bandRange(band: PowerBand, ftp: number | null): string {
	const m = messages();
	const { fromPercent: from, toPercent: to } = band;
	const percent =
		from === null
			? m.band_up_to(`${to}%`)
			: to === null
				? m.band_above(`${from}%`)
				: `${from + 1}-${to}%`;
	if (ftp === null) return `${percent} FTP`;
	// Bands include their upper bound, so whole watts floor: at 250 W FTP, 75% is 187.5 W,
	// 187 W is still Z1-Z2 and 188 W already Z3.
	const watts = (p: number) => Math.floor((p / 100) * ftp);
	const range =
		from === null
			? m.band_up_to(`${watts(to!)} W`)
			: to === null
				? m.band_above(`${watts(from)} W`)
				: `${watts(from) + 1}-${watts(to)} W`;
	return `${percent} FTP · ${range}`;
}

/** Whole percent of the time with power, so a bar and its number always agree. */
export const share = (band: PowerBand, bands: PowerBands) =>
	bands.totalMinutes > 0 ? Math.round((band.minutes / bands.totalMinutes) * 100) : 0;

/** The chart's takeaway in words, for its caption and the canvas-free summary. */
export function bandsTakeaway(bands: PowerBands): string {
	const m = messages();
	if (bands.totalMinutes <= 0) return m.no_time_with_power;
	const top = [...bands.bands].sort((a, b) => b.minutes - a.minutes)[0];
	return m.most_time_in_zone(
		top.zone,
		top.name,
		formatClock(top.minutes * 60),
		formatClock(bands.totalMinutes * 60),
		share(top, bands)
	);
}
