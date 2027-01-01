// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { summarizeRecording } from '$lib/contexts/analysis/domain/recording-summary';
import { ok } from '$lib/shared-kernel/types';
import { localActivities } from './local-activities';

it('lists what an import needs to recognize an activity, without simulated rides', async () => {
	const summaries = async () => [
		summarizeRecording({ id: 'a', name: 'Morning', sport: 'run', recordedAt: 5 }),
		summarizeRecording({ id: 'b' }),
		summarizeRecording({ id: 'c', simulated: true, recordedAt: 6 })
	];
	expect(await localActivities({ summaries }).list()).toEqual(
		ok([
			{ id: 'a', startedAt: 5, sport: 'run', named: true },
			{ id: 'b', startedAt: null, sport: 'ride', named: false }
		])
	);
});
it('reports a history that cannot be read', async () => {
	const summaries = async () => Promise.reject(new Error('blocked'));
	expect((await localActivities({ summaries }).list()).ok).toBe(false);
});
