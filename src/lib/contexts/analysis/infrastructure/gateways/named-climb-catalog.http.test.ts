// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { httpNamedClimbCatalog } from './named-climb-catalog.http';

const entry = {
	id: 'osm:test',
	name: 'Test climb',
	aliases: [],
	country: 'BE',
	checkpoints: [
		{ lat: 50.77, lng: 3.88 },
		{ lat: 50.78, lng: 3.89 }
	],
	lengthM: 1000,
	source: 'osm' as const,
	licence: 'ODbL-1.0' as const
};

const manifest = {
	format: 1,
	version: 'test',
	count: 1,
	packs: [
		{
			country: 'BE',
			file: 'be.json.gz',
			hash: 'hash',
			bytes: 1,
			count: 1,
			bbox: { south: 50.77, west: 3.88, north: 50.78, east: 3.89 },
			licences: ['ODbL-1.0']
		}
	]
};

describe('named-climb catalog gateway', () => {
	it('loads only intersecting packs and memoizes them', async () => {
		const fetchFile = vi.fn(async (url: string) => {
			if (url === '/climbs/manifest.json') return new Response(JSON.stringify(manifest));
			if (url === '/climbs/be.json.gz') return new Response(JSON.stringify([entry]));
			return new Response('', { status: 404 });
		});
		const catalog = httpNamedClimbCatalog(fetchFile);
		expect(
			await catalog.forTrack({ south: 50.775, west: 3.885, north: 50.79, east: 3.895 })
		).toEqual({ ok: true, value: [entry] });
		expect(await catalog.forTrack({ south: 48, west: 2, north: 48.1, east: 2.1 })).toEqual({
			ok: true,
			value: []
		});
		expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
			'/climbs/manifest.json',
			'/climbs/be.json.gz'
		]);
	});

	it('retries the plain .json pack name when the Android build packed it decompressed', async () => {
		const fetchFile = vi.fn(async (url: string) => {
			if (url === '/climbs/manifest.json') return new Response(JSON.stringify(manifest));
			if (url === '/climbs/be.json') return new Response(JSON.stringify([entry]));
			return new Response('', { status: 404 });
		});
		const catalog = httpNamedClimbCatalog(fetchFile);
		expect(await catalog.list()).toEqual({ ok: true, value: [entry] });
		expect(fetchFile.mock.calls.map(([url]) => url)).toEqual([
			'/climbs/manifest.json',
			'/climbs/be.json.gz',
			'/climbs/be.json'
		]);
	});

	it('distinguishes an unavailable offline catalog and retries', async () => {
		let online = false;
		const catalog = httpNamedClimbCatalog(async (url) => {
			if (!online) throw new TypeError('Failed to fetch');
			if (url === '/climbs/manifest.json') return new Response(JSON.stringify(manifest));
			if (url === '/climbs/be.json.gz') return new Response(JSON.stringify([entry]));
			return new Response('', { status: 404 });
		});
		expect(await catalog.list()).toMatchObject({
			ok: false,
			error: expect.stringContaining('Named-climb catalog unavailable')
		});
		online = true;
		expect((await catalog.list()).ok).toBe(true);
	});

	it('reports invalid, unavailable and oversized catalog responses', async () => {
		const invalidManifest = httpNamedClimbCatalog(async (url) =>
			url.endsWith('manifest.json') ? new Response(JSON.stringify({ format: 2 })) : new Response('')
		);
		expect(await invalidManifest.list()).toMatchObject({
			ok: false,
			error: expect.stringContaining('manifest is invalid')
		});

		const httpError = httpNamedClimbCatalog(async () => new Response('', { status: 503 }));
		expect(await httpError.list()).toMatchObject({
			ok: false,
			error: expect.stringContaining('HTTP 503')
		});

		const oversized = httpNamedClimbCatalog(async (url) => {
			if (url.endsWith('manifest.json')) return new Response(JSON.stringify(manifest));
			return new Response(new Uint8Array(67_108_865), { status: 200 });
		});
		expect(await oversized.list()).toMatchObject({
			ok: false,
			error: expect.stringContaining('too large')
		});
	});

	it('describes the catalog from the manifest alone, without loading any pack', async () => {
		const fetchFile = vi.fn(async (url: string) =>
			url === '/climbs/manifest.json' ? new Response(JSON.stringify(manifest)) : new Response('')
		);
		const catalog = httpNamedClimbCatalog(fetchFile);
		expect(await catalog.describe()).toEqual({
			ok: true,
			value: { version: 'test', count: 1, packs: 1 }
		});
		expect(fetchFile.mock.calls.map(([url]) => url)).toEqual(['/climbs/manifest.json']);
	});

	it('describes an unavailable catalog as the error it is, never as an empty one', async () => {
		const catalog = httpNamedClimbCatalog(async () => {
			throw new TypeError('Failed to fetch');
		});
		expect(await catalog.describe()).toMatchObject({
			ok: false,
			error: expect.stringContaining('Connect once to load it')
		});
	});
});
