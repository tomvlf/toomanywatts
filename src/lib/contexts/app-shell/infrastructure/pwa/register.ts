// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
/**
 * Connect the SPA shell to offline installation and forward failures to the layout.
 * Report an available update without activating it: the layout owns the user action
 * and knows when reloading would interrupt a session.
 */
export async function register(bus: EventBus, waiting: (worker: ServiceWorker) => void) {
	try {
		const sw = navigator.serviceWorker;
		if (!sw) throw Error('Service workers unavailable.');
		sw.addEventListener('message', ({ data }) => {
			if (data?.type === 'CACHE_ERROR') bus.emit('pwa:error', data.message);
		});
		const registration = await sw.register(
			import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/service-worker.js',
			{ type: 'module' }
		);
		// Cover both an update found during a previous visit and one installed during this visit.
		if (registration.waiting) waiting(registration.waiting);
		registration.addEventListener('updatefound', () => {
			const worker = registration.installing;
			worker?.addEventListener('statechange', () => {
				// Without a controller this is first install, not an upgrade to offer.
				if (worker.state === 'installed' && sw.controller) waiting(worker);
				if (worker.state === 'redundant' && !registration.active)
					bus.emit('pwa:error', 'Offline installation failed.');
			});
		});
		// Only the active worker can handle the resource list from the initial page load.
		const ready = await sw.ready;
		ready.active?.postMessage({
			type: 'CACHE_ASSETS',
			urls: performance.getEntriesByType('resource').map((entry) => entry.name)
		});
	} catch (error) {
		bus.emit('pwa:error', String(error));
	}
}
