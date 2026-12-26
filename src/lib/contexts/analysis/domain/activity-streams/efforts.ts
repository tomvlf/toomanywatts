// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds where in a ride the best efforts were.
 */

import type { Observation } from '../model';

/** The best average power over one duration and where it happened, in session-clock seconds. */
export type BestSpan = Readonly<{ seconds: number; value: number; from: number; to: number }>;

/**
 * Where each duration's best average power happened. The rule is the power curve's own
 * (performance/compute.ts): only uninterrupted runs of one-second readings count, so a
 * dropout or a pause starts a new run. A duration never reached gives no row.
 */
export function bestSpans(
	samples: readonly Observation[],
	durations: readonly number[]
): BestSpan[] {
	if (!samples.length) return [];
	const start = samples[0].at;
	return durations.flatMap((seconds) => {
		if (!(seconds >= 1)) return [];
		let sum = 0;
		let span = 0;
		let best: { value: number; at: number } | null = null;
		for (let i = 0; i < samples.length; i++) {
			const { power, at } = samples[i];
			if (power === null || (i && at - samples[i - 1].at !== 1000)) {
				span = 0;
				sum = 0;
			}
			if (power === null) continue;
			sum += power;
			if (++span > seconds) sum -= Number(samples[i - seconds].power);
			if (span >= seconds && (!best || sum / seconds > best.value))
				best = { value: sum / seconds, at: i - seconds + 1 };
		}
		if (!best) return [];
		const from = (samples[best.at].at - start) / 1000;
		return [{ seconds, value: best.value, from, to: from + seconds }];
	});
}
