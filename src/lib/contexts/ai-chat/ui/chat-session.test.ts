// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { AdvisorPart, AskOptions, Proposal } from '../domain/model';
import { memoryChatRepository } from '../domain/memory';
import { ChatSession, type ChatDeps, type Thing } from './chat-session.svelte';

const text = (value: string): Result<AdvisorPart> => ok({ kind: 'text', text: value });
const proposal: Proposal = {
	kind: 'revise',
	id: 'call-1',
	model: 'm',
	command: {
		planId: 'p',
		expectedRevision: 1,
		changes: [{ sessionId: 's', skip: true }],
		reason: 'r'
	}
};
const suggestion: Result<AdvisorPart>[] = [
	ok({ kind: 'tool', name: 'revise_plan', ok: true }),
	ok({ kind: 'proposal', proposal }),
	text('Rest on Thursday.')
];
const ride: Thing = {
	ref: { kind: 'activity', id: 'a1' },
	icon: 'ride',
	name: 'Saturday’s ride',
	line: '19 Dec, 52 km',
	asks: []
};

/** A chat whose answers are given in advance, one list per question. */
function setup(answers: Result<AdvisorPart>[][], over: Partial<ChatDeps<string>> = {}) {
	const asked: { question: string; options: AskOptions }[] = [];
	const chats = memoryChatRepository();
	const undo = vi.fn(async (): Promise<Result<unknown>> => ok(undefined));
	const accept = vi.fn(async (_proposal: Proposal) => ok(undo));
	let ids = 0;
	const session = new ChatSession<string>({
		async *ask(question, options) {
			asked.push({ question, options });
			yield* answers.shift() ?? [];
		},
		accept,
		show: async (proposal) =>
			ok({ summary: 'No hard ride on Thursday', picture: 'week', proposal }),
		chats: async () => chats,
		now: () => 1000,
		newId: () => `chat-${++ids}`,
		...over
	});
	const saved = async () => {
		const list = await chats.list();
		return list.ok ? list.value : [];
	};
	return { session, asked, chats, accept, undo, saved };
}

describe('asking', () => {
	it('shows only what the model says after its last reading, and names what was sent', async () => {
		const sent = { name: 'Your calendar', detail: '1 Jan to 7 Jan' };
		const { session, saved } = setup([
			[
				text('Let me look.'),
				ok({ kind: 'tool', name: 'get_plan_calendar', ok: true, sent }),
				ok({ kind: 'tool', name: 'get_plan_calendar', ok: true, sent }),
				text('A steady '),
				text('week.')
			]
		]);
		await session.send('  How was my week? ');
		expect(session.turns[0]).toMatchObject({
			question: 'How was my week?',
			text: 'A steady week.',
			phase: 'done',
			used: [sent]
		});
		expect(await saved()).toEqual([
			{
				id: 'chat-1',
				updatedAt: 1000,
				messages: [
					{ role: 'user', text: 'How was my week?' },
					{ role: 'assistant', text: 'A steady week.', used: [sent] }
				]
			}
		]);
	});

	it('attaches one thing to one question and sends the chat so far with the next', async () => {
		const { session, asked } = setup([[text('Too fast.')], [text('Start slower.')]]);
		session.thing = ride;
		await session.send('Why did I fade?');
		await session.send('And now?');
		expect(asked[0]!.options.attachment).toEqual(ride.ref);
		expect(asked[0]!.options.history).toEqual([]);
		expect(asked[1]!.options.attachment).toBeUndefined();
		expect(asked[1]!.options.history).toEqual([
			{ role: 'user', content: '(About: Saturday’s ride)\nWhy did I fade?' },
			{ role: 'assistant', content: 'Too fast.' }
		]);
	});

	it('ignores an empty question and a second one while it answers', async () => {
		const { session, asked } = setup([[text('Yes.')]]);
		await session.send('   ');
		const first = session.send('One?');
		await session.send('Two?');
		await first;
		expect(asked.map((item) => item.question)).toEqual(['One?']);
		expect(session.busy).toBe(false);
	});

	it('says what failed and asks the same again', async () => {
		const { session, asked } = setup([[err('Mistral is unavailable offline.')], [text('Yes.')]]);
		await session.send('Am I fitter?', ride);
		expect(session.turns[0]).toMatchObject({
			phase: 'failed',
			error: 'Mistral is unavailable offline.'
		});
		await session.retry();
		expect(session.turns).toHaveLength(1);
		expect(session.turns[0]!.phase).toBe('done');
		expect(asked[1]!.options.attachment).toEqual(ride.ref);
		// The failed try is not part of the chat.
		expect(asked[1]!.options.history).toEqual([]);
	});

	it('does not take silence or a thrown error for an answer', async () => {
		const { session } = setup([[]]);
		await session.send('Hello?');
		expect(session.turns[0]).toMatchObject({ phase: 'failed', error: 'Mistral sent no answer.' });
		const broken = setup([], {
			// eslint-disable-next-line require-yield
			async *ask() {
				throw new Error('chunk missing');
			}
		});
		await broken.session.send('Hello?');
		expect(broken.session.turns[0]!.error).toBe('Chat unavailable: chunk missing');
	});

	it('stops on request and keeps what arrived', async () => {
		let signal: AbortSignal | undefined;
		const { session, saved } = setup([], {
			async *ask(_question, options) {
				signal = options.signal;
				yield text('One ');
				await new Promise((done) => options.signal!.addEventListener('abort', done));
				yield text('two');
			}
		});
		const running = session.send('Count');
		await vi.waitFor(() => expect(session.turns[0]!.text).toBe('One '));
		expect(session.busy).toBe(true);
		session.stop();
		await running;
		expect(signal!.aborted).toBe(true);
		expect(session.turns[0]).toMatchObject({ text: 'One ', phase: 'stopped' });
		expect((await saved())[0]!.messages).toHaveLength(2);
	});
});

