// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { stravaImporter } from './strava';
import type { ImportEntry } from '../../domain/model';
import type { StravaReply } from '../workers/strava.codec.worker';

/** Worker double shape: the ACL only needs the callback slots and the post/terminate pair. */
type FakeCodecWorker = {
	onmessage: ((event: MessageEvent) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: ((event: MessageEvent) => void) | null;
	terminate: () => void;
	postMessage: (message: unknown, transfer?: Transferable[]) => void;
};

/**
 * Scripted worker double: each posted message (the request, then every ack) releases the
 * next group of replies from its own task, like a worker answering after delivery.
 */
function scriptedWorker(...groups: StravaReply[][]) {
	const posted: { message: unknown; transfer?: Transferable[] }[] = [];
	const terminated = { count: 0 };
	const worker: FakeCodecWorker = {
		onmessage: null,
		onerror: null,
		onmessageerror: null,
		terminate: () => {
			terminated.count++;
		},
		postMessage(message, transfer) {
			posted.push({ message, transfer });
			const replies = groups.shift() ?? [];
			queueMicrotask(() => {
				for (const data of replies) worker.onmessage?.(new MessageEvent('message', { data }));
			});
		}
	};
	return { worker, posted, terminated };
}

const entry = (filename: string): ImportEntry => ({
	ok: true,
	activity: {
		filename,
		sport: 'ride',
		startedAt: 0,
		endedAt: 0,
		samples: [],
		segments: [],
		twentyMinuteWatts: null
	}
});
const [a, b, c] = [entry('activities/1.fit.gz'), entry('activities/2.fit.gz'), entry('3.gpx')];

/** A sink recording each batch with its total; storing takes a few turns, like IndexedDB. */
function sink() {
	const taken: [readonly ImportEntry[], number][] = [];
	const onBatch = async (entries: readonly ImportEntry[], total: number) => {
		taken.push([entries, total]);
		await new Promise((resolve) => setTimeout(resolve, 0));
	};
	return { taken, onBatch };
}

it('streams batches through the codec worker, acking each, and terminates it', async () => {
	const { worker, posted, terminated } = scriptedWorker(
		[{ progress: { done: 0, total: 3 } }, { batch: [a, b], total: 3 }],
		[{ progress: { done: 3, total: 3 } }, ok([c])]
	);
	const { taken, onBatch } = sink();
	const progress: unknown[] = [];
	const zip = new Uint8Array(8);
	const result = await stravaImporter(() => worker).archive(zip, onBatch, (p) => progress.push(p));
	expect(result).toEqual(ok(undefined));
	expect(taken).toEqual([
		[[a, b], 3],
		[[c], 3]
	]);
	expect(progress).toEqual([
		{ done: 0, total: 3 },
		{ done: 3, total: 3 }
	]);
	// The request moves the archive into the worker; one ack per batch, none for the end.
	expect(posted[0]).toEqual({ message: { zip }, transfer: [zip.buffer] });
	expect(posted.slice(1).map(({ message }) => message)).toEqual([{ next: true }]);
	expect(terminated.count).toBe(1);
});

it('acks a batch when its storage starts and takes the next only after it is stored', async () => {
	const { worker, posted } = scriptedWorker(
		[{ batch: [a], total: 3 }],
		[{ batch: [b], total: 3 }],
		[ok([c])]
	);
	const log: string[] = [];
	let release: (() => void) | undefined;
	const result = stravaImporter(() => worker).archive(new Uint8Array(8), async (entries) => {
		const name = entries[0].ok ? entries[0].activity.filename : '?';
		log.push(`store ${name} after ${posted.length - 1} acks`);
		if (name === 'activities/1.fit.gz') await new Promise<void>((done) => (release = done));
	});
	await vi.waitFor(() => expect(release).toBeDefined());
	// The worker already decodes the second batch while the first is stored, no further.
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(log).toEqual(['store activities/1.fit.gz after 1 acks']);
	release!();
	expect(await result).toEqual(ok(undefined));
	expect(log).toEqual([
		'store activities/1.fit.gz after 1 acks',
		'store activities/2.fit.gz after 2 acks',
		'store 3.gpx after 2 acks'
	]);
});

it('propagates the worker failure without inventing an activity', async () => {
	const { worker } = scriptedWorker([err('Invalid ZIP: truncated.')]);
	const { taken, onBatch } = sink();
	expect(await stravaImporter(() => worker).archive(new Uint8Array(), onBatch)).toEqual(
		err('Invalid ZIP: truncated.')
	);
	expect(taken).toEqual([]);
});

it('reports a worker that crashes mid-archive after storing the batches it sent', async () => {
	const { worker, terminated } = scriptedWorker([{ batch: [a], total: 2 }]);
	const { taken, onBatch } = sink();
	const result = stravaImporter(() => worker).archive(new Uint8Array(8), async (entries, total) => {
		await onBatch(entries, total);
		worker.onerror?.(new Event('error') as ErrorEvent);
	});
	expect(await result).toEqual(err('The Strava worker failed.'));
	expect(taken).toEqual([[[a], 2]]);
	expect(terminated.count).toBeGreaterThan(0);
});

it('stops instead of stalling when the batch sink breaks its contract', async () => {
	const { worker, terminated } = scriptedWorker([{ batch: [a], total: 2 }], [ok([b])]);
	const result = await stravaImporter(() => worker).archive(new Uint8Array(8), async () => {
		throw new Error('disk full');
	});
	expect(result).toEqual({
		ok: false,
		error: 'Cannot store the imported activities: Error: disk full'
	});
	expect(terminated.count).toBeGreaterThan(0);
});

it('reports a crashed or missing worker instead of hanging', async () => {
	const crashed = scriptedWorker();
	crashed.worker.postMessage = () => {
		queueMicrotask(() => crashed.worker.onerror?.(new Event('error') as ErrorEvent));
	};
	const { onBatch } = sink();
	expect(await stravaImporter(() => crashed.worker).archive(new Uint8Array(), onBatch)).toEqual(
		err('The Strava worker failed.')
	);
	const spawn = vi.fn(() => {
		throw new Error('No workers in this browser.');
	});
	expect(await stravaImporter(spawn).archive(new Uint8Array(), onBatch)).toEqual({
		ok: false,
		error: expect.stringContaining('Cannot start the Strava worker')
	});
});

it('unwraps exactly one entry for a single file and refuses a worker that decodes none', async () => {
	const single = scriptedWorker([ok([a])]);
	expect(await stravaImporter(() => single.worker).file('morning.fit', new Uint8Array(4))).toEqual(
		ok(a)
	);
	// A single file is copied, not transferred: there is no archive to move.
	expect(single.posted[0].transfer).toEqual([]);
	const failed = scriptedWorker([err('Invalid FIT: no data')]);
	expect(await stravaImporter(() => failed.worker).file('broken.fit', new Uint8Array())).toEqual(
		err('Invalid FIT: no data')
	);
	const empty = scriptedWorker([ok([])]);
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
					this.onmessage?.(new MessageEvent('message', { data: ok([a]) as Result<unknown> }))
				);
			}
		}
	);
	try {
		const { taken, onBatch } = sink();
		const result = await stravaImporter().archive(new Uint8Array(4), onBatch);
		expect(posted).toEqual([{ zip: new Uint8Array(4) }]);
		expect(result).toEqual(ok(undefined));
		expect(taken).toEqual([[[a], 0]]);
		expect(terminate).toHaveBeenCalled();
	} finally {
		vi.unstubAllGlobals();
	}
});
