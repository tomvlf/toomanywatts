// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the browser to keep the screen on.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { ScreenWakeGateway } from '../../domain/ports';

/** A running request to keep the screen on. */
type Sentinel = Pick<WakeLockSentinel, 'released' | 'release'>;
/** Makes such a request. */
type WakeApi = { request(type: 'screen'): Promise<Sentinel> };
/** The part of the page this file watches. */
type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

/** What went wrong, in words. */
const reason = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/**
 * The Screen Wake Lock API behind the riding port. The browser releases the lock whenever the
 * page is hidden, so the hold takes it again on every return to a visible page, and reports
 * (never throws) when the browser refuses, for example in battery saver.
 */
export function browserScreenWake(
	wakeLock: () => WakeApi | undefined = () => globalThis.navigator?.wakeLock,
	page: () => Page | undefined = () => globalThis.document
): ScreenWakeGateway {
	return {
		/** Keeps the screen on until it is released. */
		async hold(report) {
			const api = wakeLock();
			const doc = page();
			if (!api || !doc) return err('This browser cannot keep the screen on.');
			let sentinel: Sentinel;
			try {
				sentinel = await api.request('screen');
			} catch (cause) {
				return err(`Cannot keep the screen on: ${reason(cause)}`);
			}
			let released = false;
			/** Asks again when the app comes back into view, because the browser lets go in between. */
			const reacquire = async () => {
				if (released || doc.visibilityState !== 'visible' || !sentinel.released) return;
				try {
					const next = await api.request('screen');
					// Released while the request was pending: give the new lock straight back.
					if (released) void next.release().catch(() => {});
					else sentinel = next;
				} catch (cause) {
					report(`Cannot keep the screen on: ${reason(cause)}`);
				}
			};
			/** Called when the app goes out of view or comes back. */
			const onVisibility = () => void reacquire();
			doc.addEventListener('visibilitychange', onVisibility);
			return ok({
				/** Lets the screen go off again. */
				release() {
					if (released) return;
					released = true;
					doc.removeEventListener('visibilitychange', onVisibility);
					if (!sentinel.released) void sentinel.release().catch(() => {});
				}
			});
		}
	};
}
