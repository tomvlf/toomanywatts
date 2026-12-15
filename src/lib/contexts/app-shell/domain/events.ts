// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		PlatformChecked: { id: ID };
		/**
		 * A background step after a committed change (analysis, FTP estimate, coaching
		 * check) failed. The change itself is kept; `pwa:error` stays for offline support.
		 */
		BackgroundTaskFailed: { message: string };
	}
}
