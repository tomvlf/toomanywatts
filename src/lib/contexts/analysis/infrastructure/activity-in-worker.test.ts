// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import {
	activityHandler,
	NOT_LOADED,
	type ActivityMessage
} from '../domain/activity-streams/protocol';
import { activityStreamsInWorker } from './activity-in-worker';
import type { WorkerLike } from './kept-worker';

const sample = (power: number) => ({
	at: 0,
	power,
	hr: null,
	cadence: null,
	speedMps: null,
	grade: null
});
const input = {
	id: 'ride',
	samples: [sample(100), sample(300)],
	steps: [0, 1],
	targets: [100, 300]
};

/** A worker double running the real protocol, answering asynchronously like a worker does. */
function fakeWorker(posted: ActivityMessage[]): WorkerLike {
	const handle = activityHandler();
	const worker: WorkerLike = {
		onmessage: null,
		onerror: null,
		onmessageerror: null,
		postMessage(message) {
			posted.push(message as ActivityMessage);
			const reply = handle(structuredClone(message) as ActivityMessage);
			if (reply) queueMicrotask(() => worker.onmessage?.({ data: reply } as MessageEvent));
		},
		terminate: vi.fn()
	};
	return worker;
}

it('refuses requests for an activity it does not hold', () => {
	const handle = activityHandler();
	expect(handle({ type: 'laps', id: 'ride', lapSteps: [0] })).toEqual({
		ok: false,
		error: NOT_LOADED
	});
	expect(handle({ type: 'load', input })).toBeUndefined();
	expect(handle({ type: 'laps', id: 'other', lapSteps: [0] })).toEqual({
		ok: false,
		error: NOT_LOADED
	});
	expect(handle({ type: 'laps', id: 'ride', lapSteps: [1] })).toMatchObject({
		ok: true,
		value: [{ seconds: 1, avgPower: 300 }]
	});
});

it('loads the samples once per activity and again after the worker restarted', async () => {
	const posted: ActivityMessage[] = [];
	const workers: WorkerLike[] = [];
	const port = activityStreamsInWorker(() => {
		const worker = fakeWorker(posted);
		workers.push(worker);
		return worker;
	});
	expect(await port.laps(input, [0, 1])).toMatchObject({
		ok: true,
		value: [{ avgPower: 100 }, { avgPower: 300 }]
	});
	expect(await port.laps(input, [1])).toMatchObject({ ok: true, value: [{ avgPower: 300 }] });
	expect(posted.map((message) => message.type)).toEqual(['load', 'laps', 'laps']);
	// A crash ends the worker; the next request starts a new one and loads it again.
	workers[0].onerror?.({ preventDefault() {} } as ErrorEvent);
	expect(await port.laps(input, [0])).toMatchObject({ ok: true, value: [{ avgPower: 100 }] });
	expect(posted.map((message) => message.type)).toEqual(['load', 'laps', 'laps', 'load', 'laps']);
	expect(workers).toHaveLength(2);
});
