// SPDX-License-Identifier: Apache-2.0
/**
 * @file The arithmetic of training load: how much a ride or run asked of the body, from its power, pace
 * or heart rate. Every page and the coach use these same functions, so they always agree. The
 * published sources are in docs/coach-evidence.md. "1 Hz" means one reading per second.
 */

/** One measured or prescribed value at a millisecond offset; null means unknown, never zero. */
export type TimedValue = Readonly<{ at: number; value: number | null }>;

/** In a file that records less than once a second, a longer step than this is a pause. */
export const SPARSE_STEP_MS = 10_000;
/** A file is sparse when at least this share of its recorded time lies in steps over 1.5 s. */
const SPARSE_SHARE = 0.25;

/**
 * Put samples on whole seconds, the form every load, zone and power curve rule counts in.
 *
 * Bike computers may store a reading only every few seconds. In such a sparse file each
 * reading stands for the time since the one before it, up to `SPARSE_STEP_MS`; longer steps
 * stay gaps. In a file recorded every second a missing second stays missing: only clock
 * jitter under two seconds is absorbed. Readings within the same second become one, and
 * nulls stay null. Expects time order; returns the input itself when nothing changes.
 */
export function everySecond<T extends Readonly<{ at: number }>>(
	samples: readonly T[]
): readonly T[] {
	let exact = true;
	let recorded = 0;
	let slow = 0;
	for (let i = 1; i < samples.length; i++) {
		const step = samples[i].at - samples[i - 1].at;
		if (step % 1000 !== 0 || step <= 0) exact = false;
		if (step > SPARSE_STEP_MS) continue;
		recorded += step;
		if (step > 1500) slow += step;
	}
	const sparse = slow > 0 && slow >= recorded * SPARSE_SHARE;
	if (exact && !sparse) return samples;
	const start = samples[0].at;
	const seconds: T[] = [];
	let last = -1;
	for (let i = 0; i < samples.length; i++) {
		const sample = samples[i];
		// The nearest second; halfway belongs to the earlier one.
		const second = Math.ceil((sample.at - start) / 1000 - 0.5);
		if (second <= last) {
			// A second reading in the same second only supplies what the first one missed.
			const kept: Record<string, unknown> = { ...seconds[seconds.length - 1] };
			for (const [key, value] of Object.entries(sample)) kept[key] ??= value;
			seconds[seconds.length - 1] = kept as T;
			continue;
		}
		const step = i ? sample.at - samples[i - 1].at : 0;
		const covers = step < 2000 || (sparse && step <= SPARSE_STEP_MS);
		for (let s = covers && i ? last + 1 : second; s <= second; s++)
			seconds.push({ ...sample, at: start + s * 1000 });
		last = second;
	}
	return seconds;
}

/**
 * Estimate sustained cycling effort from the fourth-power mean of rolling 30 s averages.
 * Expects 1 Hz samples. Missing values or a time jump invalidate overlapping windows
 * rather than adding rest. Returns null unless at least 80% of the seconds lie in an unbroken
 * stretch of 30 s or more, so short pauses between long stretches do not lose the estimate.
 */
export function normalizedPower(samples: readonly TimedValue[]): number | null {
	let sum = 0,
		fourth = 0,
		count = 0,
		covered = 0,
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
			// The first full window of a stretch covers its first 30 seconds.
			covered += span === 30 ? 30 : 1;
		}
	}
	return count && covered >= samples.length * 0.8 ? (fourth / count) ** 0.25 : null;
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

/** The heart rates a heart rate reserve lies between, in bpm. */
export type HeartRange = Readonly<{ resting: number; max: number }>;

/** Banister's exponent for men; the one for women, 1.67, differs by about 3 points an easy hour. */
const TRIMP_EXPONENT = 1.92;

/** Whether a threshold heart rate lies inside the range, so the reserve can score against it. */
export const reserveFits = (threshold: number, { resting, max }: HeartRange): boolean =>
	resting < threshold && threshold < max;

/**
 * Banister's training impulse, scaled so 3,600 seconds at threshold heart rate earn 100 points:
 * each second weighs r x e^(1.92 r), where r is the share of the heart rate reserve in use.
 * Heart rates outside the range count as its ends. Null below 80% coverage, or when the
 * threshold does not lie inside the range.
 */
export function heartRateStress(
	values: readonly (number | null)[],
	threshold: number,
	range: HeartRange
): number | null {
	if (!reserveFits(threshold, range)) return null;
	/** How heavily one heart rate counts; high heart rates count much more. */
	const weight = (hr: number) => {
		const share = (hr - range.resting) / (range.max - range.resting);
		const reserve = Math.min(1, Math.max(0, share));
		return reserve * Math.exp(TRIMP_EXPONENT * reserve);
	};
	let count = 0,
		impulse = 0;
	for (const value of values) {
		if (value === null) continue;
		impulse += weight(value);
		count++;
	}
	return count && count >= values.length * 0.8 ? impulse / weight(threshold) / 36 : null;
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
