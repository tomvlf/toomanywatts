// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { EventMap } from '$lib/shared-kernel/events';
import { ftpNotice } from './ftp-notice';

const event = (more: Partial<EventMap['FtpEstimated']>): EventMap['FtpEstimated'] => ({
	sport: 'ride',
	changed: 1,
	ftp: 238,
	raised: false,
	...more
});

it('says what an automatic estimate changed, and that it is an estimate', () => {
	expect(ftpNotice(event({}))).toBe(
		'FTP estimated from your rides: 1 entry updated, current FTP 238 W. See Athlete.'
	);
	expect(ftpNotice(event({ changed: 3, ftp: null }))).toBe(
		'FTP estimated from your rides: 3 entries updated, no current FTP. See Athlete.'
	);
	expect(ftpNotice(event({ raised: true }))).toBe(
		'A ride beat your FTP: current FTP 238 W (estimated). See Athlete.'
	);
});
