<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The chat page.
-->
<script lang="ts" module>
	import { phrase } from '$lib/ui/phrases';
	/** Why there is no box to type in; null when there is. */
	export type Blocked = 'connect' | 'offline' | 'riding' | null;
	/** A question to start with, about something of the athlete or about nothing in particular. */
	export type Starter = Readonly<{
		/** The drawing beside it. */
		icon: 'calendar' | 'flag' | 'food' | 'legs' | 'ride' | 'row' | 'swim' | 'up';
		/** The question. */
		text: string;
		/** What it is about; missing when it is about nothing in particular. */
		thing?: Thing;
	}>;
</script>

<script lang="ts" generics="P">
	import { tick, untrack, type Snippet } from 'svelte';
	import BackButton from '$lib/ui/BackButton.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { formatDate } from '$lib/shared-kernel/format';
	import { chatTitle, splitAnswer, type Conversation, type Sent } from '../application/dto';
	import type { ChatSession, Thing, Turn } from './chat-session.svelte';
	import ChatIcon from './ChatIcon.svelte';
	import { aiRequestDisclosure } from './disclosure';
	import { messages } from './messages';

	/**
	 * Chat (docs/prototypes/ai/1-chat.html): one question at a time, the answer in one large
	 * sentence, and a change of the week as a picture with two buttons. Everything about the plan
	 * comes in as snippets; this page knows only text, suggestions and their outcome.
	 */
	let {
		session,
		back,
		blocked,
		starters,
		things,
		onretry,
		connect,
		change,
		made,
		side
	}: {
		/** The chat on screen. */
		session: ChatSession<P>;
		/** Where the way back leads when the page was opened from outside the app. */
		back: string;
		/** Why the athlete cannot type now; null when they can. */
		blocked: Blocked;
		/** Questions to start with. */
		starters: readonly Starter[];
		/** What the athlete can attach. */
		things: readonly Thing[];
		/** Look again whether the connection is back. */
		onretry: () => void;
		/** The form that connects Mistral; it calls back once a key works. */
		connect: Snippet<[done: () => void]>;
		/** The picture of a suggestion; `now` draws the week as it is. */
		change: Snippet<[picture: P, now: boolean]>;
		/** What follows an accepted suggestion, such as the way to a new plan. */
		made: Snippet<[picture: P]>;
		/** The panel beside the chat on a wide screen. */
		side: Snippet<[open: P | null]>;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** The disclosure, in the active language. */
	const disclosure = aiRequestDisclosure();

	/** What is typed. */
	let text = $state('');
	/** Which panel is open; null when none is. */
	let sheet = $state<'things' | 'earlier' | 'sent' | 'connect' | 'about' | null>(null);
	/** The answer whose sent data is shown. */
	let sentOf = $state.raw<Turn<P> | null>(null);
	/** The earlier chats; null until they are read. */
	let chats = $state.raw<readonly Conversation[] | null>(null);
	/** The list of questions and answers. */
	let thread = $state<HTMLElement>();
	/** The text field. */
	let box = $state<HTMLInputElement>();

	/** The questions with their answers. */
	const turns = $derived(session.turns);
	/** The newest question. */
	const last = $derived(turns.at(-1));
	/** Chips above the box: about the thing that is attached, or what was not asked yet. */
	const chips = $derived.by((): readonly Starter[] => {
		const { thing } = session;
		if (session.busy || session.open) return [];
		if (thing) return thing.asks.map((ask) => ({ icon: 'ride', text: ask, thing }));
		if (!last || last.phase === 'failed') return [];
		return starters.filter((starter) => !turns.some((turn) => turn.question === starter.text));
	});
	/** One line for screen readers: growing text would be read again with every word. */
	const status = $derived.by(() => {
		if (!last) return '';
		if (last.phase === 'reading' || last.phase === 'writing') return reading(last);
		if (last.phase === 'stopped') return last.text ? '' : m.stopped;
		return last.phase === 'done' ? [last.text, last.summary].filter(Boolean).join(' ') : '';
	});

	/** A word with a small first letter, to use it inside a sentence. */
	const small = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);
	/** What the app is doing for the answer, in words. */
	const reading = (turn: Turn<P>) => {
		const now = turn.used.at(-1);
		return now ? m.reading_name(small(phrase(now.name))) : m.thinking;
	};
	/** What was used for the answer, in one line. */
	function usedLine(used: readonly Sent[]): string {
		const names = [...new Set(used.map((item) => item.name))];
		if (!names.length) return m.what_was_sent;
		return m.used_line(small(phrase(names[0]!)), names.length - 1);
	}

	/** To the end, but never past the question: an answer is read from its first line. */
	async function down() {
		await tick();
		if (!thread) return;
		const mine = [...thread.querySelectorAll<HTMLElement>('.me')].at(-1);
		const top = mine
			? mine.getBoundingClientRect().top - thread.getBoundingClientRect().top + thread.scrollTop - 8
			: 0;
		thread.scrollTo({ top: Math.min(top, thread.scrollHeight), behavior: 'smooth' });
	}
	// A new question, a finished answer and its card move the thread; the words in between do not.
	$effect(() => {
		void [turns.length, last?.phase === 'done', last?.outcome];
		untrack(() => void down());
	});
	// Leaving the page ends the answer: nothing runs on without anyone to read it.
	$effect(() => () => session.stop());

	/** Send the question, or stop the running answer. */
	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (session.busy) return session.stop();
		const question = text;
		if (!question.trim()) return;
		text = '';
		await session.send(question);
	}
	/** A tapped button goes away with its question, so the focus goes to the box. */
	function ask(starter: Starter) {
		box?.focus({ preventScroll: true });
		void session.send(starter.text, starter.thing ?? null);
	}
	/** Open the panel with the earlier chats. */
	async function openEarlier() {
		sheet = 'earlier';
		chats = await session.earlier();
	}
	/** Delete an earlier chat. */
	async function remove(chat: Conversation) {
		if (await session.remove(chat.id)) chats = (chats ?? []).filter((item) => item.id !== chat.id);
	}