describe('a suggestion', () => {
	it('changes the plan only when the athlete says yes, once, and can be taken back', async () => {
		const { session, accept, undo, saved } = setup([suggestion]);
		await session.send('My legs are tired');
		const turn = session.turns[0]!;
		expect(accept).not.toHaveBeenCalled();
		expect(session.open).toBe(turn);
		await Promise.all([session.accept(turn), session.accept(turn)]);
		await session.accept(turn);
		expect(accept).toHaveBeenCalledTimes(1);
		expect(accept).toHaveBeenCalledWith(proposal);
		expect(turn.outcome).toBe('changed');
		expect((await saved())[0]!.messages[1]!.proposed).toEqual({
			summary: 'No hard ride on Thursday',
			outcome: 'changed'
		});
		await session.undo(turn);
		await session.undo(turn);
		expect(undo).toHaveBeenCalledTimes(1);
		expect(turn.outcome).toBe('undone');
		expect((await saved())[0]!.messages[1]!.proposed!.outcome).toBe('undone');
	});

	it('changes nothing on No, and nothing when the next question comes', async () => {
		const { session, accept, asked } = setup([suggestion, suggestion, [text('Fine.')]]);
		await session.send('Tired');
		await session.refuse(session.turns[0]!);
		await session.accept(session.turns[0]!);
		await session.send('Still tired');
		await session.send('Never mind');
		expect(session.turns.map((turn) => turn.outcome).slice(0, 2)).toEqual(['refused', 'refused']);
		expect(accept).not.toHaveBeenCalled();
		expect(asked[2]!.options.history!.at(-1)!.content).toContain('nothing was saved');
	});

	it('keeps the question open when saving fails, and says why', async () => {
		const { session } = setup([suggestion], { accept: async () => err('The plan changed.') });
		await session.send('Tired');
		const turn = session.turns[0]!;
		await session.accept(turn);
		expect(turn).toMatchObject({ outcome: 'open', changeError: 'The plan changed.', busy: false });
	});

	it('saves on the plan as it is now, but only what the athlete saw', async () => {
		let picture = 'week';
		let expectedRevision = 1;
		const { session, accept } = setup([suggestion], {
			show: async () =>
				ok({
					summary: picture,
					picture,
					proposal: {
						...proposal,
						command: { ...proposal.command, expectedRevision }
					} as Proposal
				})
		});
		await session.send('Tired');
		const turn = session.turns[0]!;
		picture = 'another week';
		expectedRevision = 2;
		await session.accept(turn);
		expect(accept).not.toHaveBeenCalled();
		expect(turn).toMatchObject({ outcome: 'open', summary: 'another week' });
		expect(turn.changeError).toContain('Your plan changed.');
		expectedRevision = 3;
		await session.accept(turn);
		expect(turn).toMatchObject({ outcome: 'changed', changeError: '' });
		expect(accept.mock.calls[0]![0].command).toMatchObject({ expectedRevision: 3 });
	});

	it('offers no button for a suggestion it cannot draw', async () => {
		const { session } = setup([suggestion], { show: async () => err('The plan changed.') });
		await session.send('Tired');
		expect(session.turns[0]).toMatchObject({
			phase: 'done',
			shown: null,
			changeError: 'The plan changed.'
		});
		expect(session.open).toBeNull();
	});
});

