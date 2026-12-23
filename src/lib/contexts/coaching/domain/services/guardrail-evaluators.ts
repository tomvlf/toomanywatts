// SPDX-License-Identifier: Apache-2.0

/**
 * Pure guardrail evaluators — measurements, thresholds and outcomes, separated
 * from plan mutation. Extracted from adaptive.ts so that goal-based coaching
 * warnings (GB 6.1) can reuse the same thresholds without duplicating them.
 *
 * Every rule and number here has its source and label in docs/coach-evidence.md.
 * These functions are pure: no Plan, no repository, no events, no clock reads.
 * Callers supply validated inputs; missing data is the caller's responsibility
 * to detect and report as `unavailable` (AGENTS.md rule 4).
 */

/** Foster (1998) strain limit for the 14-day window treated as two weeks. */
export const FOSTER_STRAIN_LIMIT = 1000;

/** Domestique monotony threshold (Foster 1998 found individual thresholds). */
export const MONOTONY_LIMIT = 2.0;

/** High-zone time limit in minutes over a rolling 48-hour window. */
export const HIGH_ZONE_MINUTES_LIMIT = 25;

/** High-zone threshold as a fraction of threshold (105%). */
export const HIGH_ZONE_THRESHOLD = 1.05;

/** Weekly load spike ratio vs the previous plan week. */
export const WEEKLY_LOAD_SPIKE_RATIO = 1.5;

/** Weekly load reduction factor applied when load guardrails fire. */
export const WEEKLY_LOAD_REDUCTION = 0.85;

/** Soreness threshold on the Hooper 1-7 scale. */
export const SORENESS_LIMIT = 6;

/** Hooper load (sleep + fatigue + stress + soreness) threshold. */
export const HOOPER_LOAD_LIMIT = 18;

/** HRV smallest worthwhile change multiplier (0.5 x robust SD). */
export const HRV_SWC_MULTIPLIER = 0.5;

/** Yesterday-hard daily TSS threshold as a fraction of the week's target. */
export const YESTERDAY_HARD_FRACTION = 1.5;

/** Polarization breach tolerances in percentage points. */
export const POLARIZATION_Z4PLUS_TOLERANCE = 8;
export const POLARIZATION_Z1Z2_TOLERANCE = 10;

export type GuardrailOutcome = 'breach' | 'pass' | 'unavailable';

export type GuardrailEvaluation = Readonly<{
	outcome: GuardrailOutcome;
	ruleId: string;
	explanation: string;
}>;

/**
 * Foster monotony = mean daily load / population standard deviation.
 * Returns 'unavailable' when the series has zero mean or fewer than 2 entries.
 */
export function evaluateMonotony(dailyLoads: readonly number[]): GuardrailEvaluation {
	if (dailyLoads.length < 2) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-training-monotony-unavailable',
			explanation: 'Training monotony requires at least two days of measured load.'
		};
	}
	const mean = dailyLoads.reduce((s, v) => s + v, 0) / dailyLoads.length;
	if (mean === 0) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-training-monotony-unavailable',
			explanation: 'Training monotony is undefined when measured load is zero for the full period.'
		};
	}
	const variance =
		dailyLoads.reduce((s, v) => s + (v - mean) ** 2, 0) / dailyLoads.length;
	const sd = Math.sqrt(variance);
	if (sd === 0 || mean / sd > MONOTONY_LIMIT) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-training-monotony',
			explanation: `Foster daily-load monotony over the prior ${dailyLoads.length} days exceeded ${MONOTONY_LIMIT}.`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-training-monotony',
		explanation: `Foster daily-load monotony (${(mean / sd).toFixed(2)}) is within the ${MONOTONY_LIMIT} limit.`
	};
}

/**
 * Foster strain = weekly load x monotony. The 14-day window is treated as
 * two weeks, so weekly load is the total divided by 2.
 */