</script>

{#snippet round(icon: 'clock' | 'pen', label: string, go: () => void)}
	<button type="button" class="round" aria-label={label} onclick={go}>
		<ChatIcon name={icon} />
	</button>
{/snippet}

{#snippet answer(turn: Turn<P>)}
	{const { headline, paragraphs } = $derived(splitAnswer(turn.text))}
	{#if headline}<h2>{headline}</h2>{/if}
	{#if turn.shown}
		<figure>
			{@render change(
				turn.shown.picture as P,
				turn.outcome === 'refused' || turn.outcome === 'undone'
			)}
			{#if turn.outcome === 'open'}
				<div class="acts">
					<button
						type="button"
						class="go"
						disabled={turn.busy}
						onclick={() => void session.accept(turn)}
					>
						{turn.proposal?.kind === 'create' ? m.make_this_plan : m.change_my_plan}
					</button>
					<button
						type="button"
						class="go quiet"
						disabled={turn.busy}
						onclick={() => void session.refuse(turn)}
					>
						{m.no}
					</button>
				</div>
			{:else}
				<div class="state">
					<span role="status">
						{turn.outcome === 'changed'
							? m.changed
							: turn.outcome === 'undone'
								? m.put_back
								: m.nothing_changed}
					</span>
					{#if turn.outcome === 'changed'}
						{#if turn.undo}
							<button type="button" disabled={turn.busy} onclick={() => void session.undo(turn)}>
								{m.undo}
							</button>
						{:else}{@render made(turn.shown.picture as P)}{/if}
					{/if}
				</div>
			{/if}
		</figure>
	{:else if turn.summary}
		<p class="was">
			{turn.summary}. {turn.outcome === 'changed'
				? m.changed_period
				: turn.outcome === 'undone'
					? m.put_back_period
					: m.not_changed_period}
		</p>
	{/if}
	{#if turn.changeError}<p class="bad" role="alert">{phrase(turn.changeError)}</p>{/if}
	{#each paragraphs as paragraph, index (index)}<p>{paragraph}</p>{/each}
{/snippet}

<div class="chat">
	<div class="talk">
		<header>
			<BackButton href={back} />
			<h1>{m.chat_title}</h1>
			{@render round('clock', m.earlier_chats, () => void openEarlier())}
			{@render round('pen', m.new_chat, () => {
				session.clear();
				box?.focus();
			})}
		</header>

		<!-- svelte-ignore a11y_no_noninteractive_tabindex (a scroller needs the keyboard) -->
		<div class="thread" bind:this={thread} tabindex="0" role="region" aria-label={m.this_chat}>
			<div class="inner">
				{#if !turns.length}
					<section class="hello">
						<h2>{m.whats_on_your_mind}</h2>
						<div class="starts">
							{#each starters as starter (starter.text)}
								<button type="button" disabled={blocked !== null} onclick={() => ask(starter)}>
									<ChatIcon name={starter.icon} />{starter.text}
								</button>
							{/each}
						</div>
					</section>
				{/if}
				{#each turns as turn (turn.id)}
					<div class="me">
						{#if turn.about}
							<span><ChatIcon name={turn.thing?.icon ?? 'ask'} size={18} />{turn.about}</span>
						{/if}
						{turn.question}
					</div>
					<article class="it">
						{#if turn.text || turn.shown || turn.summary}{@render answer(turn)}{/if}
						{#if turn.phase === 'reading'}<p class="reading">{reading(turn)}</p>{/if}
						{#if turn.phase === 'stopped'}<p class="muted">{m.stopped}</p>{/if}
						{#if turn.phase === 'failed'}
							<div class="oops">
								<p role="alert">{phrase(turn.error)}</p>
								{#if turn === last && !session.busy}
									<button type="button" class="go quiet" onclick={() => void session.retry()}>
										{m.try_again}
									</button>
								{/if}
							</div>
						{/if}
						{#if turn.phase === 'done'}
							<button
								type="button"
								class="used"
								onclick={() => {
									sentOf = turn;
									sheet = 'sent';
								}}
							>
								{usedLine(turn.used)}
							</button>
						{/if}
					</article>
				{/each}
			</div>
		</div>
		<p class="visually-hidden" role="status" data-answer>{status}</p>

		<footer>
			{#if session.storageError}<p class="bad" role="alert">{phrase(session.storageError)}</p>{/if}
			{#if chips.length && !blocked}
				<div class="chips">
					{#each chips as chip (chip.text)}
						<button type="button" onclick={() => ask(chip)}>{chip.text}</button>
					{/each}
				</div>
			{/if}
			<div class="dock">
				{#if blocked}
					<div class="blocked">
						<ChatIcon
							name={blocked === 'connect' ? 'ask' : blocked === 'offline' ? 'off' : 'workout'}
							size={22}
						/>
						<b>
							{blocked === 'connect'
								? m.connect_mistral_to_ask
								: blocked === 'offline'
									? m.no_connection
									: m.ai_off_riding}
						</b>
						{#if blocked === 'connect'}
							<button type="button" class="go" onclick={() => (sheet = 'connect')}>
								{m.connect}
							</button>
						{:else if blocked === 'offline'}
							<button type="button" class="go" onclick={onretry}>{m.try_again}</button>
						{/if}
					</div>
				{:else}
					{#if session.thing}
						<div class="with">
							<ChatIcon name={session.thing.icon} size={20} />{session.thing.name}
							<button
								type="button"
								aria-label={m.remove_thing(session.thing.name)}
								onclick={() => {
									session.thing = null;
									box?.focus();
								}}
							>
								<ChatIcon name="close" size={18} />
							</button>
						</div>
					{/if}
					<form class="box" onsubmit={submit}>
						<button
							type="button"
							class="round add"
							aria-label={m.add_ride_or_workout}
							disabled={!things.length}
							onclick={() => (sheet = 'things')}
						>
							<ChatIcon name="plus" />
						</button>
						<input
							bind:this={box}
							bind:value={text}
							aria-label={m.message}
							placeholder={m.message}
							autocomplete="off"
							enterkeyhint="send"
							maxlength="2000"
						/>
						<button class="round" aria-label={session.busy ? m.stop : m.send}>
							<ChatIcon name={session.busy ? 'stop' : 'send'} />
						</button>
					</form>
				{/if}
				<button type="button" class="used fine" onclick={() => (sheet = 'about')}>
					{m.mistral_gets}
				</button>
			</div>
		</footer>
	</div>
	<aside aria-label={m.your_week}>{@render side(session.open?.shown?.picture ?? null)}</aside>
</div>

<Sheet
	title={m.talk_about}
	bind:open={() => sheet === 'things', (open) => !open && sheet === 'things' && (sheet = null)}
>
	<ul class="rows">
		{#each things as thing (`${thing.ref.kind} ${thing.ref.id}`)}
			<li>
				<button
					type="button"
					onclick={() => {
						session.thing = thing;
						sheet = null;
						void tick().then(() => box?.focus());
					}}
				>
					<ChatIcon name={thing.icon} />
					<span><b>{thing.name}</b><small>{thing.line}</small></span>
				</button>
			</li>
		{/each}
	</ul>
</Sheet>

<Sheet
	title={m.earlier}
	bind:open={() => sheet === 'earlier', (open) => !open && sheet === 'earlier' && (sheet = null)}
>
	{#if chats?.length}
		<ul class="rows">
			{#each chats as chat (chat.id)}
				<li>
					<button
						type="button"
						aria-current={chat.id === session.id}
						onclick={() => {
							if (chat.id !== session.id) session.resume(chat);
							sheet = null;
						}}
					>
						<ChatIcon name="ask" />
						<span>
							<b>{chatTitle(chat)}</b>
							<small>{formatDate(chat.updatedAt ?? null, 'weekdayDate')}</small>
						</span>
					</button>
					<button
						type="button"
						class="round"
						aria-label={m.delete_chat(chatTitle(chat))}
						onclick={() => void remove(chat)}
					>
						<ChatIcon name="close" size={20} />
					</button>
				</li>
			{/each}
		</ul>
	{:else if chats}
		<p>{m.no_chats_yet}</p>
	{/if}
	{#if session.storageError}<p role="alert">{phrase(session.storageError)}</p>{/if}
</Sheet>

<Sheet
	title={m.what_was_sent}
	bind:open={() => sheet === 'sent', (open) => !open && sheet === 'sent' && (sheet = null)}
>
	{#if sentOf}
		<dl class="sent">
			<div>
				<dt>{m.your_question}</dt>
				<dd>{sentOf.question}</dd>
			</div>
			{#if turns.indexOf(sentOf) > 0}
				<div>
					<dt>{m.this_chat}</dt>
					<dd>{m.what_came_before}</dd>
				</div>
			{/if}
			{#each sentOf.used as item, index (index)}
				<div>
					<dt>{phrase(item.name)}</dt>
					<dd>{phrase(item.detail ?? '')}</dd>
				</div>
			{/each}
		</dl>
		<p>{m.to_mistral_with_key}</p>
	{/if}
</Sheet>

<Sheet
	title={m.what_goes_to_mistral}
	bind:open={() => sheet === 'about', (open) => !open && sheet === 'about' && (sheet = null)}
>
	<p>{disclosure}</p>
</Sheet>

<Sheet
	title={m.connect_mistral}
	bind:open={() => sheet === 'connect', (open) => !open && sheet === 'connect' && (sheet = null)}
>
	{#if sheet === 'connect'}
		{@render connect(() => {
			sheet = null;
			void tick().then(() => box?.focus());
		})}
	{/if}
</Sheet>

<style>
	.chat {
		container-type: inline-size;
		flex: 1;
		display: flex;
		min-height: 0;
		background: var(--color-surface);
	}
	.talk {
		flex: 1;
		display: grid;
		grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
		min-width: 0;
		--pad: 1.25rem;
	}
	h1,
	h2,
	p,
	ul,
	dl,
	dd,
	figure {
		margin: 0;
		padding: 0;
	}
	/* The shared .go keeps its own look. */
	button:where(:not(.go)) {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	button:disabled {
		cursor: default;
	}
	.round {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}
	header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem var(--pad) 0.5rem;
	}
	header :global(.back) {
		margin: 0;
		background: var(--color-surface-sunken);
		box-shadow: none;
	}
	header h1 {
		flex: 1;
		font-size: 1.25rem;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.thread {
		overflow-y: auto;
		overscroll-behavior: contain;
		padding: 0.5rem var(--pad) 1rem;
	}
	.thread:focus-visible {
		outline-offset: -4px;
	}
	.inner {
		box-sizing: border-box;
		display: grid;
		gap: 1.25rem;
		align-content: end;
		min-height: 100%;
		max-width: 40rem;
		margin-inline: auto;
	}
	.hello h2 {
		margin-bottom: 1.25rem;
		font-size: 2.5rem;
		font-weight: 800;
		line-height: 1.06;
	}
	.starts button {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		width: 100%;
		min-height: 60px;
		border-top: 1px solid var(--color-border);
		border-radius: 0;
		font-size: 1.0625rem;
		font-weight: 600;
		line-height: 1.25;
	}
	.starts button:disabled {
		color: var(--color-muted);
	}
	.starts :global(svg) {
		flex: none;
		color: var(--action);
	}
	.me {
		justify-self: end;
		max-width: 85%;
		padding: 0.7rem 1.1rem;
		border-radius: 22px 22px 6px 22px;
		background: var(--color-action-soft);
		color: var(--color-text);
		font-weight: 550;
		overflow-wrap: anywhere;
	}
	.me span {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		font-size: 0.9375rem;
		font-weight: 650;
	}
	.it {
		display: grid;
		gap: 0.75rem;
		justify-items: start;
		min-width: 0;
	}
	.it h2 {
		font-size: 1.5rem;
		font-weight: 750;
		line-height: 1.15;
		letter-spacing: -0.025em;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}
	.it p {
		max-width: 60ch;
		overflow-wrap: anywhere;
	}
	.it figure {
		box-sizing: border-box;
		width: 100%;
		margin: 0.25rem 0;
		padding: 1.1rem;
		border-radius: 22px;
		background: var(--color-surface-sunken);
	}
	.acts {
		display: flex;
		gap: 0.6rem;
		margin-top: 1rem;
	}
	.acts .go {
		flex: 1 1 auto;
	}
	.acts .quiet {
		background: var(--color-surface);
	}
	.state {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 44px;
		margin-top: 0.9rem;
		font-weight: 700;
	}
	.state button {
		padding: 0 0.5rem;
		color: var(--action);
		font-weight: 700;
	}
	.was {
		font-weight: 600;
	}
	.muted {
		color: var(--color-muted);
	}
	.bad {
		color: var(--color-danger);
	}
	.reading {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		min-height: 32px;
		color: var(--color-muted);
		font-weight: 550;
	}
	.reading::before {
		content: '';
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--action);
	}
	@media (prefers-reduced-motion: no-preference) {
		.reading::before {
			animation: beat 0.9s ease-in-out infinite alternate;
		}
	}
	@keyframes beat {
		to {
			transform: scale(0.45);
		}
	}
	.oops {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem 1rem;
		font-weight: 600;
	}
	.used {
		border-radius: 4px;
		color: var(--color-muted);
		font-size: 0.9375rem;
		text-decoration: underline;
		text-decoration-color: color-mix(in srgb, currentColor 40%, transparent);
		text-underline-offset: 4px;
	}
	footer {
		padding: 0.25rem 0 0;
	}
	footer .bad {
		padding: 0 var(--pad) 0.5rem;
	}
	.chips {
		display: flex;
		gap: 0.5rem;
		overflow-x: auto;
		padding: 0.25rem var(--pad) 0.6rem;
		scrollbar-width: none;
	}
	.chips button {
		flex: none;
		padding: 0 1.05rem;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		font-weight: 600;
		white-space: nowrap;
	}
	.dock {
		max-width: calc(40rem + 2 * var(--pad));
		box-sizing: border-box;
		margin-inline: auto;
		padding-inline: var(--pad);
	}
	.box,
	.blocked {
		display: flex;
		align-items: center;
		min-height: 56px;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	.box {
		gap: 0.25rem;
		padding: 0 6px;
	}
	.box input {
		flex: 1;
		min-width: 0;
		height: 56px;
		padding: 0;
		border: 0;
		background: none;
		outline: 0;
	}
	.box input::placeholder {
		color: var(--color-muted);
		opacity: 1;
	}
	.box:has(input:focus-visible) {
		outline: 3px solid var(--color-focus);
		outline-offset: 2px;
	}
	.box .round {
		background: var(--action);
		color: var(--color-on-action);
	}
	.box .add {
		background: none;
		color: var(--color-text);
	}
	.blocked {
		flex-wrap: wrap;
		gap: 0.75rem;
		padding: 6px 6px 6px 1.25rem;
	}
	.blocked b {
		flex: 1 1 8rem;
		font-weight: 650;
		line-height: 1.2;
	}
	.blocked .go {
		min-height: 44px;
		padding: 0 1.15rem;
	}
	.with {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		margin-bottom: 0.5rem;
		padding: 0 0.3rem 0 0.9rem;
		border-radius: 14px;
		background: var(--color-action-soft);
		font-weight: 650;
	}
	.with button {
		display: grid;
		place-items: center;
		width: 44px;
	}
	.fine {
		display: block;
		width: 100%;
		font-size: 0.875rem;
		text-align: center;
	}
	aside {
		display: none;
	}
	.rows {
		list-style: none;
	}
	.rows li {
		display: flex;
		align-items: center;
		border-top: 1px solid var(--color-border);
	}
	.rows li:first-child {
		border: 0;
	}
	.rows li > button:first-child {
		flex: 1;
		display: grid;
		grid-template-columns: 40px 1fr;
		align-items: center;
		gap: 0.9rem;
		min-width: 0;
		min-height: 68px;
		border-radius: 4px;
	}
	.rows :global(svg) {
		justify-self: center;
	}
	.rows li > button:first-child :global(svg) {
		color: var(--action);
	}
	.rows b {
		display: block;
		font-weight: 650;
		line-height: 1.25;
		overflow-wrap: anywhere;
	}
	.rows small {
		color: var(--color-muted);
		font-size: 0.875rem;
	}
	.sent {
		margin-bottom: 0.9rem;
	}
	.sent div {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr);
		gap: 1rem;
		padding: 0.85rem 0;
		border-top: 1px solid var(--color-border);
	}
	.sent div:first-child {
		border: 0;
	}
	.sent dt {
		font-weight: 700;
	}
	.sent dd {
		color: var(--color-muted);
		overflow-wrap: anywhere;
	}
	@container (min-width: 43.25rem) {
		.talk {
			--pad: 2rem;
		}
		aside {
			box-sizing: border-box;
			display: flex;
			flex: 0 0 max(20rem, 42%);
			flex-direction: column;
			padding: 2rem 2.25rem;
			overflow-y: auto;
			background: var(--color-action-soft);
			color: var(--color-text);
		}
		.starts {
			display: grid;
			grid-template-columns: 1fr 1fr;
			column-gap: 1.5rem;
		}
	}
	@media (max-height: 700px) {
		.hello h2 {
			margin-bottom: 0.75rem;
			font-size: 2rem;
		}
		.starts button {
			min-height: 48px;
		}
	}
</style>
