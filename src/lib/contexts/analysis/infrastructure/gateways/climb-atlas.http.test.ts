// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { WorkerLike } from '../kept-worker';
import { httpClimbAtlas } from './climb-atlas.http';

/** A worker that answers every message with the same result. */
const answering = (reply: unknown) => {
	const posted: unknown[] = [];
	const spawn = (): WorkerLike => {
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				posted.push(message);
				queueMicrotask(() => worker.onmessage?.(new MessageEvent('message', { data: reply })));
			},
			terminate: () => undefined
		};
		return worker;
	};
	return { posted, spawn };
};
const manifest = { map: 'map-0123abcd.json.gz', ground: 'ground-0123abcd.json.gz' };

it('reads the file the manifest names once, and hands its bytes to the worker', async () => {
	const { posted, spawn } = answering(ok([]));
	const fetchFile = vi.fn(async (url: string) =>
		url.endsWith('manifest.json') ? Response.json(manifest) : new Response('packed')
	);
	const atlas = httpClimbAtlas(fetchFile, spawn);
	expect(await Promise.all([atlas.climbs(), atlas.climbs()])).toEqual([ok([]), ok([])]);
	expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
		'/climbs/manifest.json',
		'/climbs/map-0123abcd.json.gz'
	]);
	expect(posted).toMatchObject([{ kind: 'climbs' }]);
	await atlas.ground();
	expect(fetchFile).toHaveBeenLastCalledWith('/climbs/ground-0123abcd.json.gz');
});

it('retries the plain .json file name when the Android build packed it decompressed', async () => {
	const { posted, spawn } = answering(ok([]));
	const fetchFile = vi.fn(async (url: string) => {
		if (url.endsWith('manifest.json')) return Response.json(manifest);
		if (url.endsWith('.json')) return new Response('plain');
		return new Response('', { status: 404 });
	});
	const atlas = httpClimbAtlas(fetchFile, spawn);
	expect(await atlas.climbs()).toEqual(ok([]));
	expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
		'/climbs/manifest.json',
		'/climbs/map-0123abcd.json.gz',
		'/climbs/map-0123abcd.json'
	]);
	expect(posted).toMatchObject([{ kind: 'climbs' }]);
});

it('refuses an older manifest or another address, and tries again after a failure', async () => {
	const { spawn } = answering(ok([]));
	let answer: () => Response = () => Response.json({ packs: [] });
	const atlas = httpClimbAtlas(
		async (url) => (url.endsWith('manifest.json') ? answer() : new Response('packed')),
		spawn
	);
	expect(await atlas.climbs()).toEqual(err('The climb catalog names no map.'));
	answer = () => Response.json({ map: 'https://example.com/map-0123abcd.json.gz' });
	expect(await atlas.climbs()).toEqual(err('The climb catalog names no map.'));
	answer = () => new Response('', { status: 404 });
	expect(await atlas.climbs()).toEqual(err('The climb catalog is unavailable (HTTP 404).'));
	answer = () => Response.json(manifest);
	expect(await atlas.climbs()).toEqual(ok([]));
});

afterEach(() => vi.unstubAllGlobals());

it('drops the files a newer one replaced, and nothing else', async () => {
	const kept = new Set([
		'/climbs/map-00000000.json.gz',
		'/climbs/ground-0123abcd.json.gz',
		'/x.gz'
	]);
	vi.stubGlobal('caches', {
		open: async () => ({
			keys: async () => [...kept].map((path) => ({ url: `https://app.test${path}` })),
			delete: async ({ url }: { url: string }) => kept.delete(new URL(url).pathname)
		})
	});
	const { spawn } = answering(ok([]));
	const atlas = httpClimbAtlas(
		async (url) => (url.endsWith('manifest.json') ? Response.json(manifest) : new Response('x')),
		spawn
	);
	await atlas.climbs();
	expect([...kept]).toEqual(['/climbs/ground-0123abcd.json.gz', '/x.gz']);
});

it('says so when no worker can start', async () => {
	const atlas = httpClimbAtlas(
		async (url) => (url.endsWith('manifest.json') ? Response.json(manifest) : new Response('x')),
		() => {
			throw Error('blocked');
		}
	);
	expect((await atlas.climbs()).ok).toBe(false);
});
