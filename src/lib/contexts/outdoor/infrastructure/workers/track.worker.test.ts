// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { registerSports, SPORTS } from '$lib/shared-kernel/sports';
import type { TrackRequest } from '../../domain/tracking';

it('uses the transferred sport threshold over successive worker messages', async () => {
	const registry = registerSports({ ...SPORTS.run, id: 'walk', autoPauseSpeed: 0.2 });
	if (!registry.ok) throw Error(registry.error);
	const scope = { postMessage: vi.fn(), onmessage: (_event: MessageEvent<TrackRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await import('./track.worker');
		for (let i = 0; i < 6; i++) {
			const data = {
				sport: 'walk',
				registry: structuredClone(registry.value),
				fixes: [{ at: i * 1000, lat: 1, lng: 1, elevation: null, accuracy: 5, speedMps: 0.1 }]
			};
			scope.onmessage(new MessageEvent('message', { data }));
		}
		expect(scope.postMessage.mock.calls[4][0]).toMatchObject({ value: [{ paused: false }] });
		expect(scope.postMessage.mock.calls[5][0]).toMatchObject({ value: [{ paused: true }] });
	} finally {
		vi.unstubAllGlobals();
	}
});
