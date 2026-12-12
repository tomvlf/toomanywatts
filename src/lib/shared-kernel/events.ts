// SPDX-License-Identifier: Apache-2.0
/** Contexts extend this interface locally so publishers and subscribers agree on payloads. */
export interface EventMap {
	'pwa:error': string;
}
export class EventBus {
	// Each application (or isolated test) owns its listeners; messages never leave this process.
	private target = new EventTarget();
	/** Subscribe to the typed payload. Keep the returned disposer for the owner's teardown. */
	on<K extends keyof EventMap>(key: K, listener: (data: EventMap[K]) => void) {
		// Removal needs the exact wrapper registered here, not the caller's original function.
		const receive = (event: Event) => listener((event as CustomEvent<EventMap[K]>).detail);
		this.target.addEventListener(key, receive);
		return () => this.target.removeEventListener(key, receive);
	}
	/** Notify current listeners synchronously. This neither persists nor awaits their async work. */
	emit<K extends keyof EventMap>(key: K, data: EventMap[K]) {
		this.target.dispatchEvent(new CustomEvent(key, { detail: data }));
	}
}
