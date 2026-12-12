// SPDX-License-Identifier: Apache-2.0
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** Haversine surface distance in metres. Elevation belongs in the numerator of grade only. */
export function haversineMetres(a: LatLng, b: LatLng): number {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
		Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
	return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
