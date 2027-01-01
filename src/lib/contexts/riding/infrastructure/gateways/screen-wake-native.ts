// SPDX-License-Identifier: Apache-2.0
/**
 * @file The screen wake lock on the native shell. The ride recorder plugin owns the
 * native hold; this adapter keeps the browser gateway's opt-in semantics: a refusal is
 * reported, never stops the ride, and the hold is taken again when the page is visible.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { ScreenWakeGateway } from '../../domain/ports';

/** The part of the ride recorder plugin the wake lock needs (structural, no import). */
export interface ScreenOnPlugin {
	/** Keep (or release) the screen on. */
	setScreenOn(options: { on: boolean }): Promise<{ ok: true } | { ok: false; error: { message: string } }>;
}

/** The part of the page this file watches. */
export interface WakePage {
	/** Current visibility; the hold is retaken only when visible. */
	visibilityState: string;
	/** Listen for the page becoming visible again. */
	addEventListener(type: 'visibilitychange', listener: () => void): void;
	/** Stop listening when the hold is released. */
	removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

/** The screen wake lock on the native shell, through the recorder plugin. */
export function nativeScreenWake(
	plugin: ScreenOnPlugin,
	page: () => WakePage | undefined = () =>
		typeof document === 'undefined' ? undefined : (document as unknown as WakePage)
): ScreenWakeGateway {
	return {
		/** Take the native screen-on hold; a refusal is reported, never stops the ride. */
		async hold(report) {
			const doc = page();
			try {
				const held = await plugin.setScreenOn({ on: true });
				if (!held.ok) return err(`Cannot keep the screen on: ${held.error.message}`);
			} catch (cause) {
				return err(`Cannot keep the screen on: ${String(cause)}`);
			}
			let released = false;
			/** A hidden page can lose the native hold; take it again when visible. */
			const reacquire = async () => {
				if (released || doc?.visibilityState !== 'visible') return;
				try {
					const next = await plugin.setScreenOn({ on: true });
					if (!next.ok) report(`Cannot keep the screen on: ${next.error.message}`);
				} catch (cause) {
					report(`Cannot keep the screen on: ${String(cause)}`);
				}
			};
			doc?.addEventListener('visibilitychange', reacquire);
			return ok({
				/** Let the screen go off again; idempotent. */
				release() {
					if (released) return;
					released = true;
					doc?.removeEventListener('visibilitychange', reacquire);
					void plugin.setScreenOn({ on: false }).catch(() => {});
				}
			});
		}
	};
}
