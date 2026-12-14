// SPDX-License-Identifier: Apache-2.0
/** One measured or prescribed value at a millisecond offset; null means unknown, never zero. */
export type TimedValue = Readonly<{ at: number; value: number | null }>;

/**
 * Estimate sustained cycling effort from the fourth-power mean of rolling 30 s averages.
 * Expects 1 Hz samples. Missing values or a time jump invalidate overlapping windows
 * rather than adding rest. Returns null below one full window or 80% window coverage.
 */
export function normalizedPower(samples: readonly TimedValue[]): number | null {
	let sum = 0,
		fourth = 0,
		count = 0,
		span = 0;
	for (let i = 0; i < samples.length; i++) {
		const { at, value } = samples[i];
		if (value === null || (i && at - samples[i - 1].at !== 1000)) {
			span = 0;
			sum = 0;
		}
		if (value === null) continue;
		sum += value;
		if (++span > 30) sum -= Number(samples[i - 30].value);
		if (span >= 30) {
			fourth += (sum / 30) ** 4;
			count++;
		}
	}
	// N seconds admit N - 29 complete windows. Require at least one and 80% coverage.
	return count && count >= (samples.length - 29) * 0.8 ? (fourth / count) ** 0.25 : null;
}

/** Power training stress for 1 Hz samples: hours x IF^2 x 100, or null without NP or FTP. */
export function powerStress(samples: readonly TimedValue[], ftp: number): number | null {
	const np = normalizedPower(samples);
	return np === null || !(ftp > 0) ? null : (samples.length / 36) * (np / ftp) ** 2;
}

/**
 * Integrate squared intensity relative to a threshold in the same units, one value per second.
 * 3,600 seconds at threshold earn 100 points. Returns null below 80% coverage.
 */
export function intensityStress(values: readonly (number | null)[], threshold: number) {
	if (!(threshold > 0)) return null;
	let count = 0,
		squared = 0;
	for (const value of values) {
		if (value === null) continue;
		squared += (value / threshold) ** 2;
		count++;
	}
	return count && count >= values.length * 0.8 ? squared / 36 : null;
}

/**
 * Best mean over `seconds` consecutive 1 Hz values, with the power curve's rules: a
 * missing value or a time step other than one second starts a new span, so a mean
 * never bridges a dropout or a pause. Null when no span is long enough.
 */
export function bestMeanPower(samples: readonly TimedValue[], seconds: number): number | null {
	let sum = 0,
		span = 0,
		best: number | null = null;
	for (let i = 0; i < samples.length; i++) {
		const { at, value } = samples[i];
		if (value === null || (i && at - samples[i - 1].at !== 1000)) {
			span = 0;
			sum = 0;
		}
		if (value === null) continue;
		sum += value;
		if (++span > seconds) sum -= Number(samples[i - seconds].value);
		if (span >= seconds) best = Math.max(best ?? -Infinity, sum / seconds);
	}
	return best;
}
