// SPDX-License-Identifier: Apache-2.0
export {};
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		/**
		 * A background step after a committed change (analysis, FTP estimate, coaching
		 * check) failed. The change itself is kept; `pwa:error` stays for offline support.
		 */
		BackgroundTaskFailed: { message: string };
	}
}
