// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates what the athlete can do now from a test or a hard effort.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AppliedRule } from '../model';

// Protocol-specific fractions of sustained mean power are estimates, not measured thresholds.
const FTP_METHODS = {
	ramp: { seconds: 60, factor: 0.75 },
	'ramp-lite': { seconds: 60, factor: 0.75 },
	'twenty-minute': { seconds: 1200, factor: 0.95 },
	'eight-minute': { seconds: 480, factor: 0.9 }
} as const;

/** One test effort to estimate FTP from: the test method and its power. */
export type PowerEffort = Readonly<{
	/** Which test it was. */
	method: keyof typeof FTP_METHODS;
	/** One slot per elapsed second of the effort, excluding warm-up; gaps are null. */
	powerWatts: ReadonlyArray<number | null>;
}>;

/** The steady tests an FTP can be estimated from: an 8- or 20-minute effort. */
export type SteadyFtpMethod = 'eight-minute' | 'twenty-minute';

/** A preview requires an explicit watt ceiling independent of the known reference FTP. */
export type RampProtocolInput = Readonly<{
	/** Which kind of step test. */
	variant: 'ramp' | 'ramp-lite';
	/** The FTP to start from; null when unknown. */
	referenceFtpWatts: number | null;
	/** The highest power the test may ask, in watts. */
	maxTargetWatts: number;
}>;

/**
 * The weekly minutes requested, available in the calendar and recently ridden (null when
 * unknown), compared separately.
 */
export type WeeklyVolumeInput = Readonly<{
	/** Minutes a week the athlete wants. */
	requestedMinutes: number;
	/** Minutes a week the chosen days give. */
	availableMinutes: number;
	/** Minutes a week lately; null when unknown. */
	recentWeeklyMinutes: number | null;
}>;

/** Exclude unusable watt targets and minute requests before scaling or rounding. */
const positive = (value: number): boolean => Number.isFinite(value) && value > 0;

/**
 * Estimate FTP for EstimateCapacity from the caller's isolated one-hertz effort.
 * Return null unless a full interval yields positive rounded watts. Invalid
 * methods, measurements and numerical overflow are errors, not missing effort.
 */
export function estimateFtp(effort: PowerEffort | null) {
	if (effort === null) return ok(null);
	if (!Object.hasOwn(FTP_METHODS, effort.method)) return err('Unknown FTP estimation method.');
	const { seconds } = FTP_METHODS[effort.method];
	let sum = 0;
	let consecutive = 0;
	let best = 0;
	for (let i = 0; i < effort.powerWatts.length; i++) {
		const watts = effort.powerWatts[i];
		// A gap breaks continuity; measured zero still participates in the rolling mean.
		if (watts === null) {
			sum = 0;
			consecutive = 0;
			continue;
		}
		if (!Number.isFinite(watts) || watts < 0)
			return err('Power samples must be finite non-negative watts or null.');
		// Once full, the outgoing slot belongs to this uninterrupted run. All
		// windows are equally long, so compare sums and divide just the best one.
		if (consecutive >= seconds) sum -= effort.powerWatts[i - seconds]!;
		sum += watts;
		consecutive++;
		if (!Number.isFinite(sum)) return err('Power samples exceed the supported numerical range.');
		if (consecutive >= seconds) best = Math.max(best, sum);
	}
	return estimateFtpFromMean(effort.method, best / seconds);
}

/** Scale a continuous mean already measured by a trusted power analysis. */
export function estimateFtpFromMean(method: PowerEffort['method'], bestMeanWatts: number | null) {
	if (!Object.hasOwn(FTP_METHODS, method)) return err('Unknown FTP estimation method.');
	if (bestMeanWatts === null) return ok(null);
	if (!Number.isFinite(bestMeanWatts) || bestMeanWatts < 0)
		return err('Saved mean power must be finite non-negative watts.');
	const { seconds, factor } = FTP_METHODS[method];
	const watts = Math.round(bestMeanWatts * factor);
	return ok(watts > 0 ? { watts, bestMeanWatts, seconds, factor, method } : null);
}

