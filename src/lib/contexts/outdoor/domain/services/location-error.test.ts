// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { isLocationRefusal } from './location-error';

it('recognizes browser permission refusals', () => {
	for (const message of [
		'User denied Geolocation',
		'NotAllowedError',
		'Geolocation has been disabled in this document by permissions policy.',
		'Location is blocked for this site'
	])
		expect(isLocationRefusal(message)).toBe(true);
});

it('treats timeouts and missing positions as transient', () => {
	for (const message of [
		'Timeout expired',
		'Position unavailable',
		'Network location provider: No response received.',
		'GPS timed out.'
	])
		expect(isLocationRefusal(message)).toBe(false);
});
