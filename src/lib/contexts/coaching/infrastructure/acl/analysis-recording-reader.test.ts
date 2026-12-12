import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisRecordingReader } from './analysis-recording-reader';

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
