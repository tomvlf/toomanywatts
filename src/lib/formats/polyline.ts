// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores a GPS path as a short text instead of a long list of numbers. The method is the common
 * "encoded polyline": it keeps only the step from each point to the next.
 */

import type { LatLng } from '$lib/shared-kernel/value-objects';
import { err, ok, type Result } from '$lib/shared-kernel/types';

/** Five decimal places (~1.1 m) match the common encoded-polyline format. */
const FACTOR = 1e5;

/** Encode one signed delta with the 5-bit chunked varint used by encoded polylines. */
function chunk(value: number): string {
	let rest = value < 0 ? ~(value << 1) : value << 1;
	let out = '';
	while (rest >= 0x20) {
		out += String.fromCharCode((0x20 | (rest & 0x1f)) + 63);
		rest >>= 5;
	}
	return out + String.fromCharCode(rest + 63);
}

/** Encode coordinates as delta-varint text; callers validate before persisting the result. */
export function encodePolyline(points: readonly LatLng[]): string {
	let previousLat = 0;
	let previousLng = 0;
	let out = '';
	for (const point of points) {
		const lat = Math.round(point.lat * FACTOR);
		const lng = Math.round(point.lng * FACTOR);
		out += chunk(lat - previousLat) + chunk(lng - previousLng);
		previousLat = lat;
		previousLng = lng;
	}
	return out;
}

/** Read one delta varint; 63 is the highest legal character, anything above is corruption. */
function unchunk(poly: string, index: number): { delta: number; next: number } | undefined {
	let byte = poly.charCodeAt(index) - 63;
	if (!(byte >= 0 && byte <= 63)) return undefined;
	let result = byte & 0x1f;
	let shift = 5;
	while (byte & 0x20) {
		const at = index + 1 + (shift - 5) / 5;
		byte = poly.charCodeAt(at) - 63;
		if (!(byte >= 0 && byte <= 63)) return undefined;
		result |= (byte & 0x1f) << shift;
		shift += 5;
	}
	const delta = result & 1 ? ~(result >>> 1) : result >>> 1;
	return { delta, next: index + 1 + (shift - 5) / 5 };
}

/** Decode stored polyline text; corrupt input is an error, never invented coordinates. */
export function decodePolyline(poly: string): Result<LatLng[]> {
	const points: LatLng[] = [];
	let index = 0;
	let lat = 0;
	let lng = 0;
	while (index < poly.length) {
		const latitude = unchunk(poly, index);
		if (!latitude) return err('Corrupt polyline.');
		index = latitude.next;
		const longitude = unchunk(poly, index);
		if (!longitude) return err('Corrupt polyline.');
		index = longitude.next;
		lat += latitude.delta;
		lng += longitude.delta;
		points.push({ lat: lat / FACTOR, lng: lng / FACTOR });
	}
	return ok(points);
}
