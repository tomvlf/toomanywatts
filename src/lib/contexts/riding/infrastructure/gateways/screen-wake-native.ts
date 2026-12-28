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
	setScreenOn(on: boolean): Promise<{ ok: true } | { ok: false; error: { message: string } }>;
}

/** The part of the page this file watches. */
export interface WakePage {
	visibilityState: string;
	addEventListener(type: 'visibilitychange', listener: () => void): void;
	removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export function nativeScreenWake(
	plugin: ScreenOnPlugin,
	page: () => WakePage | undefined = () =>
		typeof document === 'undefined' ? undefined : (document as unknown as WakePage)
): ScreenWakeGateway {
	return {
		async hold(report) {
			const doc = page();
			try {
				const held = await plugin.setScreenOn(true);
				if (!held.ok) return err(`Cannot keep the screen on: ${held.error.message}`);
			} catch (cause) {
				return err(`Cannot keep the screen on: ${String(cause)}`);
			}
			let released = false;
			/** A hidden page can lose the native hold; take it again when visible. */
			const reacquire = async () => {
				if (released || doc?.visibilityState !== 'visible') return;
				try {
					const next = await plugin.setScreenOn(true);
					if (!next.ok) report(`Cannot keep the screen on: ${next.error.message}`);
				} catch (cause) {
					report(`Cannot keep the screen on: ${String(cause)}`);
				}
			};
			doc?.addEventListener('visibilitychange', reacquire);
			return ok({
				release() {
					if (released) return;
					released = true;
					doc?.removeEventListener('visibilitychange', reacquire);
					void plugin.setScreenOn(false).catch(() => {});
				}
			});
		}
	};
}
