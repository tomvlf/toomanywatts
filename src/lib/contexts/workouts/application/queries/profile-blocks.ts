// SPDX-License-Identifier: Apache-2.0
// A sampled workout as the steps the app draws (ui/effort/EffortShape.svelte).
import type { EffortBlock } from '$lib/shared-kernel/effort';
import type { WorkoutProfile } from '../../domain/services/profile';

/** A workout ready to be drawn. */
export type WorkoutDrawing = Readonly<{
	/** The steps, each with its length and height. */
	blocks: readonly EffortBlock[];
	/** True when heights are a share of threshold, so a threshold line has a place. */
	ofThreshold: boolean;
}>;

/**
 * Heights are a share of threshold where the targets or the FTP give one. Watts without an FTP,
 * paces and heart rates are drawn against the hardest step of the workout itself. A step without
 * a target on the workout's axis takes its time and has no height.
 */
export function drawingOf(
	{ axis, segments }: Pick<WorkoutProfile, 'axis' | 'segments'>,
	ftp: number | null
): WorkoutDrawing {
	const values = segments
		.flatMap(({ fromValue, toValue }) => [fromValue, toValue])
		.filter((value) => value !== null);
	const threshold = axis === 'percent' ? 100 : axis === 'watts' && ftp ? ftp : null;
	/** The height of a block, as a percentage of the threshold. */
	const share = (value: number | null) => {
		if (value === null) return 0;
		if (threshold) return (value / threshold) * 100;
		// Fewer seconds per kilometre is harder.
		return axis === 'pace'
			? (Math.min(...values) / value) * 100
			: (value / Math.max(...values)) * 100;
	};
	return {
		blocks: segments.map(({ start, end, fromValue, toValue, zone, metres, rest }) => ({
			seconds: end - start,
			from: share(fromValue),
			to: share(toValue),
			zone,
			...(metres != null && { metres }),
			...(rest && { rest: true })
		})),
		ofThreshold: threshold !== null
	};
}
