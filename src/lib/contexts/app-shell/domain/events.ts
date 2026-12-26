// SPDX-License-Identifier: Apache-2.0
/**
 * @file The message for work in the background that went wrong.
 */

export {};
declare module '$lib/shared-kernel/events' {
	/** Adds this message to the app's message board. */
	interface EventMap {
		/**
		 * A background step after a committed change (analysis, FTP estimate, coaching
		 * check) failed. The change itself is kept; `pwa:error` stays for offline support.
		 */
		BackgroundTaskFailed: { message: string };
	}
}
