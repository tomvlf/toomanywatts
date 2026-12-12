// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { registerSports, SPORTS } from '$lib/shared-kernel/sports';
import type { TrackRequest } from '../../domain/tracking';

const fix = (second: number, speedMps: number | null = 0.1) => ({
	at: second * 1000,
	lat: 1,
	lng: 1 + second / 10000,
	elevation: null,
	accuracy: 5,
	speedMps
});

/** Fresh module state per test: the worker retains batch, downsample and rollup state. */
async function loadWorker(scope: {
	postMessage: ReturnType<typeof vi.fn>;
	onmessage: (event: MessageEvent<TrackRequest>) => void;
}) {
	vi.resetModules();
	await import('./track.worker');
}

it('uses the transferred sport threshold over successive worker messages', async () => {
	const registry = registerSports({ ...SPORTS.run, id: 'walk', autoPauseSpeed: 0.2 });
	if (!registry.ok) throw Error(registry.error);
	const scope = { postMessage: vi.fn(), onmessage: (_event: MessageEvent<TrackRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker(scope);
		for (let i = 0; i < 6; i++) {
			const data = {
				sport: 'walk',
				registry: structuredClone(registry.value),
				fixes: [fix(i)]
			};
			scope.onmessage(new MessageEvent('message', { data }));
		}
		expect(scope.postMessage.mock.calls[4][0]).toMatchObject({
			value: { points: [{ paused: false }] }
		});
		expect(scope.postMessage.mock.calls[5][0]).toMatchObject({
			value: { points: [{ paused: true }] }
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('downsamples bursts to one fix per 900 ms and accumulates the segment rollup', async () => {
	const scope = { postMessage: vi.fn(), onmessage: (_event: MessageEvent<TrackRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker(scope);
		// A 20 Hz burst inside one second collapses to its first fix.
		scope.onmessage(
			new MessageEvent('message', {
				data: { sport: 'ride', fixes: Array.from({ length: 18 }, (_, i) => fix(i / 20, 5)) }
			})
		);
		expect(scope.postMessage.mock.calls[0][0].value.points).toHaveLength(1);
		scope.onmessage(new MessageEvent('message', { data: { sport: 'ride', fixes: [fix(1, 5)] } }));
		const batch = scope.postMessage.mock.calls[1][0].value;
		expect(batch.points).toHaveLength(1);
		// ~14.8 m travelled between the two admitted fixes, with the full second moving.
		expect(batch.rollup.distance).toBeGreaterThan(10);
		expect(batch.rollup.movingTime).toBe(1000);
	} finally {
		vi.unstubAllGlobals();
	}
});

it('restarts the rollup at a marked teleport split', async () => {
	const scope = { postMessage: vi.fn(), onmessage: (_event: MessageEvent<TrackRequest>) => {} };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker(scope);
		scope.onmessage(new MessageEvent('message', { data: { sport: 'ride', fixes: [fix(0, 5)] } }));
		// A 500 km jump in one second: violation one, dropped.
		scope.onmessage(
			new MessageEvent('message', { data: { sport: 'ride', fixes: [{ ...fix(1, 5), lat: 5.5 }] } })
		);
		expect(scope.postMessage.mock.calls[1][0].value.points).toHaveLength(0);
		// The next displaced fix re-anchors the segment; the rollup starts over.
		scope.onmessage(
			new MessageEvent('message', {
				data: { sport: 'ride', fixes: [{ ...fix(2, 5), lat: 5.5001 }] }
			})
		);
		const batch = scope.postMessage.mock.calls[2][0].value;
		expect(batch.points[0].split).toBe(true);
		expect(batch.rollup.distance).toBe(0);
	} finally {
		vi.unstubAllGlobals();
	}
});