export function evaluateStrain(dailyLoads: readonly number[]): GuardrailEvaluation {
	if (dailyLoads.length < 2) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-training-monotony-unavailable',
			explanation: 'Training strain requires at least two days of measured load.'
		};
	}
	const mean = dailyLoads.reduce((s, v) => s + v, 0) / dailyLoads.length;
	const variance =
		dailyLoads.reduce((s, v) => s + (v - mean) ** 2, 0) / dailyLoads.length;
	const sd = Math.sqrt(variance);
	if (mean === 0 || sd === 0) {
		return {
			outcome: 'pass',
			ruleId: 'guardrail-training-strain',
			explanation: 'Strain is zero when load or variation is zero; monotony covers constant load.'
		};
	}
	const weeklyLoad = dailyLoads.reduce((s, v) => s + v, 0) / 2;
	const strain = (weeklyLoad * mean) / sd;
	if (strain > FOSTER_STRAIN_LIMIT) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-training-strain',
			explanation: `Foster weekly strain (${Math.round(strain)}) exceeded ${FOSTER_STRAIN_LIMIT}; an engineering heuristic, not a validated overreaching threshold.`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-training-strain',
		explanation: `Foster weekly strain (${Math.round(strain)}) is within the ${FOSTER_STRAIN_LIMIT} limit.`
	};
}

/**
 * High-zone time over a rolling 48-hour window. Input is measured minutes
 * above 105% of threshold, or null when the total is unknown. Returns
 * 'unavailable' when the total is unknown or coverage is incomplete; an
 * unknown total is never reported as a measured zero.
 */
export function evaluateHighZoneTime(
	measuredMinutes: number | null,
	coverageComplete: boolean,
	zoneDataComplete: boolean
): GuardrailEvaluation {
	if (measuredMinutes !== null && measuredMinutes >= HIGH_ZONE_MINUTES_LIMIT) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-high-zone-time',
			explanation: `${Math.floor(measuredMinutes)} minutes above ${HIGH_ZONE_THRESHOLD * 100}% of threshold in the last 48 hours meets the ${HIGH_ZONE_MINUTES_LIMIT}-minute limit.`
		};
	}
	if (measuredMinutes === null || !coverageComplete || !zoneDataComplete) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-high-zone-time-unavailable',
			explanation:
				'Complete 48-hour coverage and zone measurements are needed to clear the check.'
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-high-zone-time',
		explanation: `High-zone time (${Math.floor(measuredMinutes)} min) is under the ${HIGH_ZONE_MINUTES_LIMIT}-minute limit.`
	};
}

/**
 * Weekly load spike: measured load vs planned load for the previous plan week.
 * Returns 'unavailable' when coverage or comparability is insufficient.
 */
export function evaluateWeeklyLoadSpike(
	measuredLoad: number | null,
	plannedLoad: number | null,
	coverageComplete: boolean
): GuardrailEvaluation {
	if (measuredLoad === null || plannedLoad === null || !coverageComplete || plannedLoad <= 0) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-weekly-load-spike-unavailable',
			explanation:
				'Previous-plan-week comparison requires complete coverage and positive planned load.'
		};
	}
	if (measuredLoad > plannedLoad * WEEKLY_LOAD_SPIKE_RATIO) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-weekly-load-spike',
			explanation: `Measured load (${Math.round(measuredLoad)}) exceeded ${WEEKLY_LOAD_SPIKE_RATIO}x planned (${Math.round(plannedLoad)}). Week-to-week change was not associated with injury (Frandsen 2025); ACWR lacks support (Impellizzeri 2020).`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-weekly-load-spike',
		explanation: 'Measured load is within the weekly spike limit.'
	};
}

/**
 * Soreness check on the Hooper 1-7 scale.
 * Returns 'unavailable' when no check-in exists for today.
 */
export function evaluateSoreness(soreness: number | null): GuardrailEvaluation {
	if (soreness === null) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-soreness-unavailable',
			explanation: "Needs today's soreness answer."
		};
	}
	if (soreness >= SORENESS_LIMIT) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-soreness',
			explanation: `Soreness ${soreness} (1-7) meets the ${SORENESS_LIMIT} threshold; keep today easy.`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-soreness',
		explanation: `Soreness ${soreness} is below the ${SORENESS_LIMIT} threshold.`
	};
}

/**
 * Hooper load = sleep + fatigue + stress + soreness (each 1-7).
 * Returns 'unavailable' when any item is missing.
 */
