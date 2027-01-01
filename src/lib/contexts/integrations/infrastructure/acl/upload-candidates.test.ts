// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '$lib/contexts/analysis/domain/memory';
import type { Recording } from '$lib/contexts/analysis/domain/model';
import { uploadCandidates } from './upload-candidates';

it('lists recorded-here, non-simulated activities since a time, oldest first', async () => {
	const rows: Recording[] = [
		{ id: 'late', sport: 'ride', recordedAt: 300 },
		{ id: 'imported', sport: 'ride', recordedAt: 250 },
		{ id: 'early', sport: 'run', recordedAt: 200 },
		{ id: 'old', sport: 'ride', recordedAt: 50 },
		{ id: 'sim', sport: 'ride', recordedAt: 260, simulated: true },
		{ id: 'typed', sport: 'ride', recordedAt: 265, typed: true },
		{ id: 'swim', sport: 'swim', recordedAt: 270 }
	];
	const recordedHere = new Set(['late', 'early', 'old', 'sim', 'typed', 'swim']);
	const candidates = uploadCandidates({
		recordings: new MemoryRecordingRepository(rows),
		sessions: {
			forRecording: async (id) =>
				ok(
					recordedHere.has(id) ? { id: `s-${id}`, recordingId: id, mode: 'indoor' as const } : null
				)
		},
		sports: ['ride', 'run']
	});
	expect(await candidates.list(100)).toEqual(ok(['early', 'late']));
});

it('reports unreadable storage instead of listing nothing', async () => {
	const candidates = uploadCandidates({
		recordings: {
			summaries: async () => {
				throw new Error('blocked');
			}
		},
		sessions: { forRecording: async () => ok(null) },
		sports: ['ride']
	});
	expect(await candidates.list(0)).toEqual({
		ok: false,
		error: 'Cannot list activities to upload: Error: blocked'
	});
	const broken = uploadCandidates({
		recordings: new MemoryRecordingRepository([{ id: 'a', sport: 'ride', recordedAt: 5 }]),
		sessions: { forRecording: async () => ({ ok: false, error: 'unreadable' }) },
		sports: ['ride']
	});
	expect(await broken.list(0)).toEqual({ ok: false, error: 'unreadable' });
});
