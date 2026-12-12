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
async function loadWorker() {
	vi.resetModules();
	await import('./track.worker');
}

/** Send one envelope to the worker, mirroring the track-processor gateway. */
function send(id: number, payload: TrackRequest) {
	(
		self as unknown as {
			onmessage: (event: MessageEvent<{ id: number; payload: TrackRequest }>) => void;
		}
	).onmessage(new MessageEvent('message', { data: { id, payload } }));
}

it('uses the transferred sport threshold over successive worker messages', async () => {
	const registry = registerSports({ ...SPORTS.run, id: 'walk', autoPauseSpeed: 0.2 });
	if (!registry.ok) throw Error(registry.error);
	const scope = { postMessage: vi.fn() };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker();
		for (let i = 0; i < 6; i++) {
			send(i, {
				sport: 'walk',
				registry: structuredClone(registry.value),
				fixes: [fix(i)]
			});
		}
		expect(scope.postMessage.mock.calls[4][0]).toMatchObject({
			id: 4,
			result: { value: { points: [{ paused: false }] } }
		});
		expect(scope.postMessage.mock.calls[5][0]).toMatchObject({
			id: 5,
			result: { value: { points: [{ paused: true }] } }
		});
	} finally {
		vi.unstubAllGlobals();
	}
});

it('downsamples bursts to one fix per 900 ms and accumulates the segment rollup', async () => {
	const scope = { postMessage: vi.fn() };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker();
		// A 20 Hz burst inside one second collapses to its first fix.
		send(0, { sport: 'ride', fixes: Array.from({ length: 18 }, (_, i) => fix(i / 20, 5)) });
		expect(scope.postMessage.mock.calls[0][0].result.value.points).toHaveLength(1);
		send(1, { sport: 'ride', fixes: [fix(1, 5)] });
		const batch = scope.postMessage.mock.calls[1][0].result.value;
		expect(batch.points).toHaveLength(1);
		// ~14.8 m travelled between the two admitted fixes, with the full second moving.
		expect(batch.rollup.distance).toBeGreaterThan(10);
		expect(batch.rollup.movingTime).toBe(1000);
	} finally {
		vi.unstubAllGlobals();
	}
});

it('restarts the rollup at a marked teleport split', async () => {
	const scope = { postMessage: vi.fn() };
	vi.stubGlobal('self', scope);
	try {
		await loadWorker();
		send(0, { sport: 'ride', fixes: [fix(0, 5)] });
		// A 500 km jump in one second: violation one, dropped.
		send(1, { sport: 'ride', fixes: [{ ...fix(1, 5), lat: 5.5 }] });
		expect(scope.postMessage.mock.calls[1][0].result.value.points).toHaveLength(0);
		// The next displaced fix re-anchors the segment; the rollup starts over.
		send(2, { sport: 'ride', fixes: [{ ...fix(2, 5), lat: 5.5001 }] });
		const batch = scope.postMessage.mock.calls[2][0].result.value;
		expect(batch.points[0].split).toBe(true);
		expect(batch.rollup.distance).toBe(0);
	} finally {
		vi.unstubAllGlobals();
	}
});
