// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the browser where the phone is. Only after the athlete asked for it, and the position never
 * leaves the phone.
 */

import type {
	LocationFailure,
	LocationFailureReason,
	LocationGateway
} from '../../../outdoor/domain/ports';
import { ok, err } from '$lib/shared-kernel/types';
import { browserClock } from './clock';

/** Deliver at most one position per this many milliseconds, so roughly one a second. */
const MIN_SPACING_MS = 900;

/**
 * GeolocationPositionError codes from the W3C spec, read as numbers so a plain error object
 * maps the same way. The message differs between browsers and locales; the code does not.
 */
const reasons: Readonly<Record<number, LocationFailureReason>> = {
	1: 'refused',
	2: 'unavailable',
	3: 'timeout'
};
/** Words for a browser that reports a code without a message. */
const fallback: Readonly<Record<LocationFailureReason, string>> = {
	refused: 'Location permission refused.',
	unavailable: 'Location unavailable.',
	timeout: 'Location timed out.'
};

/**
 * Keep the browser's own words for the rider and classify by code. An unknown code is
 * treated as unavailable: only a known refusal may end a session that is still waiting.
 */
export function locationFailure(
	error: Pick<GeolocationPositionError, 'code' | 'message'>
): LocationFailure {
	const reason = reasons[error.code] ?? 'unavailable';
	return { ok: false, error: error.message || fallback[reason], reason };
}

/**
 * Real Web Geolocation adapter. One watch at a time: the outdoor session that started it
 * also stops it. High accuracy is requested only while navigating a route, because it
 * trades battery for precision. Permission and availability failures are results, never
 * fabricated positions.
 */
export const locationGateway: LocationGateway = (() => {
	let watch: number | undefined;
	/** The time of the last delivered position. */
	let last = -Infinity;
	/** Milliseconds added to the phone's position times since its clock was set back during a ride. */
	let shift = 0;
	/** How far the ride's clock runs ahead of the phone's; 0 unless the phone set its clock back. */
	const setBack = () => browserClock.now() - Date.now();
	/**
	 * The time of a position on the ride's own clock, or null when it comes too soon or is an old
	 * one. A time that goes back is an old position, unless the phone's clock was set back.
	 */
	function rideTime(timestamp: number): number | null {
		if (timestamp + shift <= last) {
			const now = setBack();
			// A few milliseconds of difference are only the time between two readings.
			if (now - shift >= MIN_SPACING_MS) shift = now;
		}
		const at = timestamp + shift;
		if (at - last < MIN_SPACING_MS) return null;
		last = at;
		return at;
	}
	return {
		/** Request one low-power fix after rider opt-in, reporting missing GPS or permission errors. */
		locate: () =>
			new Promise((resolve) => {
				if (!navigator.geolocation) {
					resolve(err('Location unavailable in this browser.'));
					return;
				}
				navigator.geolocation.getCurrentPosition(
					({ coords }) => resolve(ok({ lat: coords.latitude, lng: coords.longitude })),
					(error) => resolve(err(error.message)),
					{ enableHighAccuracy: false, timeout: 10000 }
				);
			}),
		/**
		 * Start the outdoor recorder's opt-in watch. Startup failures return directly;
		 * later fixes and errors flow through the callback at roughly 1 Hz.
		 */
		start(onFix, options) {
			if (!navigator.geolocation) return err('Location unavailable in this browser.');
			if (watch !== undefined) return err('Location is already running.');
			// Admit the first fix immediately. Only a ride whose clock was corrected goes on from the
			// position before its pause, or the positions after it would seem older.
			if (setBack() < MIN_SPACING_MS) {
				last = -Infinity;
				shift = 0;
			}
			// A watch may deliver its first fix synchronously, before the id is assigned;
			// a let-binding keeps that delivery inside the guard instead of throwing.
			let id: number;
			try {
				id = navigator.geolocation.watchPosition(
					({ coords, timestamp }) => {
						// A delivery racing with stop() must not resurrect the session.
						if (watch !== id) return;
						const at = rideTime(timestamp);
						if (at === null) return;
						// Keep browser metres and m/s, including null altitude or speed when unavailable.
						onFix({
							ok: true,
							value: {
								at,
								lat: coords.latitude,
								lng: coords.longitude,
								accuracy: coords.accuracy,
								elevation: coords.altitude,
								speedMps: coords.speed
							}
						});
					},
					(error) => {
						if (watch === id) onFix(locationFailure(error));
					},
					{
						enableHighAccuracy: options?.highAccuracy === true,
						maximumAge: 0,
						timeout: 10000
					}
				);
				watch = id;
				return ok(undefined);
			} catch (error) {
				return err(`Cannot start GPS: ${String(error)}`);
			}
		},
		/** Clear the browser watch; the session must be able to stop without leaving it behind. */
		stop() {
			if (watch === undefined) return;
			const id = watch;
			watch = undefined;
			navigator.geolocation.clearWatch(id);
		}
	};
})();
