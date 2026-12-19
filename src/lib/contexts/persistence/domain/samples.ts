// SPDX-License-Identifier: Apache-2.0
import type { RestoreData } from './model';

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

/**
 * Bring restored data written before the split into the current layout. A samples row
 * already present in the file wins over a stale inline copy; nothing is dropped otherwise.
 */
export function splitInlineSamples(data: RestoreData['data']): RestoreData['data'] {
	const recordings = data['analysis.recordings'];
	if (!recordings?.some((row) => 'samples' in row)) return data;
	const samples = [...(data['analysis.samples'] ?? [])];
	const stored = new Set(samples.map((row) => row.id));
	const summaries = recordings.map((row) => {
		const split = splitRecording(row);
		if (split.samples && !stored.has(row.id))
			samples.push(split.samples as (typeof samples)[number]);
		return split.recording as (typeof recordings)[number];
	});
	return { ...data, 'analysis.recordings': summaries, 'analysis.samples': samples };
}
