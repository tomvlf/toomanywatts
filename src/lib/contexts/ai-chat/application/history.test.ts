// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Message, ProposalOutcome } from '../domain/model';
import { chatHistory, chatTitle, HISTORY_LIMIT } from './history';

it('sends the last messages, with what each question was about', () => {
	const many = Array.from({ length: 30 }, (_, index): Message => ({
		role: index % 2 ? 'assistant' : 'user',
		text: `m${index}`
	}));
	const sent = chatHistory(many);
	expect(sent).toHaveLength(HISTORY_LIMIT);
	expect(sent.at(-1)).toEqual({ role: 'assistant', content: 'm29' });
	expect(chatHistory([{ role: 'user', text: 'Too hard?', about: 'Saturday’s ride' }])).toEqual([
		{ role: 'user', content: '(About: Saturday’s ride)\nToo hard?' }
	]);
});

it('tells what became of a suggestion', () => {
	const told = (outcome: ProposalOutcome) =>
		chatHistory([
			{ role: 'assistant', text: 'Rest.', proposed: { summary: 'No hard ride', outcome } }
		])[0]!.content;
	expect(told('changed')).toContain('accepted this change; it is saved');
	expect(told('refused')).toContain('nothing was saved');
	expect(told('undone')).toContain('took it back');
	expect(told('open')).toContain('has not decided');
});

it('names a chat after its first question, cut at a word', () => {
	const chat = (text: string) => ({ id: 'c', messages: [{ role: 'user', text } as const] });
	expect(chatTitle(chat('  Am I\n fitter? '))).toBe('Am I fitter?');
	expect(chatTitle(chat('a long question about everything there is'), 30)).toBe(
		'a long question about…'
	);
	expect(chatTitle({ id: 'c', messages: [] })).toBe('Chat');
});
