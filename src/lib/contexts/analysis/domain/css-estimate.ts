// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates a swimmer's threshold pace (CSS, critical swim speed) from saved swims. It is only a
 * suggestion; the athlete decides.
 */
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { utcMidnight } from './thresholds';

// Sources and labels of these numbers: docs/coach-evidence.md.

/** How far back swims count. */
export const CSS_ESTIMATE_SPAN_DAYS = 90;
/** Plausible CSS in seconds per kilometre: 0:50 to 4:00 per 100 m. */
export const CSS_RANGE = { min: 500, max: 2400 } as const;
/** The two distances of the CSS test, in metres. */
export const CSS_DISTANCES = [200, 400] as const;
/** Longer distances that may show a slower CSS, in metres. */
export const CSS_LONGER_DISTANCES = [800, 1500] as const;
/**
 * The metres a swimmer can go beyond what CSS alone gives (D′). Less means the shorter effort was
 * not hard, more means the longer one was easy; such a pair says nothing about the threshold.
 */
export const SWIM_D_PRIME_RANGE = { min: 5, max: 60 } as const;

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

/** The CSS two efforts give, in seconds per 100 m; null when they were not both hard. */
function paceBetween(shorter: CssBasis, longer: CssBasis): number | null {
	const speed = (longer.metres - shorter.metres) / (longer.seconds - shorter.seconds);
	const dPrime = shorter.metres - speed * shorter.seconds;
	const hard = speed > 0 && dPrime >= SWIM_D_PRIME_RANGE.min && dPrime <= SWIM_D_PRIME_RANGE.max;
	return hard ? 100 / speed : null;
}

/**
 * Uses the slowest usable recent estimate and rounds it up to the next second per 100 m. An easy
 * long swim is not usable, so it never makes the estimate slower.
 */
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
	const pairs: [CssBasis, CssBasis][] = [[short, middle]];
	for (const metres of CSS_LONGER_DISTANCES) {
		const longer = best.get(metres);
		if (longer) pairs.push([middle, longer]);
	}
	const usable = pairs.flatMap((basis) => {
		const pace = paceBetween(...basis);
		return pace === null ? [] : [{ basis, pace }];
	});
	if (!usable.length)
		return err(
			'Your best swims do not show two hard efforts. Swim 400 m and 200 m as fast as you can, with rest in between.'
		);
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
