// SPDX-License-Identifier: Apache-2.0
/// <reference lib="webworker" />
import { precacheAndRoute, matchPrecache, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import {
	MAX_CACHED_TILES,
	TILE_CACHE,
	TILE_REFRESH_MS,
	isCacheableTileUrl
} from './lib/contexts/app-shell/domain/basemap';
declare const self: ServiceWorkerGlobalScope & {
	__WB_MANIFEST: { url: string; revision: string | null }[];
};
const assets = 'tmw-assets-v1';
/** A path naming a file, the welcome page in any language or the container's health check: never an app route. */
const isFile = (url: URL) => /\.[^/]+$|^\/(healthz|welcome)(\/|$)/.test(url.pathname);
const allowed = (url: URL) =>
	url.origin === self.location.origin &&
	/^\/(_app\/immutable\/|icons\/|manifest\.webmanifest$)/.test(url.pathname) &&
	!url.search &&
	/\.(js|css|png|svg|webmanifest)$/.test(url.pathname);
registerRoute(
	({ request, url }) =>
		request.mode === 'navigate' &&
		url.origin === self.location.origin &&
		!url.pathname.startsWith('/api/'),
	async ({ request, url }) => {
		// The installed version answers at once: every file it needs is precached beside it, and
		// on a weak signal the network would only add a blank screen. A new version still waits
		// for the update prompt. Pages with a file of their own (privacy, licenses) keep it.
		const stored =
			(await matchPrecache(url.pathname)) ?? (isFile(url) ? undefined : await matchPrecache('/'));
		if (stored) return stored;
		try {
			return await fetch(request);
		} catch {
			return (await matchPrecache('/')) ?? Response.error();
		}
	}
);
/**
 * Opt-in OpenStreetMap tiles: a viewed tile is served from the device first, so maps work
 * offline. Tiles older than TILE_REFRESH_MS are refetched when online, and the stale copy
 * is still served when offline. Only tiles the page asked for are stored, never prefetched
 * areas (the OSM tile policy forbids bulk downloads). The oldest entries go first above
 * MAX_CACHED_TILES. The page deletes the whole cache on opt-out, and so does the local erase.
 * CORS hides the Date header from scripts, so each cached copy records its own fetch time.
 */
const CACHED_AT = 'x-tmw-cached-at';
/**
 * Counting the tiles means listing them all, too slow to do for each of the dozens that one map
 * asks for. So the oldest go once every so many, and the store may briefly hold that many extra.
 */
const TRIM_EVERY = 50;
/** Tiles stored since this worker started; the first one trims, however often the worker restarts. */
let storedTiles = 0;
registerRoute(
	({ url }) => isCacheableTileUrl(url.href),
	async ({ request, event }) => {
		const cache = await caches.open(TILE_CACHE);
		const cached = await cache.match(request);
		const cachedAt = Number(cached?.headers.get(CACHED_AT));
		if (cached && Date.now() - cachedAt < TILE_REFRESH_MS) return cached;
		try {
			const response = await fetch(request);
			// Store only readable CORS responses: opaque ones carry multi-MB quota padding.
			if (response.ok && response.type === 'cors') {
				const copy = response.clone();
				// Store after answering the page; a failed write only means a later refetch.
				event.waitUntil(
					(async () => {
						const headers = new Headers(copy.headers);
						headers.set(CACHED_AT, String(Date.now()));
						await cache.put(request, new Response(await copy.blob(), { headers }));
						if (storedTiles++ % TRIM_EVERY) return;
						const keys = await cache.keys();
						for (const old of keys.slice(0, Math.max(0, keys.length - MAX_CACHED_TILES)))
							await cache.delete(old);
					})().catch(() => undefined)
				);
			}
			return response;
		} catch (error) {
			if (cached) return cached;
			throw error;
		}
	}
);
/**
 * The pictures of people. They are not installed with the app, because only the man or the woman is
 * ever shown: the page keeps those of the chosen one (src/lib/ui/art/figure-files.ts), and this
 * answers from that store first, so they are there offline.
 */
registerRoute(
	({ url }) =>
		url.origin === self.location.origin &&
		/\/_app\/immutable\/.*\/figure-[^/]+\.webp$/.test(url.pathname) &&
		!url.search,
	async ({ request }) =>
		(await caches.match(request, { cacheName: 'tmw-figures-v1' })) ?? fetch(request)
);
const manifest = self.__WB_MANIFEST;
for (const entry of [...manifest]) {
	if (entry.url === '200.html' || entry.url === 'privacy') {
		// Finalization gives each bootstrap a unique URL so an old worker cannot serve stale JS.
		const url = entry.url === 'privacy' ? '__TMW_BOOTSTRAP_privacy__' : '__TMW_BOOTSTRAP_200__';
		manifest.push({ url, revision: null });
		if (entry.url === '200.html') entry.url = '/';
	}
}
precacheAndRoute(manifest);
cleanupOutdatedCaches();
registerRoute(({ url }) => allowed(url), new CacheFirst({ cacheName: assets }));
registerRoute(
	({ url }) =>
		url.origin === self.location.origin &&
		url.pathname.startsWith('/climbs/') &&
		url.pathname.endsWith('.json.gz') &&
		!url.search,
	new CacheFirst({ cacheName: 'tmw-named-climbs-v1' })
);
self.addEventListener('activate', (event) =>
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys())
				if (key.startsWith('tmw-assets-') && key !== assets) await caches.delete(key);
			// The runtime cache only ever holds build-current assets: drop entries the precache
			// manifest does not know, so old hashed chunks do not accumulate until quota.
			const keep = new Set(
				manifest.map(
					(entry) =>
						new URL(typeof entry === 'string' ? entry : entry.url, self.location.origin).pathname
				)
			);
			const runtime = await caches.open(assets);
			for (const request of await runtime.keys())
				if (!keep.has(new URL(request.url).pathname)) await runtime.delete(request);
			await self.clients.claim();
		})()
	)
);
self.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING')
		event.waitUntil(
			(async () => {
				const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
				// An update never takes over a ride; the asking tab says to close the cockpit.
				if (tabs.some((tab) => new URL(tab.url).pathname.startsWith('/player'))) {
					event.source?.postMessage({ type: 'UPDATE_REFUSED' });
					return;
				}
				await self.skipWaiting();
			})()
		);
	if (event.data?.type === 'CACHE_ASSETS')
		event.waitUntil(
			(async () => {
				try {
					const cache = await caches.open(assets);
					for (const item of event.data.urls) {
						const url = new URL(item, self.location.origin);
						if (allowed(url) && !(await caches.match(url))) await cache.add(url);
					}
				} catch (error) {
					event.source?.postMessage({ type: 'CACHE_ERROR', message: String(error) });
				}
			})()
		);
});
