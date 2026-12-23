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

it('answers timeline and splits requests over the same loaded samples', async () => {
	const posted: ActivityMessage[] = [];
	const port = activityStreamsInWorker(() => fakeWorker(posted));
	const ride = {
		...input,
		samples: [
			{ ...sample(100), at: 0 },
			{ ...sample(300), at: 1000 }
		]
	};
	expect(await port.timeline(ride, 600)).toMatchObject({
		ok: true,
		value: { series: { power: [100, 300], target: [100, 300] }, laps: [{ step: 0 }, { step: 1 }] }
	});
	expect(await port.splits(ride, 60)).toMatchObject({
		ok: true,
		value: [{ from: 0, to: 60, stats: { avgPower: 200 } }]
	});
	expect(posted.map((message) => message.type)).toEqual(['load', 'timeline', 'splits']);
});

it('answers a measured summary in the worker', async () => {
	const port = activityStreamsInWorker(() => fakeWorker([]));
	const ride = {
		...input,
		samples: [
			{ ...sample(100), at: 0 },
			{ ...sample(300), at: 1000 }
		]
	};
	expect(await port.measured(ride, null)).toMatchObject({
		ok: true,
		value: { avgPower: 200, maxPower: 300, zones: null }
	});
});

it('summarizes spans in the worker', async () => {
	const port = activityStreamsInWorker(() => fakeWorker([]));
	const ride = {
		...input,
		samples: [
			{ ...sample(100), at: 0 },
			{ ...sample(300), at: 1000 }
		]
	};
	expect(await port.ranges(ride, [{ from: 1, to: 2 }])).toMatchObject({
		ok: true,
		value: [{ from: 1, to: 2, stats: { avgPower: 300, avgTarget: 300 } }]
	});
});

it('answers best efforts, heart rate zones and land in the worker', async () => {
	const port = activityStreamsInWorker(() => fakeWorker([]));
	const ride = {
		...input,
		samples: [
			{ ...sample(100), at: 0, hr: 120 },
			{ ...sample(300), at: 1000, hr: 160 }
		]
	};
	expect(await port.bests(ride, [1])).toEqual({
		ok: true,
		value: [{ seconds: 1, value: 300, from: 1, to: 2 }]
	});
	expect(
		await port.heartZones(ride, [
			{ low: null, high: 139 },
			{ low: 140, high: null }
		])
	).toEqual({ ok: true, value: [1, 1] });
	const land = await port.land(ride, [
		{ x: -0.5, y: 0, alt: 100 },
		{ x: 0.5, y: 0, alt: 300 }
	]);
	expect(land.ok && land.value?.bands).toHaveLength(8);
});

it('bins power and pairs it with heart rate in the worker', async () => {
	const port = activityStreamsInWorker(() => fakeWorker([]));
	const ride = {
		...input,
		samples: [
			{ ...sample(100), at: 0 },
			{ ...sample(300), at: 1000 }
		]
	};
	const result = await port.distribution(ride, 600);
	expect(result).toMatchObject({ ok: true, value: { width: 25 } });
	expect(result.ok && result.value?.bins.filter((bin) => bin.seconds)).toHaveLength(2);
});
