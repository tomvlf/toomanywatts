import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		ConversationStarted: { id: ID };
		MessageReceived: { id: ID };
	}
}
