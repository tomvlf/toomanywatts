// SPDX-License-Identifier: Apache-2.0
/** @file Estimates critical swim speed from recent fixed-distance efforts. */
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { utcMidnight } from './thresholds';

export const CSS_ESTIMATE_SPAN_DAYS = 90;
export const CSS_RANGE = { min: 500, max: 2400 } as const;
export const CSS_DISTANCES = [200, 400] as const;
export const CSS_LONGER_DISTANCES = [800, 1500] as const;

/** One measured effort over a fixed distance. */
export type SwimEffort = Readonly<{ metres: number; seconds: number }>;
/** The distance efforts of one swim at its recording date. */
export type SwimEffortCurve = Readonly<{
	recordingId: ID;
	at: number;
	distanceEfforts: readonly SwimEffort[];
}>;
/** One effort that supports the estimated CSS. */
export type CssBasis = Readonly<{
	recordingId: ID;
	at: number;
	metres: number;
	seconds: number;
}>;
/** The estimated CSS, its display value, effective date and supporting efforts. */
export type CssEstimate = Readonly<{
	source: 'css';
	paceSeconds: number;
	cssSecondsPer100m: number;
	effectiveFrom: number;
	basis: readonly CssBasis[];
}>;

const dayMs = 86_400_000;
/** Whether an effort has a positive, finite duration. */
const valid = (effort: SwimEffort | undefined): effort is SwimEffort =>
	!!effort && Number.isFinite(effort.seconds) && effort.seconds > 0;

/** Uses the slowest usable recent estimate and rounds it up to the next second per 100 m. */
export function estimateCss(swims: readonly SwimEffortCurve[], now: number): Result<CssEstimate> {
	const from = now - CSS_ESTIMATE_SPAN_DAYS * dayMs;
	const recent = swims.filter(
		(swim) => Number.isFinite(swim.at) && swim.at >= from && swim.at <= now
	);
	const best = new Map<number, CssBasis>();
	for (const metres of [...CSS_DISTANCES, ...CSS_LONGER_DISTANCES]) {
		for (const swim of recent) {
			const effort = swim.distanceEfforts.find((item) => item.metres === metres);
			if (!valid(effort)) continue;
			const previous = best.get(metres);
			if (!previous || effort.seconds < previous.seconds)
				best.set(metres, {
					recordingId: swim.recordingId,
					at: swim.at,
					metres,
					seconds: effort.seconds
				});
		}
	}
	const short = best.get(200);
	const middle = best.get(400);
	if (!short || !middle) return err('CSS needs your best 200 m and 400 m in the last 90 days.');
	const pairs: { basis: CssBasis[]; pace: number }[] = [
		{ basis: [short, middle], pace: (middle.seconds - short.seconds) / 2 }
	];
	for (const metres of CSS_LONGER_DISTANCES) {
		const longer = best.get(metres);
		if (!longer || longer.seconds <= middle.seconds) continue;
		pairs.push({
			basis: [middle, longer],
			pace: (100 * (longer.seconds - middle.seconds)) / (metres - 400)
		});
	}
	const usable = pairs.filter((pair) => Number.isFinite(pair.pace) && pair.pace > 0);
	if (!usable.length) return err('The swim efforts do not give a usable CSS.');
	const slowest = Math.max(...usable.map((pair) => pair.pace));
	const cssSecondsPer100m = Math.ceil(slowest);
	const paceSeconds = cssSecondsPer100m * 10;
	if (paceSeconds < CSS_RANGE.min || paceSeconds > CSS_RANGE.max)
		return err('The estimated CSS is outside the plausible range of 0:50 to 4:00 per 100 m.');
	const basis = usable.find((pair) => pair.pace === slowest)!.basis;
	return ok({
		source: 'css',
		paceSeconds,
		cssSecondsPer100m,
		effectiveFrom: utcMidnight(Math.max(...basis.map((item) => item.at))),
		basis
	});
}
