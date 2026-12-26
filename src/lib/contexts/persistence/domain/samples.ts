// SPDX-License-Identifier: Apache-2.0
/**
 * @file Splits an activity into its summary and its readings of every second.
 */

/** Any stored row. */
type Row = { id: string; [key: string]: unknown };

/**
 * Recordings keep their summary in `analysis.recordings` and their per-second samples
 * in `analysis.samples`, so listing history never loads every sample. Split one row.
 */
export function splitRecording<T extends Row>(
	recording: T
): { recording: Omit<T, 'samples'>; samples: { id: string; samples: unknown } | null } {
	if (!('samples' in recording)) return { recording, samples: null };
	const { samples, ...summary } = recording;
	return {
		recording: summary,
		samples: samples === undefined ? null : { id: recording.id, samples }
	};
}
