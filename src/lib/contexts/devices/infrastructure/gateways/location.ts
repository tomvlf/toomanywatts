import type { LocationGateway, LocationStream } from '../../../outdoor/domain/ports';
import { ok, err } from '$lib/shared-kernel/types';
export const locationGateway: LocationGateway = {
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
	watch(receive) {
		if (!navigator.geolocation) return err('Location unavailable.');
		let last = -Infinity;
		try {
			const id = navigator.geolocation.watchPosition(
				({ coords, timestamp }) => {
					if (timestamp - last < 900) return;
					last = timestamp;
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
