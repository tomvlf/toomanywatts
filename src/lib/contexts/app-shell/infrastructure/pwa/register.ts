// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the app work without internet, and reports when a newer version is ready. The new version
 * never takes over by itself: that could break off a ride.
 */

import type { EventBus } from '$lib/shared-kernel/events';

/** What the shell hears about an update; the layout owns the wording and the button. */
export interface UpdateListener {
	/** A new version is installed and waits. Calling `apply` asks it to take over. */
	waiting(apply: () => void): void;
	/** The waiting version refused to take over because a ride cockpit is open. */
	refused(): void;
	/**
	 * Another tab applied an update: this tab still runs the previous version, whose route
	 * code may be gone from the device.
	 */
	replaced(): void;
}

/**
 * Connect the SPA shell to offline installation and forward failures to the layout.
 * Report an available update without activating it: the layout owns the user action
 * and knows when reloading would interrupt a session.
 */
export async function register(bus: EventBus, updates: UpdateListener) {
	try {
		const sw = navigator.serviceWorker;
		if (!sw) throw Error('Service workers unavailable.');
		// Set only by this tab's own request, and dropped when the update refuses.
		let applying = false;
		/** Offers the new version; it starts only after the athlete agrees. */
		const offer = (worker: ServiceWorker) =>
			updates.waiting(() => {
				applying = true;
				worker.postMessage({ type: 'SKIP_WAITING' });
			});
		// The first install taking control of the page is not an update.
		let controlled = Boolean(sw.controller);
		// Reload once the new worker controls the page, so the shell never restarts under the old one.
		sw.addEventListener('controllerchange', () => {
			if (applying) location.reload();
			else if (controlled) updates.replaced();
			controlled = true;
		});
		sw.addEventListener('message', ({ data }) => {
			if (data?.type === 'CACHE_ERROR') bus.emit('pwa:error', data.message);
			if (data?.type === 'UPDATE_REFUSED') {
				applying = false;
				updates.refused();
			}
		});
		const registration = await sw.register(
			import.meta.env.DEV ? '/dev-sw.js?dev-sw' : '/service-worker.js',
			{ type: 'module' }
		);
		// Cover both an update found during a previous visit and one installed during this visit.
		if (registration.waiting) offer(registration.waiting);
		registration.addEventListener('updatefound', () => {
			const worker = registration.installing;
			worker?.addEventListener('statechange', () => {
				// Without a controller this is first install, not an upgrade to offer.
				if (worker.state === 'installed' && sw.controller) offer(worker);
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
