// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the heights from GPS usable. They jump up and down by metres; without smoothing a flat road
 * would look like a row of hills.
 */

/** Tuning of the altitude filter, in squared metres so the defaults match GPS noise. */
export interface ElevationTuning {
	/** Measurement variance assumed for one altitude sample; GPS vertical noise is metres. */
	measurementNoise?: number;
	/** Variance the true altitude may legitimately gain per update while climbing. */
	processNoise?: number;
}

/** One-dimensional Kalman filter over altitude; gaps and pauses restart the baseline. */
export interface ElevationFilter {
	/** Fold in one measured altitude and return the smoothed estimate; null passes through. */
	smooth(altitude: number | null): number | null;
	/** Drop the estimate so the next sample re-seeds the filter after a gap. */
	reset(): void;
}

/**
 * Smooth noisy GPS altitude with a scalar Kalman filter: a vertical-noise-tuned gain that
 * trusts a climb only after several consistent samples. Missing altitude is never assumed;
 * the estimate is discarded rather than extrapolated across a gap.
 */
export function elevationFilter(tuning: ElevationTuning = {}): ElevationFilter {
	const r = tuning.measurementNoise ?? 9;
	const q = tuning.processNoise ?? 0.25;
	let estimate: number | undefined;
	let variance = 0;
	return {
		/** Evens out the jumps in GPS height; an unknown height stays unknown. */
		smooth(altitude) {
			if (altitude === null) return null;
			if (estimate === undefined) {
				estimate = altitude;
				variance = r;
				return estimate;
			}
			// Predict: climbing adds uncertainty; a standstill keeps the estimate still.
			variance += q;
			const gain = variance / (variance + r);
			estimate += gain * (altitude - estimate);
			variance = (1 - gain) * variance;
			return estimate;
		},
		/** Forgets what came before. */
		reset() {
			estimate = undefined;
			variance = 0;
		}
	};
}
