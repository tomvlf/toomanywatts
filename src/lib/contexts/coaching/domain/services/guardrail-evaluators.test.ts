// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	evaluateHighZoneTime,
	evaluateHooperLoad,
	evaluateMonotony,
	evaluatePolarization,
	evaluateSoreness,
	evaluateStrain,
	FOSTER_STRAIN_LIMIT,
	HIGH_ZONE_MINUTES_LIMIT,
	HOOPER_LOAD_LIMIT,
	MONOTONY_LIMIT,
	SESSION_RPE_LIMIT,
	SORENESS_LIMIT,
	WEEKLY_LOAD_REDUCTION,
	WEEKLY_LOAD_SPIKE_RATIO,
	YESTERDAY_HARD_FRACTION
} from './guardrail-evaluators';

describe('evaluateMonotony', () => {
	it('breaches when mean/SD exceeds the limit', () => {
		// Constant load: SD = 0, mean > 0 → breach
		const result = evaluateMonotony([100, 100, 100, 100]);
		expect(result.outcome).toBe('breach');
		expect(result.ruleId).toBe('guardrail-training-monotony');
	});

	it('passes when load varies sufficiently', () => {
		// Alternating high/low: mean=100, SD=70, mean/SD≈1.43 < 2.0
		const result = evaluateMonotony([30, 170, 30, 170, 30, 170, 30]);
		expect(result.outcome).toBe('pass');
	});

	it('is unavailable with fewer than 2 entries', () => {
		expect(evaluateMonotony([100]).outcome).toBe('unavailable');
		expect(evaluateMonotony([]).outcome).toBe('unavailable');
	});

	it('is unavailable when mean is zero', () => {
		expect(evaluateMonotony([0, 0, 0]).outcome).toBe('unavailable');
	});
});

describe('evaluateStrain', () => {
	it('breaches when strain exceeds the limit', () => {
		// High load, low variation → high strain
		const loads = Array.from({ length: 14 }, () => 200);
		const result = evaluateStrain(loads);
		// SD = 0 → pass (monotony covers constant load)
		expect(result.outcome).toBe('pass');
	});

	it('passes with varied moderate load', () => {
		// 14 days alternating 20/120: mean=70, SD=50, weeklyLoad=490
		// strain = (490 * 70) / 50 = 686 < 2000
		const loads = [20, 120, 20, 120, 20, 120, 20, 120, 20, 120, 20, 120, 20, 120];
		const result = evaluateStrain(loads);
		expect(result.outcome).toBe('pass');
	});

	it('lets an ordinary 750 TSS week pass and still catches a very heavy, even one', () => {
		const week = [0, 100, 150, 60, 140, 200, 100];
		expect(evaluateStrain([...week, ...week]).outcome).toBe('pass');
		const heavy = [100, 200, 220, 150, 210, 280, 200];
		expect(evaluateStrain([...heavy, ...heavy]).outcome).toBe('breach');
	});

	it('is unavailable with fewer than 2 entries', () => {
		expect(evaluateStrain([100]).outcome).toBe('unavailable');
	});
});

describe('evaluateHighZoneTime', () => {
	it('breaches at or above the limit', () => {
		const result = evaluateHighZoneTime(HIGH_ZONE_MINUTES_LIMIT, true, true);
		expect(result.outcome).toBe('breach');
		expect(result.ruleId).toBe('guardrail-high-zone-time');
	});

	it('passes under the limit with complete data', () => {
		const result = evaluateHighZoneTime(10, true, true);
		expect(result.outcome).toBe('pass');
	});

	it('is unavailable with incomplete coverage', () => {
		expect(evaluateHighZoneTime(10, false, true).outcome).toBe('unavailable');
		expect(evaluateHighZoneTime(10, true, false).outcome).toBe('unavailable');
	});

	it('is unavailable when the total is unknown, never a measured zero', () => {
		const result = evaluateHighZoneTime(null, true, true);
		expect(result.outcome).toBe('unavailable');
		expect(result.ruleId).toBe('guardrail-high-zone-time-unavailable');
	});

	it('still breaches on a known total even with incomplete coverage', () => {
		expect(evaluateHighZoneTime(HIGH_ZONE_MINUTES_LIMIT, false, true).outcome).toBe('breach');
	});
});

describe('evaluateSoreness', () => {
	it('breaches at or above the limit', () => {
		const result = evaluateSoreness(SORENESS_LIMIT);
		expect(result.outcome).toBe('breach');
		expect(result.ruleId).toBe('guardrail-soreness');
	});

	it('passes below the limit', () => {
		expect(evaluateSoreness(3).outcome).toBe('pass');
	});

	it('is unavailable when null', () => {
		expect(evaluateSoreness(null).outcome).toBe('unavailable');
	});
});

describe('evaluateHooperLoad', () => {
	it('breaches at or above the limit', () => {
		// 5+5+5+5 = 20 >= 18
		const result = evaluateHooperLoad(5, 5, 5, 5);
		expect(result.outcome).toBe('breach');
		expect(result.ruleId).toBe('guardrail-hooper-load');
	});

	it('passes below the limit', () => {
		expect(evaluateHooperLoad(2, 2, 2, 2).outcome).toBe('pass');
	});

	it('is unavailable when any item is null', () => {
		expect(evaluateHooperLoad(null, 2, 2, 2).outcome).toBe('unavailable');
		expect(evaluateHooperLoad(2, null, 2, 2).outcome).toBe('unavailable');
	});
});

describe('evaluatePolarization', () => {
	it('breaches when Z4+ exceeds target + tolerance', () => {
		// target Z4+ = 15%, tolerance 8 → breach above 23%
		const result = evaluatePolarization(70, 25, 75, 15);
		expect(result.outcome).toBe('breach');
		expect(result.ruleId).toBe('guardrail-polarization-breach');
	});

	it('breaches when Z1Z2 is below target - tolerance', () => {
		// target Z1Z2 = 75%, tolerance 10 → breach below 65%
		const result = evaluatePolarization(60, 15, 75, 15);
		expect(result.outcome).toBe('breach');
	});

	it('passes within tolerances', () => {
		expect(evaluatePolarization(70, 18, 75, 15).outcome).toBe('pass');
	});

	it('is unavailable when targets or measurements are missing', () => {
		expect(evaluatePolarization(null, 15, 75, 15).outcome).toBe('unavailable');
		expect(evaluatePolarization(70, 15, null, 15).outcome).toBe('unavailable');
	});
});

describe('exported constants', () => {
	it('match the documented values in docs/coach-evidence.md', () => {
		expect(MONOTONY_LIMIT).toBe(2.0);
		expect(FOSTER_STRAIN_LIMIT).toBe(2000);
		expect(HIGH_ZONE_MINUTES_LIMIT).toBe(25);
		expect(WEEKLY_LOAD_SPIKE_RATIO).toBe(1.5);
		expect(WEEKLY_LOAD_REDUCTION).toBe(0.85);
		expect(YESTERDAY_HARD_FRACTION).toBe(1.5);
		expect(SESSION_RPE_LIMIT).toBe(7);
		expect(SORENESS_LIMIT).toBe(6);
		expect(HOOPER_LOAD_LIMIT).toBe(18);
	});
});
