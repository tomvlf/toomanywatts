// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository } from '../../domain/memory';
import { readRecordingForCoaching } from './recording-review';

it('projects only coaching review fields and keeps missing measurements null', async () => {
	const read = readRecordingForCoaching(new MemoryRecordingRepository([{ id: 'recording-1' }]));

	expect(await read('recording-1')).toEqual(
		ok({ id: 'recording-1', durationMinutes: null, tss: null, plannedSessionId: null })
	);
	expect(await read('missing')).toEqual(ok(null));
});

it('surfaces repository failures', async () => {
	const repository = new MemoryRecordingRepository();
	vi.spyOn(repository, 'get').mockRejectedValue(new Error('database closed'));

	expect(await readRecordingForCoaching(repository)('recording-1')).toEqual(
		err('Cannot read analysis recording recording-1: database closed')
	);
});
