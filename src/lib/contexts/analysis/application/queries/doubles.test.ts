// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { summarizeRecording } from '../../domain/recording-summary';
import { readDoubles } from './doubles';

it('shows per copy what tells it apart', async () => {
	const summaries = async () => [
		summarizeRecording({
			id: 'a',
			name: 'Ride',
			recordedAt: 1e12,
			durationMinutes: 60,
			tss: 50,
			trackId: 't'
		}),
		summarizeRecording({ id: 'b', recordedAt: 1e12 }),
		summarizeRecording({ id: 'alone', recordedAt: 2e12 })
	];
	expect(await readDoubles({ summaries })()).toEqual(
		ok([
			[
				{ id: 'a', name: 'Ride', startedAt: 1e12, minutes: 60, load: 50, gps: true },
				{ id: 'b', name: null, startedAt: 1e12, minutes: null, load: null, gps: false }
			]
		])
	);
});
it('reports a history that cannot be read', async () => {
	const summaries = async () => Promise.reject(new Error('blocked'));
	expect((await readDoubles({ summaries })()).ok).toBe(false);
});
