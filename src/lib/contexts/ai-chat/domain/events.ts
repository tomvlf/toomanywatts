// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages about the connection of the chat.
 */

export {};
declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
	interface EventMap {
		/** The chat was connected. */
		AiConnected: { provider: string };
		/** The chat was disconnected. */
		AiDisconnected: { provider: string };
	}
}
