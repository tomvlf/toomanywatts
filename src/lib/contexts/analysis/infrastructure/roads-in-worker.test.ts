// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { spotAt } from '../domain/terrain/roads-nearby';
import type { WorkerLike } from './kept-worker';
import { roadSearchInWorker } from './roads-in-worker';

it('hands the tracks to one worker, asks it, and starts anew once closed', async () => {
	const workers: (WorkerLike & { postMessage: ReturnType<typeof vi.fn> })[] = [];
	const search = roadSearchInWorker(() => {
		const worker = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage: vi.fn(),
			terminate: vi.fn()
		};
		workers.push(worker);
		return worker;
	});
	const tracks = [{ id: 'a', sport: 'ride', segments: ['x'] }];
	expect(search.start()).toEqual(ok(true));
	expect(search.start()).toEqual(ok(false));
	expect(search.add(tracks)).toEqual(ok(undefined));
	const spot = spotAt(0.5, 0.5, 0);
	const answer = search.near('ride', spot);
	expect(workers[0].postMessage.mock.calls.map(([message]) => message)).toEqual([
		{ kind: 'roads-add', tracks },
		{ kind: 'roads-near', sport: 'ride', spot }
	]);
	const found = ok([{ id: 'a', sport: 'ride' }]);
	workers[0].onmessage?.(new MessageEvent('message', { data: found }));
	expect(await answer).toEqual(found);
	search.close();
	expect(await search.near('ride', spot)).toEqual(err('The road search failed.'));
	expect(search.start()).toEqual(ok(true));
	expect(workers).toHaveLength(2);
	search.close();
});