/** One step of a step test. */
type RampStep = Readonly<{
	/** Warming up, or testing. */
	kind: 'warm-up' | 'effort';
	/** How long, in seconds. */
	seconds: number;
	/** The power to hold, in watts. */
	targetWatts: number;
}>;

/**
 * Preview a bounded test without controlling a trainer. No request or no
 * reference yields null; a supplied ceiling must allow both a warm-up and
 * at least one effort, otherwise the preview fails rather than clipping steps.
 */
export function buildRampProtocol(
	input: RampProtocolInput | null
): Result<readonly RampStep[] | null> {
	if (input === null) return ok(null);
	const { variant, referenceFtpWatts, maxTargetWatts } = input;
	if (variant !== 'ramp' && variant !== 'ramp-lite') return err('Unknown FTP ramp variant.');
	if (!positive(maxTargetWatts) || (referenceFtpWatts !== null && !positive(referenceFtpWatts)))
		return err('Ramp target ceiling and any supplied reference FTP must be positive finite watts.');
	if (referenceFtpWatts === null) return ok(null);

	// Progress by percentage points of the same reference, not compound increases
	// on rounded watts. The scripted endpoint and both watt ceilings apply.
	const increment = variant === 'ramp' ? 6 : 3;
	const end = variant === 'ramp' ? 202 : 163;
	const ceiling = Math.min(maxTargetWatts, 2000);
	const steps: RampStep[] = [];
	for (let percent = 46; percent <= end; percent += increment) {
		const targetWatts = Math.round(referenceFtpWatts * (percent / 100));
		if (targetWatts > ceiling) break;
		if (targetWatts < 1) return err('Reference FTP is too low to set a positive ramp target.');
		steps.push({
			kind: percent === 46 ? 'warm-up' : 'effort',
			seconds: percent === 46 ? 300 : 60,
			targetWatts
		});
	}
	if (steps.length < 2) return err('The ramp ceiling does not allow a warm-up and an effort step.');
	return ok(steps);
}

/**
 * Explain the shortfall against calendar time separately from recent exposure.
 * Only excess demand counts as a gap; missing history never implies zero
 * training, and fitting either bound does not establish readiness.
 */
export function assessWeeklyVolume(input: WeeklyVolumeInput) {
	const { requestedMinutes, availableMinutes, recentWeeklyMinutes } = input;
	if (
		!positive(requestedMinutes) ||
		!Number.isFinite(availableMinutes) ||
		availableMinutes < 0 ||
		(recentWeeklyMinutes !== null &&
			(!Number.isFinite(recentWeeklyMinutes) || recentWeeklyMinutes < 0))
	)
		return err(
			'Weekly volume requires positive requested minutes and non-negative calendar and observed minutes.'
		);
	const calendarGapMinutes = Math.max(0, requestedMinutes - availableMinutes);
	const recentVolumeGapMinutes =
		recentWeeklyMinutes === null ? null : Math.max(0, requestedMinutes - recentWeeklyMinutes);
	const appliedRules: AppliedRule[] = [
		calendarGapMinutes > 0
			? {
					id: 'calendar-volume-gap',
					explanation: `Requested volume exceeds available time by ${calendarGapMinutes} minutes per week.`
				}
			: { id: 'calendar-volume-fits', explanation: 'Requested volume fits the calendar.' }
	];
	appliedRules.push(
		recentVolumeGapMinutes === null
			? {
					id: 'recent-volume-unavailable',
					explanation: 'Recent weekly volume is unknown; training capacity cannot be inferred.'
				}
			: recentVolumeGapMinutes > 0
				? {
						id: 'recent-volume-gap',
						explanation: `Requested volume exceeds observed weekly volume by ${recentVolumeGapMinutes} minutes; calendar fit does not establish readiness for the increase.`
					}
				: {
						id: 'within-observed-volume',
						explanation:
							'Requested volume does not exceed observed weekly volume. This does not establish readiness or goal feasibility.'
					}
	);
	return ok({ calendarGapMinutes, recentVolumeGapMinutes, appliedRules });
}
