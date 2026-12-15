// SPDX-License-Identifier: Apache-2.0
import { err, ok } from '$lib/shared-kernel/types';
import type { LiveRides } from '../../domain/ports';

type Locks = Pick<LockManager, 'request' | 'query'>;
const prefix = 'tmw:ride:';

/**
 * Each recording tab holds a Web Lock named after its ride. The browser frees a lock when its
 * tab closes or is killed, so a held lock means the ride is still recording somewhere. Every
 * supported browser has Web Locks; without them nothing is claimed and nothing found.
 */
export function browserLiveRides(
	locks: () => Locks | undefined = () => globalThis.navigator?.locks
): LiveRides {
	return {
		claim(sessionId) {
			const api = locks();
			if (!api) return () => {};
			let release = () => {};
			const held = new Promise<void>((resolve) => (release = resolve));
			void api.request(prefix + sessionId, () => held).catch(() => {});
			return () => release();
		},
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
