// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { gpsHelp } from './permission-help';

describe('gpsHelp', () => {
	it('points a blocked permission to site settings and the indoor fallback', () => {
		for (const error of ['User denied Geolocation', 'NotAllowedError', 'Permission blocked'])
			expect(gpsHelp(error)).toMatch(/no track can be recorded.*site settings.*Indoor/);
	});
	it('keeps the recorded track when access is revoked during a ride', () => {
		expect(gpsHelp('User denied Geolocation', true)).toMatch(
			/track stops here\. Finish and save keeps what was recorded.*site settings/
		);
	});
	it('suggests open sky when no position arrives, before and during a ride', () => {
		expect(gpsHelp('Location unavailable.')).toMatch(/open sky and start again.*Indoor/);
		expect(gpsHelp('Timeout expired', true)).toMatch(/open sky and it will start recording/);
	});
	it('adds nothing to an error that already explains itself', () => {
		expect(gpsHelp('Location is already running.')).toBeNull();
		expect(gpsHelp('Location is already running.', true)).toBeNull();
	});
	it('names GPS as unavailable without inventing an unsupported-browser success', () => {
		expect(gpsHelp('GPS is unavailable in this browser or context')).toMatch(
			/supported browser.*Indoor/
		);
		expect(gpsHelp('Location unavailable in this browser')).toMatch(/no track.*Indoor/);
	});
});
