import type { LocationGateway } from '../../../outdoor/domain/ports';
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
