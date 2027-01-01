// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins that keep everything in memory, for tests only.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { Conversation, StoredAiConnection } from './model';
import {
	type AiKeyStore,
	type AiModelCatalog,
	type ChatRepository,
	type GatewayEvent,
	newestFirst,
	type ToolGateway
} from './ports';

/** Replay ordered events and failures without contacting a provider. */
export const scriptedToolGateway = (events: Result<GatewayEvent>[]): ToolGateway => ({
	/** Give the prepared pieces. */
	async *stream() {
		yield* events;
	}
});

/** In-memory fake: isolates stored data and needs no browser storage. */
export function memoryAiKeyStore(initial: StoredAiConnection | null = null): AiKeyStore {
	let stored = initial;
	return {
		read: () => ok(stored),
		/** Remembers the key and the chosen model. */
		write(connection) {
			stored = connection;
			return ok(undefined);
		},
		/** Forgets the key. */
		clear() {
			stored = null;
			return ok(undefined);
		}
	};
}

/** In-memory model catalog, co-located with the port like the other contexts' fakes. */
export const memoryAiModelCatalog = (
	models: readonly string[] = []
): AiModelCatalog & { calls: string[] } => {
	const calls: string[] = [];
	return {
		calls,
		/** The models this stand-in was given; also notes the key it was asked with. */
		async list(key) {
			calls.push(key);
			return ok(models);
		}
	};
};

/** In-memory chats, detached from the caller's objects. */
export function memoryChatRepository(initial: readonly Conversation[] = []): ChatRepository {
	const chats = new Map(initial.map((chat) => [chat.id, structuredClone(chat)]));
	return {
		list: async () => ok(newestFirst(structuredClone([...chats.values()]))),
		/** Keeps a copy, so later changes to the chat do not change what was saved. */
		async save(chat) {
			chats.set(chat.id, structuredClone(chat));
			return ok(undefined);
		},
		/** Removes one chat. */
		async remove(id) {
			chats.delete(id);
			return ok(undefined);
		}
	};
}
