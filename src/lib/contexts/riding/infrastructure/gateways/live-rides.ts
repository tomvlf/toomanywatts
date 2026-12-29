// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets the tabs of the app know from each other whether a ride is going on.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { LiveRides } from '../../domain/ports';

/** The two things this file needs from the browser's locks. */
type Locks = Pick<LockManager, 'request' | 'query'>;
/** The names of these locks start with this. */
const prefix = 'tmw:ride:';
/** Tells the other tabs that a ride started here. One per tab: a tab does not hear itself. */
let channel: BroadcastChannel | undefined;
/** The way tabs speak to each other; missing in very old browsers. */
const rideChannel = () =>
	typeof BroadcastChannel === 'undefined'
		? undefined
		: (channel ??= new BroadcastChannel('tmw:ride'));

/**
 * Follow the rides other tabs record; the answer is whether one runs now. Waiting in line for
 * a ride's lock ends exactly when that tab saves, discards or closes, also when it is killed.
 * `settled` resolves once the first lock query has completed: a page that checks on mount must
 * await it, because the query is async and a fresh page load has not heard any broadcast yet.
 */
export function ridesElsewhere(
	locks: () => Locks | undefined = () => globalThis.navigator?.locks,
	messages: () => Pick<BroadcastChannel, 'addEventListener'> | undefined = rideChannel
): { active: () => boolean; settled: Promise<void> } {
	const running = new Set<string>();
	const api = locks();
	if (!api) return { active: () => false, settled: Promise.resolve() };
	/** Watches a ride in another tab until it ends. */
	const follow = (name: unknown) => {
		if (typeof name !== 'string' || !name.startsWith(prefix) || running.has(name)) return;
		running.add(name);
		/** Called when that ride has ended. */
		const over = () => void running.delete(name);
		void api.request(name, { mode: 'shared' }, over).catch(over);
	};
	messages()?.addEventListener('message', ({ data }) => follow(data));
	const settled = api
		.query()
		.then(({ held = [] }) => held.forEach(({ name }) => follow(name)))
		.catch(() => {});
	return { active: () => running.size > 0, settled };
}

/**
 * Each recording tab holds a Web Lock named after its ride. The browser frees a lock when its
 * tab closes or is killed, so a held lock means the ride is still recording somewhere. Every
 * supported browser has Web Locks; without them nothing is claimed and nothing found.
 */
export function browserLiveRides(
	locks: () => Locks | undefined = () => globalThis.navigator?.locks
): LiveRides {
	return {
		/** Notes that a ride runs in this tab, so other tabs can see it. */
		claim(sessionId) {
			const api = locks();
			if (!api) return () => {};
			/** Ends that note; filled in below. */
			let release = () => {};
			const held = new Promise<void>((resolve) => (release = resolve));
			void api
				.request(prefix + sessionId, () => {
					rideChannel()?.postMessage(prefix + sessionId);
					return held;
				})
				.catch(() => {});
			return () => release();
		},
		/** The rides that run now, in any tab. */
		async live() {
			const api = locks();
			if (!api) return ok(new Set<string>());
			try {
				const { held = [] } = await api.query();
				return ok(
					new Set(
						held
							.map(({ name }) => name ?? '')
							.filter((name) => name.startsWith(prefix))
							.map((name) => name.slice(prefix.length))
					)
				);
			} catch (cause) {
				return err(`Cannot tell which rides are still recording: ${String(cause)}`);
			}
		}
	};
}