export function evaluateHooperLoad(
	sleep: number | null,
	fatigue: number | null,
	stress: number | null,
	soreness: number | null
): GuardrailEvaluation {
	if (sleep === null || fatigue === null || stress === null || soreness === null) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-hooper-unavailable',
			explanation: 'Hooper load requires all four wellness items.'
		};
	}
	const load = sleep + fatigue + stress + soreness;
	if (load >= HOOPER_LOAD_LIMIT) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-hooper-load',
			explanation: `Hooper load ${load} meets the ${HOOPER_LOAD_LIMIT} threshold; keep today easy.`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-hooper-load',
		explanation: `Hooper load ${load} is below the ${HOOPER_LOAD_LIMIT} threshold.`
	};
}

/**
 * HRV below baseline: today's ln rMSSD vs the rolling baseline.
 * Returns 'unavailable' when the baseline or today's reading is missing.
 */
export function evaluateHrvBelowBaseline(
	todayLnRmssd: number | null,
	baselineMedian: number | null,
	baselineRobustSd: number | null
): GuardrailEvaluation {
	if (todayLnRmssd === null || baselineMedian === null || baselineRobustSd === null) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-hrv-unavailable',
			explanation: 'HRV check requires a baseline and a recent reading.'
		};
	}
	const swc = HRV_SWC_MULTIPLIER * baselineRobustSd;
	if (todayLnRmssd < baselineMedian - swc) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-hrv-below-baseline',
			explanation: `Today's ln rMSSD (${todayLnRmssd.toFixed(2)}) is below the baseline median (${baselineMedian.toFixed(2)}) by more than the smallest worthwhile change (${swc.toFixed(2)}).`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-hrv-below-baseline',
		explanation: "Today's HRV is within the baseline smallest worthwhile change."
	};
}

/**
 * Yesterday-hard check: was yesterday's measured load above the threshold
 * fraction of the containing week's daily target?
 */
export function evaluateYesterdayHard(
	yesterdayTss: number | null,
	weekTargetTss: number | null,
	coverageComplete: boolean
): GuardrailEvaluation {
	if (!coverageComplete || yesterdayTss === null || weekTargetTss === null) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-yesterday-hard-unavailable',
			explanation: 'Yesterday-hard requires complete coverage, measured load and a weekly TSS target.'
		};
	}
	const dailyTarget = weekTargetTss / 7;
	if (yesterdayTss > dailyTarget * YESTERDAY_HARD_FRACTION) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-yesterday-hard',
			explanation: `Yesterday's load (${Math.round(yesterdayTss)} TSS) exceeded ${YESTERDAY_HARD_FRACTION}x the daily target (${Math.round(dailyTarget)}); keep today easy.`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-yesterday-hard',
		explanation: "Yesterday's load is within the hard-session threshold."
	};
}

/**
 * Polarization check: measured zone distribution vs explicit plan targets.
 * Returns 'unavailable' when targets or zone totals are missing.
 */
export function evaluatePolarization(
	z1z2Percent: number | null,
	z4plusPercent: number | null,
	targetZ1z2Percent: number | null,
	targetZ4plusPercent: number | null
): GuardrailEvaluation {
	if (
		z1z2Percent === null ||
		z4plusPercent === null ||
		targetZ1z2Percent === null ||
		targetZ4plusPercent === null
	) {
		return {
			outcome: 'unavailable',
			ruleId: 'guardrail-polarization-unavailable',
			explanation:
				'Polarization comparison requires explicit plan targets and measured zone totals.'
		};
	}
	if (
		z4plusPercent > targetZ4plusPercent + POLARIZATION_Z4PLUS_TOLERANCE ||
		z1z2Percent < targetZ1z2Percent - POLARIZATION_Z1Z2_TOLERANCE
	) {
		return {
			outcome: 'breach',
			ruleId: 'guardrail-polarization-breach',
			explanation: `Measured zone distribution (Z1-Z2 ${z1z2Percent.toFixed(1)}%, Z4+ ${z4plusPercent.toFixed(1)}%) breached plan targets (Z1-Z2 ${targetZ1z2Percent}%, Z4+ ${targetZ4plusPercent}%).`
		};
	}
	return {
		outcome: 'pass',
		ruleId: 'guardrail-polarization',
		explanation: 'Measured zone distribution is within polarization targets.'
	};
}
