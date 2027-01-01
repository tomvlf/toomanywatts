// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers the chat on screen and runs its questions.
 */

import type { ID, Result } from '$lib/shared-kernel/types';
import {
	chatHistory,
	type AdvisorPart,
	type AskOptions,
	type AttachmentRef,
	type ChatRepository,
	type Conversation,
	type Message,
	type Proposal,
	type ProposalOutcome,
	type Sent,
	type UndoChange
} from '../application/dto';
import { messages } from './messages';

/** Something of the athlete a question can be about; it is sent along with that question. */
export type Thing = Readonly<{
	/** The item that is sent. */
	ref: AttachmentRef;
	/** The drawing beside it. */
	icon: 'ride' | 'row' | 'swim' | 'workout' | 'calendar' | 'flag';
	/** "Saturday's ride" */
	name: string;
	/** "19 Dec, 2 h 15" */
	line: string;
	/** Questions that fit it. */
	asks: readonly string[];
}>;

/**
 * What the page shows of a suggestion: our own words for it, the data of its picture, and the
 * suggestion as it can be saved on the plan this was drawn from.
 */
export type Shown<P> = Readonly<{ summary: string; picture: P; proposal: Proposal }>;

/** One question with its answer. */
export type Turn<P> = {
	/** A number that tells the questions apart. */
	id: number;
	/** The question. */
	question: string;
	/** What it is about; null when it is about nothing in particular. */
	thing: Thing | null;
	/** The name of what it was about, also for a chat from storage. */
	about: string | null;
	/** The answer so far. */
	text: string;
	/** How far the answer is. */
	phase: 'reading' | 'writing' | 'done' | 'stopped' | 'failed';
	/** What went wrong, in words. */
	error: string;
	/** What was read and sent for the answer. */
	used: readonly Sent[];
	/** The suggested change; null when there is none. */
	proposal: Proposal | null;
	/** The change as the page shows it; null when there is none. */
	shown: Shown<P> | null;
	/** Our words for the suggestion; all that is kept of it in a saved chat. */
	summary: string;
	/** What the athlete did with the change. */
	outcome: ProposalOutcome;
	/** The way back after a change; null when there is none. */
	undo: UndoChange | null;
	/** A save or an undo is running. */
	busy: boolean;
	/** What went wrong with the change, in words. */
	changeError: string;
};

/** What the chat needs from composition. */
export type ChatDeps<P> = Readonly<{
	/** Asks the question. */
	ask: (question: string, options: AskOptions) => AsyncIterable<Result<AdvisorPart>>;
	/** Saves an accepted change. */
	accept: (proposal: Proposal) => Promise<Result<UndoChange | null>>;
	/** Draw a suggestion on the plan as it is now. It fails when it no longer fits that plan. */
	show: (proposal: Proposal) => Promise<Result<Shown<P>>>;
	/** Gives the place where chats are stored. */
	chats: () => Promise<ChatRepository>;
	/** The current time in Unix milliseconds. */
	now: () => number;
	/** Makes a new unique name. */
	newId: () => ID;
}>;

/** What went wrong, in words. */
const said = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/**
 * The chat on screen. It holds the turns, runs one question at a time and saves the chat on this
 * device after every answer and every decision. It lives outside the page, so leaving and coming
 * back shows the same chat; nothing of it is in the address or in the browser's history.
 */
export class ChatSession<P> {
	turns = $state<Turn<P>[]>([]);
	/** What the next question is about. */
	thing = $state.raw<Thing | null>(null);
	/** A chat that could not be read, saved or deleted. */
	storageError = $state('');
	#id: ID | null = null;
	#next = 0;
	#running: AbortController | null = $state.raw(null);
	#deps: ChatDeps<P>;

	constructor(deps: ChatDeps<P>) {
		this.#deps = deps;
	}

	get id() {
		return this.#id;
	}
	/** An answer is on its way. */
	get busy() {
		return this.#running !== null;
	}
	/** The suggestion that waits for a decision; only the newest answer can have one. */
	get open(): Turn<P> | null {
		const last = this.turns.at(-1);
		return last?.shown && last.outcome === 'open' ? last : null;
	}

