// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the model gets to read of the earlier messages.
 */

import type { ChatMessage, Conversation, Message, ProposalOutcome } from '../domain/model';

/** Messages of this chat sent along with a new question. */
export const HISTORY_LIMIT = 20;

/** What the model is told about a suggestion it made earlier. */
const OUTCOMES: Readonly<Record<ProposalOutcome, string>> = {
	open: 'The athlete has not decided on this change.',
	changed: 'The athlete accepted this change; it is saved.',
	refused: 'The athlete refused this change; nothing was saved.',
	undone: 'The athlete accepted this change and then took it back.'
};

/**
 * The earlier messages as the model reads them. What became of a suggestion is told, or the
 * model would go on as if it had happened.
 */
export function chatHistory(messages: readonly Message[]): readonly ChatMessage[] {
	return messages
		.filter((message) => message.text.trim() || message.proposed)
		.slice(-HISTORY_LIMIT)
		.map(({ role, text, about, proposed }) => ({
			role,
			content: [
				about && `(About: ${about})`,
				text,
				proposed && `(Suggested: ${proposed.summary}. ${OUTCOMES[proposed.outcome]})`
			]
				.filter(Boolean)
				.join('\n')
		}));
}

/** What a chat is called in the list: its first question, cut at a word. */
export function chatTitle(chat: Conversation, limit = 60): string {
	const first = chat.messages.find((message) => message.role === 'user')?.text.trim() ?? '';
	const line = first.replace(/\s+/g, ' ');
	if (line.length <= limit) return line || 'Chat';
	const cut = line.slice(0, limit);
	return `${cut.slice(0, cut.lastIndexOf(' ') > 20 ? cut.lastIndexOf(' ') : limit)}…`;
}
