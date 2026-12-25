// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Conversation } from '../../domain/model';
import { newestFirst, type ChatRepository } from '../../domain/ports';

export const storeName = 'ai-chat.conversations';

/** The part of the shared database this repository uses; composition binds the real store. */
type ChatRows = Readonly<{
	list(): Promise<Conversation[]>;
	putAll(rows: readonly Conversation[]): Promise<void>;
	remove(id: string): Promise<void>;
}>;

/** The chats in the shared database: part of a backup, and gone after an erase. */
export function chatRepository(store: ChatRows): ChatRepository {
	const attempt = async <T>(what: string, run: () => Promise<T>): Promise<Result<T>> => {
		try {
			return ok(await run());
		} catch (error) {
			return err(`Cannot ${what}: ${String(error)}`);
		}
	};
	return {
		list: () => attempt('read your chats', async () => newestFirst(await store.list())),
		save: (chat) => attempt('save this chat', () => store.putAll([chat])),
		remove: (id) => attempt('delete this chat', () => store.remove(id))
	};
}