	/** Ask one question; a running answer or an empty question makes it do nothing. */
	async send(raw: string, about: Thing | null = this.thing): Promise<void> {
		const question = raw.trim();
		if (!question || this.busy) return;
		// A suggestion nobody answered is not kept waiting under a newer question.
		const waiting = this.open;
		if (waiting) waiting.outcome = 'refused';
		const history = chatHistory(this.#messages());
		this.#id ??= this.#deps.newId();
		this.thing = null;
		this.turns.push({
			id: ++this.#next,
			question,
			thing: about,
			about: about?.name ?? null,
			text: '',
			phase: 'reading',
			error: '',
			used: about ? [{ name: about.name, detail: about.line }] : [],
			proposal: null,
			shown: null,
			summary: '',
			outcome: 'open',
			undo: null,
			busy: false,
			changeError: ''
		});
		const turn = this.turns.at(-1)!;
		const running = new AbortController();
		this.#running = running;
		try {
			await this.#answer(turn, history, running.signal);
		} catch (cause) {
			turn.phase = 'failed';
			turn.error = messages().chat_unavailable(said(cause));
		} finally {
			if (this.#running === running) this.#running = null;
		}
		if (running.signal.aborted) turn.phase = 'stopped';
		// A chat that was left behind is saved by whoever left it.
		if (this.turns.includes(turn)) await this.#save();
	}

	/** Receive the answer piece by piece. */
	async #answer(turn: Turn<P>, history: AskOptions['history'], signal: AbortSignal) {
		// Models think aloud before they read; only what comes after the last reading is the answer.
		let readSince = false;
		let proposal: Proposal | null = null;
		for await (const part of this.#deps.ask(turn.question, {
			history,
			signal,
			...(turn.thing && { attachment: turn.thing.ref })
		})) {
			if (signal.aborted) return;
			if (!part.ok) {
				turn.phase = 'failed';
				turn.error = part.error;
				return;
			}
			if (part.value.kind === 'text') {
				if (readSince) turn.text = '';
				readSince = false;
				turn.text += part.value.text;
				turn.phase = 'writing';
			} else if (part.value.kind === 'tool') {
				readSince = true;
				const { sent } = part.value;
				if (
					sent &&
					!turn.used.some((item) => item.name === sent.name && item.detail === sent.detail)
				)
					turn.used = [...turn.used, sent];
			} else proposal = part.value.proposal;
		}
		if (signal.aborted) return;
		if (proposal) {
			const shown = await this.#deps.show(proposal);
			if (signal.aborted) return;
			if (shown.ok) this.#draw(turn, shown.value);
			else turn.changeError = shown.error;
		}
		if (!turn.text.trim() && !turn.shown) {
			turn.phase = 'failed';
			turn.error = messages().no_answer;
			return;
		}
		turn.phase = 'done';
	}

	/** Keep the change as it is drawn now. */
	#draw(turn: Turn<P>, shown: Shown<P>) {
		turn.proposal = shown.proposal;
		turn.shown = shown;
		turn.summary = shown.summary;
	}

	/** End the running answer; what arrived stays. */
	stop() {
		this.#running?.abort();
	}

	/** Ask the last question again; the failed answer makes room. */
	async retry(): Promise<void> {
		const last = this.turns.at(-1);
		if (!last || this.busy || last.phase !== 'failed') return;
		this.turns.pop();
		await this.send(last.question, last.thing);
	}

	/**
	 * The athlete says yes: the only step that changes the plan. The coach may have updated the
	 * plan since the card was drawn, so it is drawn again first. A yes counts only for the card
	 * the athlete saw; a different one is shown and asks again.
	 */
	async accept(turn: Turn<P>): Promise<void> {
		if (!turn.proposal || turn.busy || turn.outcome !== 'open') return;
		await this.#change(turn, async () => {
			const seen = JSON.stringify(turn.shown?.picture);
			const now = await this.#deps.show($state.snapshot(turn.proposal) as Proposal);
			if (!now.ok) return now.error;
			this.#draw(turn, now.value);
			if (JSON.stringify(now.value.picture) !== seen) return messages().plan_changed;
			const saved = await this.#deps.accept($state.snapshot(turn.proposal) as Proposal);
			if (!saved.ok) return saved.error;
			turn.undo = saved.value;
			turn.outcome = 'changed';
		});
	}

	/** The athlete says no; nothing is saved. */
	async refuse(turn: Turn<P>): Promise<void> {
		if (turn.busy || turn.outcome !== 'open') return;
		turn.outcome = 'refused';
		await this.#save();
	}

	/** Take an accepted change back. */
	async undo(turn: Turn<P>): Promise<void> {
		if (!turn.undo || turn.busy || turn.outcome !== 'changed') return;
		await this.#change(turn, async () => {
			const undone = await turn.undo!();
			if (!undone.ok) return undone.error;
			turn.undo = null;
			turn.outcome = 'undone';
		});
	}

	/** Run one change of the plan; it returns what went wrong, or nothing. */
	async #change(turn: Turn<P>, work: () => Promise<string | void>) {
		turn.busy = true;
		turn.changeError = '';
		try {
			turn.changeError = (await work()) ?? '';
		} catch (cause) {
			turn.changeError = said(cause);
		} finally {
			turn.busy = false;
		}
		if (!turn.changeError) await this.#save();
	}

	/** Start an empty chat; the one on screen stays under Earlier chats. */
	clear() {
		const last = this.turns.at(-1);
		if (this.busy && last) {
			// Its question and what arrived of the answer are not stored yet.
			last.phase = 'stopped';
			void this.#save();
		}
		this.#reset();
	}

	/** Empty the screen; what is stored stays as it is. */
	#reset() {
		this.stop();
		this.turns = [];
		this.thing = null;
		this.#id = null;
		this.storageError = '';
	}

	/** The chats on this device, newest first; null when they cannot be read. */
	async earlier(): Promise<readonly Conversation[] | null> {
		return this.#stored(async (chats) => chats.list());
	}

	/** Show an earlier chat. Its suggestions are history: their buttons do not come back. */
	resume(chat: Conversation) {
		this.clear();
		this.#id = chat.id;
		for (const message of chat.messages) {
			if (message.role === 'user') {
				this.turns.push({
					id: ++this.#next,
					question: message.text,
					thing: null,
					about: message.about ?? null,
					text: '',
					phase: 'stopped',
					error: '',
					used: [],
					proposal: null,
					shown: null,
					summary: '',
					outcome: 'open',
					undo: null,
					busy: false,
					changeError: ''
				});
				continue;
			}
			const turn = this.turns.at(-1);
			if (!turn) continue;
			turn.text = message.text;
			turn.phase = 'done';
			turn.used = message.used ?? [];
			turn.summary = message.proposed?.summary ?? '';
			turn.outcome = message.proposed?.outcome ?? 'open';
		}
	}

	/** Delete an earlier chat; true when that worked. */
	async remove(id: ID): Promise<boolean> {
		const removed = await this.#stored(async (chats) => {
			const done = await chats.remove(id);
			return done.ok ? { ok: true, value: true } : done;
		});
		if (removed && id === this.#id) this.#reset();
		return removed === true;
	}

	/** The chat in the form in which it is stored. */
	#messages(): readonly Message[] {
		return this.turns.flatMap((turn): Message[] => [
			{ role: 'user', text: turn.question, ...(turn.about && { about: turn.about }) },
			...(turn.text.trim() || turn.summary
				? [
						{
							role: 'assistant' as const,
							text: turn.text,
							...(turn.used.length && { used: $state.snapshot(turn.used) as readonly Sent[] }),
							...(turn.summary && {
								proposed: { summary: turn.summary, outcome: turn.outcome }
							})
						}
					]
				: [])
		]);
	}

	/** Store the chat on this device. */
	async #save(): Promise<void> {
		const messages = this.#messages();
		if (!this.#id || !messages.length) return;
		const chat = { id: this.#id, messages, updatedAt: this.#deps.now() };
		await this.#stored((chats) => chats.save(chat));
	}

	/** One storage action; a failure shows on the page and never stops the chat. */
	async #stored<T>(work: (chats: ChatRepository) => Promise<Result<T>>): Promise<T | null> {
		try {
			const done = await work(await this.#deps.chats());
			this.storageError = done.ok ? '' : done.error;
			return done.ok ? done.value : null;
		} catch (cause) {
			this.storageError = said(cause);
			return null;
		}
	}
}
