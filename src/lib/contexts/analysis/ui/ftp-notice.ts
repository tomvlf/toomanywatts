// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the athlete when the app changed the FTP by itself.
 */

import type { EventMap } from '$lib/shared-kernel/events';
import { messages } from './messages';

/** What an automatic FTP estimate changed, in plain words. */
export function ftpNotice({ changed, ftp, raised }: EventMap['FtpEstimated']): string {
	const m = messages();
	const current = ftp === null ? m.no_current_ftp : m.current_ftp(ftp);
	return raised ? m.ftp_raised(current) : m.ftp_reestimated(changed, current);
}
