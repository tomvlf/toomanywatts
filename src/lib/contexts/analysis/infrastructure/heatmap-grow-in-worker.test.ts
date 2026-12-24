// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { GrowFrame, GrowReply, GrowRequest } from '../domain/terrain/heatmap-grow';
import { openHeatmapGrowInWorker } from './heatmap-grow-in-worker';

afterEach(() => vi.unstubAllGlobals());

const roads = () => ({
	coords: Int32Array.of(1, 1, 5, 5),
	starts: Uint32Array.of(0),
	fresh: Uint8Array.of(1),
	ends: Uint32Array.of(1),
	pieces: Uint32Array.of(7)
});
const colours = { heat: [[1, 2, 3]], fresh: [4, 5, 6] } as const;
const frame: GrowFrame = {
	left: 0,
	top: 0,
	scale: 1,
	width: 2,
	height: 2,
	density: 1,
	known: 0,
	shown: 1
};

/** A worker double that keeps what it was sent; the test answers. */
function stubWorker() {
	const posted: { message: GrowRequest; transfer: Transferable[] }[] = [];
	const made: FakeWorker[] = [];
	class FakeWorker {
		onmessage: ((event: MessageEvent<GrowReply>) => void) | null = null;
		onerror: ((event: ErrorEvent) => void) | null = null;
		onmessageerror: (() => void) | null = null;
		terminate = vi.fn();
		constructor() {
			made.push(this);
		}
		postMessage(message: GrowRequest, transfer: Transferable[]) {
			posted.push({ message, transfer });
		}
		answer(data: GrowReply) {
			this.onmessage?.(new MessageEvent('message', { data }));
		}
	}
	vi.stubGlobal('Worker', FakeWorker);
	return { posted, made };
}

it('moves the roads to the worker and pairs each answer with its request', async () => {
	const { posted, made } = stubWorker();
	const given = roads();
	const opened = openHeatmapGrowInWorker();
	if (!opened.ok) throw Error(opened.error);
	expect(posted).toEqual([]);
	opened.value.setRoads(given, colours);
	expect(posted[0].message).toMatchObject({ kind: 'roads', colours });
	expect(posted[0].transfer).toEqual([
		given.coords.buffer,
		given.starts.buffer,
		given.fresh.buffer,
		given.ends.buffer
	]);
	const detail = {
		piece: 7,
		coords: Uint16Array.of(1, 1, 5, 5),
		starts: Uint32Array.of(0),
		fresh: Uint8Array.of(1),
		ends: Uint32Array.of(1)
	};
	opened.value.setDetail(detail);
	expect(posted[1].message).toEqual({ kind: 'detail', detail });
	expect(posted[1].transfer).toHaveLength(4);
	const [first, second] = [opened.value.draw(frame), opened.value.draw({ ...frame, shown: 0 })];
	const [a, b] = [{} as ImageBitmap, {} as ImageBitmap];
	made[0].answer({ id: 1, picture: ok(b) });
	made[0].answer({ id: 0, picture: ok(a) });
	expect(await first).toEqual(ok(a));
	expect((await second).ok && (await second)).toEqual(ok(b));
});

it('answers open and later requests with the reason when the worker dies', async () => {
	const { made, posted } = stubWorker();
	const opened = openHeatmapGrowInWorker();
	if (!opened.ok) throw Error(opened.error);
	const open = opened.value.draw(frame);
	made[0].onerror?.({ preventDefault() {}, message: 'out of memory' } as ErrorEvent);
	expect(await open).toEqual(err('out of memory'));
	expect(await opened.value.draw(frame)).toEqual(err('out of memory'));
	opened.value.setRoads(roads(), colours);
	opened.value.setDetail({ piece: 7, ...roads(), coords: Uint16Array.of(1, 1) });
	expect(posted).toHaveLength(1);
	opened.value.close();
	expect(made[0].terminate).toHaveBeenCalledOnce();
});

it('reports a worker that cannot start', () => {
	vi.stubGlobal(
		'Worker',
		class {
			constructor() {
				throw new Error('no workers');
			}
		}
	);
	expect(openHeatmapGrowInWorker()).toEqual(err('Cannot start the map worker: Error: no workers'));
});
