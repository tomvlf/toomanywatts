// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { trackProcessor } from './track-processor';

/** Worker double: records posted envelopes and lets the test reply or fail by hand. */
class FakeWorker {
	static instances: FakeWorker[] = [];
	onmessage: ((event: MessageEvent) => void) | null = null;
	onerror: ((event: ErrorEvent) => void) | null = null;
	onmessageerror: ((event: MessageEvent) => void) | null = null;
	terminated = 0;
	posted: { id: number; payload: unknown }[] = [];

	constructor() {
		FakeWorker.instances.push(this);
	}

	postMessage(message: { id: number; payload: unknown }) {
		this.posted.push(message);
	}

	terminate() {
		this.terminated++;
	}

	/** Deliver a worker reply for one request id. */
	reply(id: number, result: unknown) {
		this.onmessage?.(new MessageEvent('message', { data: { id, result } }));
	}

	/** Crash the worker as the runtime would. */
	fail() {
		this.onerror?.(new Event('error') as ErrorEvent);
	}
}

const batch = {
	points: [{ at: 0, lat: 1, lng: 2, elevation: null, accuracy: 5, paused: false, split: false }],
	rollup: { distance: 0, elevationGain: 0, movingTime: 0 }
};

it('correlates replies by request id, even out of order', async () => {
	FakeWorker.instances.length = 0;
	vi.stubGlobal('Worker', FakeWorker);
	try {
		const processor = trackProcessor();
		const first = processor.process({ sport: 'ride', fixes: [] });
		const second = processor.process({ sport: 'ride', fixes: [] });
		const [worker] = FakeWorker.instances;
		expect(worker.posted).toEqual([
			{ id: 0, payload: { sport: 'ride', fixes: [] } },
			{ id: 1, payload: { sport: 'ride', fixes: [] } }
		]);
		// The worker replies in reverse order; each promise still resolves its own batch.
		worker.reply(1, { ok: true, value: batch });
		worker.reply(0, { ok: true, value: batch });
		const firstResult = await first;
		const secondResult = await second;
		expect(firstResult.ok && firstResult.value.points).toHaveLength(1);
		expect(secondResult.ok && secondResult.value.points).toHaveLength(1);
		processor.terminate();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('poisons the processor when the worker crashes', async () => {
	FakeWorker.instances.length = 0;
	vi.stubGlobal('Worker', FakeWorker);
	try {
		const processor = trackProcessor();
		const pending = processor.process({ sport: 'ride', fixes: [] });
		const [worker] = FakeWorker.instances;
		worker.fail();
		expect(await pending).toEqual({ ok: false, error: 'The GPS worker failed. Stop and retry.' });
		// Later batches fail fast without reaching the dead worker.
		expect(await processor.process({ sport: 'ride', fixes: [] })).toEqual({
			ok: false,
			error: 'The GPS worker failed. Stop and retry.'
		});
		expect(worker.posted).toHaveLength(1);
		processor.terminate();
	} finally {
		vi.unstubAllGlobals();
	}
});

it('terminate stops the worker and rejects further batches', async () => {
	FakeWorker.instances.length = 0;
	vi.stubGlobal('Worker', FakeWorker);
	try {
		const processor = trackProcessor();
		processor.terminate();
		const [worker] = FakeWorker.instances;
		expect(worker.terminated).toBe(1);
		expect(await processor.process({ sport: 'ride', fixes: [] })).toEqual({
			ok: false,
			error: 'The GPS worker failed. Stop and retry.'
		});
		expect(worker.posted).toHaveLength(0);

		// A batch still waiting when the worker stops gets an answer too.
		const second = trackProcessor();
		const pending = second.process({ sport: 'ride', fixes: [] });
		second.terminate();
		expect(await pending).toEqual({ ok: false, error: 'GPS recording stopped.' });
	} finally {
		vi.unstubAllGlobals();
	}
});

it('reports a poisoned processor through failed()', async () => {
	FakeWorker.instances.length = 0;
	vi.stubGlobal('Worker', FakeWorker);
	try {
		const processor = trackProcessor();
		expect(processor.failed?.()).toBe(false);
		const pending = processor.process({ sport: 'ride', fixes: [] });
		const [worker] = FakeWorker.instances;
		worker.fail();
		expect(processor.failed?.()).toBe(true);
		expect((await pending).ok).toBe(false);
		expect((await processor.process({ sport: 'ride', fixes: [] })).ok).toBe(false);
		processor.terminate();
	} finally {
		vi.unstubAllGlobals();
	}
});
