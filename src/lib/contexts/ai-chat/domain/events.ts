// SPDX-License-Identifier: Apache-2.0
export {};
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		AiConnected: { provider: string };
		AiDisconnected: { provider: string };
	}
}
