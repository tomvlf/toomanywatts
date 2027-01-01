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
	/** Counts the starts, so that a late answer to an earlier one is left alone. */
	let session = 0;
	/**
	 * The device time of the last fix that was delivered; 0 means "from the beginning". It survives
	 * stop and start inside one gateway instance, so a pause never brings old fixes again.
	 */
	let lastDeviceAt = 0;
	/** The listeners to remove on stop. */
	let handles: { remove(): void }[] = [];

	/** Deliver one native fix through the shared ride clock. */
	const deliver = (onFix: (fix: FixResult) => void, fix: RecorderFix) => {
		if (fix.at > lastDeviceAt) lastDeviceAt = fix.at;
		const at = clock.rideTime(fix.at);
		if (at === null) return;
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
			const mine = ++session;
			/** Whether this start still counts. */
			const current = () => watching && session === mine;
			/** True while fixes are being fetched; a signal meanwhile asks for one more round. */
			let fetching = false;
			let more = false;
			/**
			 * Fetch everything new, in order. Live fixes come this way too: what the screen being off
			 * held back then always arrives before the newest fix, never after it.
			 */
			const fetchFixes = async () => {
				more = true;
				if (fetching) return;
				fetching = true;
				try {
					while (more && current()) {
						more = false;
						const { fixes } = await plugin.drain({ afterTimestamp: lastDeviceAt });
						for (const fix of fixes) if (current()) deliver(onFix, fix);
					}
				} catch (cause) {
					if (current()) fail(onFix, 'unavailable', String(cause));
				} finally {
					fetching = false;
				}
			};
			/** Listen, or take the listener away again when the ride stopped meanwhile. */
			const listen = async (event: 'fix' | 'locationOff', heard: () => void) => {
				const handle = await plugin.addListener(event, () => current() && heard());
				if (current()) handles.push(handle);
				else handle.remove();
			};
			// The plugin is async; startup results arrive through the callback, while the
			// direct failures (already running) return here like the web gateway's do.
			void (async () => {
				const started = await plugin.start({
					highAccuracy: options?.highAccuracy === true
				});
				if (!current()) {
					// Stopped while it was still starting, perhaps behind a question for permission.
					if (!watching && started.ok) await plugin.stop();
					return;
				}
				if (!started.ok) return fail(onFix, started.error.reason, started.error.message);
				await listen('fix', () => void fetchFixes());
				await listen('locationOff', () =>
					onFix({ ok: false, error: 'Location was turned off.', reason: 'unavailable' })
				);
				await fetchFixes();
			})().catch((cause) => {
				if (current()) fail(onFix, 'unavailable', String(cause));
			});
			return ok(undefined);
		},
		/** Stop recording; no callback may run after stop returns. */
		stop() {
			if (!watching) return;
			// No callback may run after stop returns: every delivery checks `current()`.
			watching = false;
			for (const handle of handles) handle.remove();
			handles = [];
			void plugin.stop().catch(() => {});
		}
	};
}
