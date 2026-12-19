// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { importGpx, routeImporter } from './gpx';

/** Worker double shape: the ACL only needs the callback slots and the post/terminate pair. */
type FakeCodecWorker = {
	onmessage: ((event: MessageEvent) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: ((event: MessageEvent) => void) | null;
	terminate: () => void;
	postMessage: (request: unknown) => void;
};

/** Minimal worker double: replies to the posted request and records its own termination. */
function fakeWorker(
	reply: (request: unknown) => { ok: true; value: unknown } | { ok: false; error: string }
) {
	const terminated = { count: 0 };
	const worker: FakeCodecWorker = {
		onmessage: null,
		onerror: null,
		onmessageerror: null,
		terminate: () => {
			terminated.count++;
		},
		postMessage(request: unknown) {
			// A worker always replies from its own task; let the ACL's handler run after delivery.
			queueMicrotask(() => {
				const result = reply(request);
				worker.onmessage?.(new MessageEvent('message', { data: result }));
			});
		}
	};
	return { worker, terminated };
}

it('resolves the parsed draft through the codec worker and terminates it', async () => {
	const { worker, terminated } = fakeWorker(() =>
		ok({ name: 'Loop', sport: 'ride', segments: [[{ lat: 1, lng: 2, alt: null, time: null }]] })
	);
	const result = await importGpx({ xml: '<gpx/>' }, () => worker);
	expect(result).toEqual({
		ok: true,
		value: { name: 'Loop', sport: 'ride', segments: [[{ lat: 1, lng: 2, alt: null, time: null }]] }
	});
	expect(terminated.count).toBe(1);
});

it('keeps sensor readings out of an imported route', async () => {
	const { worker } = fakeWorker(() =>
		ok({
			name: null,
			sport: 'ride',
			segments: [[{ lat: 1, lng: 2, alt: 3, time: 4, hr: 140, cadence: 90, power: 250 }]]
		})
	);
	const result = await importGpx({ xml: '<gpx/>' }, () => worker);
	expect(result.ok && result.value.segments).toStrictEqual([[{ lat: 1, lng: 2, alt: 3, time: 4 }]]);
});

it('propagates the worker failure without inventing a path', async () => {
	const { worker } = fakeWorker(() => err('GPX must contain exactly one track or route.'));
	const result = await importGpx({ xml: 'corrupt' }, () => worker);
	expect(result).toEqual(err('GPX must contain exactly one track or route.'));
});

it('reports a crashed worker instead of hanging', async () => {
	const { worker } = fakeWorker(() => ok({ name: null, sport: null, segments: [] }));
	worker.postMessage = () => {
		queueMicrotask(() => worker.onerror?.(new Event('error') as ErrorEvent));
	};
	expect(await importGpx({ xml: 'x' }, () => worker)).toEqual(err('The GPX worker failed.'));
});

it('reports a spawn failure instead of hanging', async () => {
	const failingSpawn = () => {
		throw new Error('no workers');
	};
	expect(await importGpx({ xml: 'x' }, failingSpawn)).toEqual(
		err('Cannot start the GPX worker: Error: no workers')
	);
});

it('spawns the real codec worker when no double is injected', async () => {
	const posted: unknown[] = [];
	const terminate = vi.fn();
	vi.stubGlobal(
		'Worker',
		class {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: ((event: MessageEvent) => void) | null = null;
			terminate() {
				terminate();
			}
			postMessage(request: unknown) {
				posted.push(request);
				queueMicrotask(() =>
					this.onmessage?.(
						new MessageEvent('message', { data: err('The archive contains no GPX file.') })
					)
				);
			}
		}
	);
	try {
		const result = await importGpx({ xml: '<gpx/>' });
		expect(posted).toEqual([{ xml: '<gpx/>' }]);
		expect(result.ok).toBe(false);
		expect(terminate).toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('binds the one-shot import to the RouteImporter port for the composition root', async () => {
	const posted: unknown[] = [];
	const terminate = vi.fn();
	vi.stubGlobal(
		'Worker',
		class {
			onmessage: ((event: MessageEvent) => void) | null = null;
			onerror: ((event: ErrorEvent) => void) | null = null;
			onmessageerror: ((event: MessageEvent) => void) | null = null;
			terminate() {
				terminate();
			}
			postMessage(request: unknown) {
				posted.push(request);
				queueMicrotask(() =>
					this.onmessage?.(
						new MessageEvent('message', {
							data: ok({
								name: 'Loop',
								sport: 'ride',
								segments: [[{ lat: 1, lng: 2, alt: null, time: null }]]
							})
						})
					)
				);
			}
		}
	);
	try {
		const result = await routeImporter().import({ xml: '<gpx/>' });
		expect(posted).toEqual([{ xml: '<gpx/>' }]);
		expect(result).toEqual({
			ok: true,
			value: {
				name: 'Loop',
				sport: 'ride',
				segments: [[{ lat: 1, lng: 2, alt: null, time: null }]]
			}
		});
		expect(terminate).toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});
