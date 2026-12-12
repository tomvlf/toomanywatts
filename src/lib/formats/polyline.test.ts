// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { decodePolyline, encodePolyline } from './polyline';
import { err } from '$lib/shared-kernel/types';

it('round-trips coordinates through the encoded polyline', () => {
	const points = [
		{ lat: 38.5, lng: -120.2 },
		{ lat: 40.7, lng: -120.95 },
		{ lat: 43.25237, lng: -126.453 },
		{ lat: -33.86, lng: 151.211 }
	];
	const decoded = decodePolyline(encodePolyline(points));
	expect(decoded.ok && decoded.value).toEqual(points);
});

it('matches the reference encoding of the documented example', () => {
	// The canonical example from the encoded-polyline algorithm write-up.
	expect(
		encodePolyline([
			{ lat: 38.5, lng: -120.2 },
			{ lat: 40.7, lng: -120.95 },
			{ lat: 43.252, lng: -126.453 }
		])
	).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
});

it('encodes an empty path to empty text and decodes it back', () => {
	expect(encodePolyline([])).toBe('');
	expect(decodePolyline('')).toEqual({ ok: true, value: [] });
});

it('reports corrupt stored text instead of inventing coordinates', () => {
	expect(decodePolyline('!!!')).toEqual(err('Corrupt polyline.'));
	const truncated = encodePolyline([{ lat: 1, lng: 2 }]).slice(0, -1);
	expect(decodePolyline(truncated).ok).toBe(false);
});
