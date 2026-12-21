// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		ConversationStarted: { id: ID };
		MessageReceived: { id: ID };
		AiConnected: { provider: string };
		AiDisconnected: { provider: string };
	}
}
