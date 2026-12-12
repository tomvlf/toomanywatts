// SPDX-License-Identifier: Apache-2.0
/// <reference lib="webworker" />
import { precacheAndRoute, matchPrecache, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
declare const self: ServiceWorkerGlobalScope & {
	__WB_MANIFEST: { url: string; revision: string | null }[];
};
const assets = 'tmw-assets-v1';
const allowed = (url: URL) =>
	url.origin === self.location.origin &&
	/^\/(_app\/immutable\/|icons\/|manifest\.webmanifest$)/.test(
		url.pathname
	) &&
	!url.search &&
	/\.(js|css|png|svg|webmanifest)$/.test(url.pathname);
registerRoute(
	({ request, url }) =>
		request.mode === 'navigate' &&
		url.origin === self.location.origin &&
		!url.pathname.startsWith('/api/'),
	async ({ request }) => {
		try {
			return await fetch(request);
		} catch {
			return (await matchPrecache('/')) ?? Response.error();
		}
	}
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
self.addEventListener('activate', (event) =>
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys())
				if (key.startsWith('tmw-assets-') && key !== assets) await caches.delete(key);
			await self.clients.claim();
		})()
	)
);
self.addEventListener('message', (event) => {
	if (event.data?.type === 'SKIP_WAITING')
		event.waitUntil(
			(async () => {
				const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
				if (tabs.some((tab) => new URL(tab.url).pathname.startsWith('/player'))) {
					event.source?.postMessage({
						type: 'CACHE_ERROR',
						message: 'Close the ride cockpit before updating.'
					});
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
