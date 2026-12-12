export interface EventMap {
	'pwa:error': string;
}
export class EventBus {
	private target = new EventTarget();
	on<K extends keyof EventMap>(key: K, listener: (data: EventMap[K]) => void) {
		const receive = (event: Event) => listener((event as CustomEvent<EventMap[K]>).detail);
		this.target.addEventListener(key, receive);
		return () => this.target.removeEventListener(key, receive);
	}
	emit<K extends keyof EventMap>(key: K, data: EventMap[K]) {
		this.target.dispatchEvent(new CustomEvent(key, { detail: data }));
	}
}
