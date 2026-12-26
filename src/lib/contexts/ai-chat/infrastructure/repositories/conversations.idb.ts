// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores the chats on this device.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { Conversation } from '../../domain/model';
import { newestFirst, type ChatRepository } from '../../domain/ports';

/** The name of the table in the database. */
export const storeName = 'ai-chat.conversations';

/** The part of the shared database this repository uses; composition binds the real store. */
type ChatRows = Readonly<{
	/** Read them all. */
	list(): Promise<Conversation[]>;
	/** Store some. */
	putAll(rows: readonly Conversation[]): Promise<void>;
	/** Delete one. */
	remove(id: string): Promise<void>;
}>;

/** The chats in the shared database: part of a backup, and gone after an erase. */
export function chatRepository(store: ChatRows): ChatRepository {
	/** Runs one storage action and turns an error into words that name the action. */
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
