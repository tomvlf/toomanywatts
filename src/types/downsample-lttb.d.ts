// SPDX-License-Identifier: Apache-2.0
/** Ambient types for downsample-lttb (MIT), which ships without declarations. */
declare module 'downsample-lttb' {
	/**
	 * Largest-Triangle-Three-Buckets downsample over [x, y] pairs; display-only so stored
	 * tracks keep every measured point.
	 */
	export function processData(series: number[][], threshold: number): number[][];
}
