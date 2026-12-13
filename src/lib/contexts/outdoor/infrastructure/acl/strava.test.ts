// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { stravaImporter } from './strava';
import type { ImportEntry } from '../../domain/model';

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

const activity: ImportEntry = {
	ok: true,
	activity: {
		filename: 'activities/1.fit.gz',
		sport: 'ride',
		startedAt: 0,
		endedAt: 0,
		samples: [],
		segments: []
	}
};

it('resolves decoded entries through the codec worker and terminates it', async () => {
	const { worker, terminated } = fakeWorker(() => ok([activity]));
	const importer = stravaImporter(() => worker);
	const result = await importer.archive(new Uint8Array(8));
	expect(result).toEqual({ ok: true, value: [activity] });
	expect(terminated.count).toBe(1);
});

it('propagates the worker failure without inventing an activity', async () => {
	const { worker } = fakeWorker(() => err('Invalid ZIP: truncated.'));
	const importer = stravaImporter(() => worker);
	const result = await importer.archive(new Uint8Array());
	expect(result).toEqual(err('Invalid ZIP: truncated.'));
});

it('reports a crashed or missing worker instead of hanging', async () => {
	const crashed = fakeWorker(() => ok([activity]));
	crashed.worker.postMessage = () => {
		queueMicrotask(() => crashed.worker.onerror?.(new Event('error') as ErrorEvent));
	};
	expect(await stravaImporter(() => crashed.worker).archive(new Uint8Array())).toEqual(
		err('The Strava worker failed.')
	);
	const spawn = vi.fn(() => {
		throw new Error('No workers in this browser.');
	});
	expect(await stravaImporter(spawn).archive(new Uint8Array())).toEqual({
		ok: false,
		error: expect.stringContaining('Cannot start the Strava worker')
	});
});

it('unwraps exactly one entry for a single file and refuses a worker that decodes none', async () => {
	const { worker } = fakeWorker(() => ok([activity]));
	const importer = stravaImporter(() => worker);
	const result = await importer.file('morning.fit', new Uint8Array(4));
	expect(result).toEqual(ok(activity));
	const failed = fakeWorker(() => err('Invalid FIT: no data'));
	expect(await stravaImporter(() => failed.worker).file('broken.fit', new Uint8Array())).toEqual(
		err('Invalid FIT: no data')
	);
	const empty = fakeWorker(() => ok([]));
	expect(await stravaImporter(() => empty.worker).file('morning.fit', new Uint8Array())).toEqual(
		err('The Strava worker returned no activity.')
	);
});

it('spawns the real codec worker when the composition root binds the port', async () => {
	const terminate = vi.fn();
	const posted: unknown[] = [];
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
					this.onmessage?.(new MessageEvent('message', { data: ok([activity]) }))
				);
			}
		}
	);
	try {
		const result = await stravaImporter().archive(new Uint8Array(4));
		expect(posted).toEqual([{ zip: new Uint8Array(4) }]);
		expect(result).toEqual({ ok: true, value: [activity] });
		expect(terminate).toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('passes decode progress through and resolves only on the final result', async () => {
	const terminated = { count: 0 };
	const worker: FakeCodecWorker = {
		onmessage: null,
		onerror: null,
		onmessageerror: null,
		terminate: () => {
			terminated.count++;
		},
		postMessage() {
			queueMicrotask(() => {
				for (const data of [
					{ progress: { done: 0, total: 2 } },
					{ progress: { done: 2, total: 2 } },
					ok([activity, activity])
				]) {
					expect(terminated.count).toBe(0);
					worker.onmessage?.(new MessageEvent('message', { data }));
				}
			});
		}
	};
	const seen: unknown[] = [];
	const result = await stravaImporter(() => worker).archive(new Uint8Array(8), (progress) =>
		seen.push(progress)
	);
	expect(seen).toEqual([
		{ done: 0, total: 2 },
		{ done: 2, total: 2 }
	]);
	expect(result).toEqual(ok([activity, activity]));
	expect(terminated.count).toBe(1);
});

it('decodes an archive without a progress listener', async () => {
	const { worker } = fakeWorker(() => ok([activity]));
	worker.postMessage = () =>
		queueMicrotask(() => {
			worker.onmessage?.(
				new MessageEvent('message', { data: { progress: { done: 1, total: 1 } } })
			);
			worker.onmessage?.(new MessageEvent('message', { data: ok([activity]) }));
		});
	expect(await stravaImporter(() => worker).archive(new Uint8Array(8))).toEqual(ok([activity]));
});
