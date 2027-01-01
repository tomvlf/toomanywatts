// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Conversation } from '../../domain/model';
import { type ChatRepository } from '../../domain/ports';
import { memoryChatRepository } from '../../domain/memory';
import { chatRepository } from './conversations.idb';

const chat = (id: string, updatedAt?: number): Conversation => ({
	id,
	messages: [{ role: 'user', text: id }],
	...(updatedAt !== undefined && { updatedAt })
});

/** The shared store as a map; `broken` makes every call fail like a full or closed database. */
function store(broken = false) {
	const rows = new Map<string, Conversation>();
	const guard = () => {
		if (broken) throw new Error('closed');
	};
	return {
		list: async () => (guard(), [...rows.values()]),
		putAll: async (items: readonly Conversation[]) => {
			guard();
			items.forEach((item) => rows.set(item.id, item));
		},
		remove: async (id: string) => {
			guard();
			rows.delete(id);
		}
	};
}

it.each<[string, () => ChatRepository]>([
	['the shared store', () => chatRepository(store())],
	['the fake', () => memoryChatRepository()]
])('keeps chats newest first in %s', async (_name, make) => {
	const chats = make();
	await chats.save(chat('old'));
	await chats.save(chat('a', 10));
	await chats.save(chat('b', 20));
	await chats.save(chat('a', 30));
	const listed = await chats.list();
	expect(listed.ok && listed.value.map((item) => item.id)).toEqual(['a', 'b', 'old']);
	await chats.remove('a');
	const left = await chats.list();
	expect(left.ok && left.value.map((item) => item.id)).toEqual(['b', 'old']);
});

it('says what failed instead of losing a chat silently', async () => {
	const chats = chatRepository(store(true));
	expect(await chats.save(chat('a'))).toEqual({
		ok: false,
		error: 'Cannot save this chat: Error: closed'
	});
	expect((await chats.list()).ok).toBe(false);
	expect((await chats.remove('a')).ok).toBe(false);
});
