import type { EventBus } from '$lib/shared-kernel/events';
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
		if (registration.waiting) waiting(registration.waiting);
		registration.addEventListener('updatefound', () => {
			const worker = registration.installing;
			worker?.addEventListener('statechange', () => {
				if (worker.state === 'installed' && sw.controller) waiting(worker);
				if (worker.state === 'redundant' && !registration.active)
					bus.emit('pwa:error', 'Offline installation failed.');
			});
		});
		const ready = await sw.ready;
		ready.active?.postMessage({
			type: 'CACHE_ASSETS',
			urls: performance.getEntriesByType('resource').map((entry) => entry.name)
		});
	} catch (error) {
		bus.emit('pwa:error', String(error));
	}
}
