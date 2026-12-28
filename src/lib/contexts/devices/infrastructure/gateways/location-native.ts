// SPDX-License-Identifier: Apache-2.0
/**
 * @file The outdoor LocationGateway on the native ride recorder. The Java foreground
 * service owns GPS while the screen is off; this adapter only translates between the
 * plugin contract and the port, sharing the web gateway's ride clock so both platforms
 * throttle and timestamp fixes exactly the same way.
 */

import type {
	FixResult,
	GeoFix,
	LocationFailureReason,
	LocationGateway
} from '../../../outdoor/domain/ports';
import { fixClock } from '$lib/shared-kernel/fix-clock';
import { err, ok } from '$lib/shared-kernel/types';
import type { RecorderFix, RideRecorderPlugin } from './recorder-plugin';

/** The outdoor LocationGateway on the native ride recorder plugin. */
export function nativeLocationGateway(
	plugin: RideRecorderPlugin,
	now: () => number = () => Date.now()
): LocationGateway {
	const clock = fixClock(now);
	let watching = false;
	/**
	 * Device-timestamp watermark for draining the service buffer, 0 meaning "from the
	 * beginning" (epoch milliseconds are always positive, so this survives the bridge's
	 * JSON). It survives stop/start inside one gateway instance, so a pause never
	 * re-delivers old fixes; live fixes are never watermark-filtered, only the ride
	 * clock throttles them.
	 */
	let lastDeviceAt = 0;
	let removeListener: (() => void) | undefined;

	/** Deliver one native fix through the shared ride clock. */
	const deliver = (onFix: (fix: FixResult) => void, fix: RecorderFix) => {
		const at = clock.rideTime(fix.at);
		if (at === null) return;
		if (fix.at > lastDeviceAt) lastDeviceAt = fix.at;
		const value: GeoFix = {
			at,
			lat: fix.lat,
			lng: fix.lng,
			accuracy: fix.accuracy,
			elevation: fix.elevation,
			speedMps: fix.speedMps
		};
		onFix({ ok: true, value });
	};

	/** Report an asynchronous failure through the callback, as later web errors do. */
	const fail = (onFix: (fix: FixResult) => void, reason: LocationFailureReason, message: string) => {
		watching = false;
		onFix({ ok: false, error: message, reason });
	};

	return {
		/** Request one low-power fix through the plugin, without starting a recording. */
		async locate() {
			try {
				const found = await plugin.locate();
				return found.ok ? ok(found.value) : err(found.error.message);
			} catch (cause) {
				return err(`Cannot locate: ${String(cause)}`);
			}
		},
		/** Start recording; asynchronous startup results arrive through the callback. */
		start(onFix, options) {
			if (watching) return err('Location is already running.');
			watching = true;
			// The plugin is async; startup results arrive through the callback, while the
			// direct failures (already running) return here like the web gateway's do.
			void (async () => {
				const started = await plugin.start({
					highAccuracy: options?.highAccuracy === true
				});
				if (!watching) return;
				if (!started.ok) return fail(onFix, started.error.reason, started.error.message);
				const handle = await plugin.addListener('fix', (batch) => {
					if (!watching) return;
					for (const fix of batch.fixes) deliver(onFix, fix);
				});
				if (!watching) return void handle.remove();
				removeListener = () => void handle.remove();
				// Flush whatever the service buffered while the web view was paused.
				const buffered = await plugin.drain(lastDeviceAt);
				if (!watching) return;
				for (const fix of buffered.fixes) deliver(onFix, fix);
			})().catch((cause) => {
				if (watching) fail(onFix, 'unavailable', String(cause));
			});
			return ok(undefined);
		},
		/** Stop recording; no callback may run after stop returns. */
		stop() {
			if (!watching) return;
			// No callback may run after stop returns: every delivery checks `watching`.
			watching = false;
			removeListener?.();
			removeListener = undefined;
			void plugin.stop().catch(() => {});
		}
	};
}
