// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the athlete when the app changed the FTP by itself.
 */

import type { EventMap } from '$lib/shared-kernel/events';

/** What an automatic FTP estimate changed, in plain words. */
export function ftpNotice({ changed, ftp, raised }: EventMap['FtpEstimated']): string {
	const current = ftp === null ? 'no current FTP' : `current FTP ${ftp} W`;
	return raised
		? `A ride beat your FTP: ${current} (estimated). See Athlete.`
		: `FTP estimated from your rides: ${changed} ${changed === 1 ? 'entry' : 'entries'} updated, ${current}. See Athlete.`;
}
