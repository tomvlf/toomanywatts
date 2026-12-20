// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisRecordingReader } from './analysis-recording-reader';
import { analysisAdaptationEvidenceReader } from './analysis-adaptation-evidence-reader';

it('reads a recording only through the public analysis query and preserves null measurements', async () => {
	const read = vi.fn(async () => ok({ id: 'recording', durationMinutes: null, tss: null }));
	const reader = analysisRecordingReader(read);

	expect(await reader.get('recording')).toEqual({
		ok: true,
		value: { id: 'recording', durationMinutes: null, tss: null }
	});
	expect(read).toHaveBeenCalledExactlyOnceWith('recording');
});

it('surfaces analysis query failures', async () => {
	const reader = analysisRecordingReader(async () => err('offline'));
	expect(await reader.get('recording')).toEqual({
		ok: false,
		error: 'Analysis could not read recording: offline'
	});
});

it('carries the sport, measured load and actual fallback method through both Analysis readers', async () => {
	const recording = {
		id: 'run',
		sport: 'run',
		loadMethod: 'hrTSS',
		tss: 21,
		durationMinutes: 20
	} as const;
	const review = analysisRecordingReader(async () => ok(recording));
	const adaptation = analysisAdaptationEvidenceReader(async () =>
		ok({
			recordings: [
				{
					...recording,
					recordedAt: 10,
					plannedSessionId: null,
					sessionRpe: null,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null
				}
			],
			wellness: [],
			recordingsComplete: false,
			wellnessComplete: false,
			localDay: '1970-01-01'
		})
	);
	expect(await review.get(recording.id)).toMatchObject({ ok: true, value: recording });
	expect(await adaptation.get(0, 20)).toMatchObject({
		ok: true,
		value: { recordings: [recording] }
	});
});
