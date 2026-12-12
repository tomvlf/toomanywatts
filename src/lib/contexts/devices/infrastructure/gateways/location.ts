// SPDX-License-Identifier: Apache-2.0
import type { LocationGateway, LocationStream } from '../../../outdoor/domain/ports';
import { ok, err } from '$lib/shared-kernel/types';
export const locationGateway: LocationGateway = {
	/** Request one low-power fix after rider opt-in, reporting missing GPS or permission errors. */
	locate: () =>
		new Promise((resolve) => {
			if (!navigator.geolocation) {
				resolve(err('Location unavailable.'));
				return;
			}
			navigator.geolocation.getCurrentPosition(
				({ coords }) => resolve(ok({ lat: coords.latitude, lng: coords.longitude })),
				(error) => resolve(err(error.message)),
				{ enableHighAccuracy: false, timeout: 10000 }
			);
		})
};

export const locationStream: LocationStream = {
	/**
	 * Start the outdoor recorder's opt-in watch and return a disposer on registration.
	 * Startup failures return directly; later fixes and errors flow through receive.
	 */
	watch(receive) {
		if (!navigator.geolocation) return err('Location unavailable.');
		// Admit the first fix immediately, then limit deliveries to roughly 1 Hz using fix time in ms.
		let last = -Infinity;
		try {
			const id = navigator.geolocation.watchPosition(
				({ coords, timestamp }) => {
					if (timestamp - last < 900) return;
					last = timestamp;
					// Keep browser metres and m/s, including null altitude or speed when unavailable.
					receive(
						ok({
							at: timestamp,
							lat: coords.latitude,
							lng: coords.longitude,
							accuracy: coords.accuracy,
							elevation: coords.altitude,
							speedMps: coords.speed
						})
					);
				},
				(error) => receive(err(error.message)),
				{ enableHighAccuracy: false, maximumAge: 0, timeout: 10000 }
			);
			return ok(() => navigator.geolocation.clearWatch(id));
		} catch (error) {
			return err(`Cannot start GPS: ${String(error)}`);
		}
	}
};