describe('earlier chats', () => {
	it('keeps the question when a new chat starts before the answer is there', async () => {
		let release = () => {};
		const { session } = setup([], {
			ask: async function* () {
				yield text('Half an');
				await new Promise<void>((done) => (release = done));
				yield text(' answer');
			}
		});
		const asked = session.send('Tired');
		await vi.waitFor(() => expect(session.turns[0]?.text).toBe('Half an'));
		session.clear();
		expect([session.turns.length, session.busy]).toEqual([0, true]);
		release();
		await asked;
		expect((await session.earlier())?.map((chat) => chat.messages.map(({ text }) => text))).toEqual(
			[['Tired', 'Half an']]
		);
	});

	it('does not bring back a chat that is deleted while it answers', async () => {
		let release = () => {};
		const { session } = setup([], {
			ask: async function* () {
				yield text('Half an');
				await new Promise<void>((done) => (release = done));
			}
		});
		const asked = session.send('Tired');
		await vi.waitFor(() => expect(session.turns[0]?.text).toBe('Half an'));
		expect(await session.remove(session.id!)).toBe(true);
		release();
		await asked;
		expect(await session.earlier()).toEqual([]);
	});

	it('starts anew, brings a chat back without its buttons and goes on in it', async () => {
		const { session, saved, asked } = setup([suggestion, [text('Yes.')], [text('Good.')]]);
		await session.send('Tired');
		await session.accept(session.turns[0]!);
		session.clear();
		expect([session.turns.length, session.id]).toEqual([0, null]);
		await session.send('Am I fitter?');
		const list = (await session.earlier())!;
		expect(list.map((chat) => chat.id).sort()).toEqual(['chat-1', 'chat-2']);
		session.resume(list.find((chat) => chat.id === 'chat-1')!);
		expect(session.turns[0]).toMatchObject({
			question: 'Tired',
			text: 'Rest on Thursday.',
			summary: 'No hard ride on Thursday',
			outcome: 'changed',
			shown: null,
			undo: null,
			phase: 'done'
		});
		await session.send('Thanks');
		expect(asked[2]!.options.history![1]!.content).toContain('accepted this change');
		expect(await saved()).toHaveLength(2);
	});

	it('deletes a chat; the one on screen goes with it', async () => {
		const { session, saved } = setup([[text('Yes.')]]);
		await session.send('Am I fitter?');
		expect(await session.remove('chat-1')).toBe(true);
		expect(session.turns).toEqual([]);
		expect(await saved()).toEqual([]);
	});

	it('answers without storage, and says that the chat is not kept', async () => {
		const { session } = setup([[text('Yes.')]], {
			chats: async () => {
				throw new Error('no database');
			}
		});
		await session.send('Am I fitter?');
		expect(session.turns[0]!.phase).toBe('done');
		expect(session.storageError).toBe('no database');
		expect(await session.earlier()).toBeNull();
	});
});
