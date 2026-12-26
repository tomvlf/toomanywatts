// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app's message board: one part announces that something happened ("a ride was saved") and
 * other parts react, without knowing each other.
 */

/** Contexts extend this interface locally so publishers and subscribers agree on payloads. */
export interface EventMap {
	/** The installed app could not update or start its offline copy; the text says why. */
	'pwa:error': string;
}
/**
 * How contexts react to each other without importing each other. A context declares its
 * events by extending EventMap in its `domain/events.ts`. `composition.ts` creates the one
 * bus the app shares, hands it to the use cases that publish, and wires the cross-context
 * reactions (a saved ride starts analysis, a ride pauses background work). Tests create their
 * own bus. Payloads carry IDs, not copies of training data. Delivery is synchronous and in
 * memory only: nothing is queued, stored or sent off the device.
 */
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
