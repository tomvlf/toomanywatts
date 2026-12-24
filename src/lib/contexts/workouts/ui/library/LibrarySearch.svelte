<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import {
		popularWorkouts,
		searchLibrary,
		withoutTerm,
		type LibraryWorkoutDto
	} from '../../application/dto';
	import LibraryIcon from './LibraryIcon.svelte';
	import { readRecent, type RecentWorkout } from './recent';
	import WorkoutRow from './WorkoutRow.svelte';

	/** Type what you want: the words read become chips that can be taken away again. */
	let {
		items,
		copies,
		sport
	}: {
		items: readonly LibraryWorkoutDto[];
		copies: ReadonlyMap<string, string>;
		sport: SportId;
	} = $props();

	/** Examples to start from; a sport without its own starts from an empty field. */
	const TRY: Readonly<Record<string, readonly string[]>> = {
		ride: ['1 hour easy', '3x12', '30/30', '45 min vo2', 'over-unders'],
		run: ['easy', 'long run', 'intervals', 'under 40 min']
	};
	const PAGE = 24;

	let dialog: HTMLDialogElement;
	let field: HTMLInputElement = $state()!;
	let typed = $state('');
	let pages = $state(1);
	let recent = $state.raw<readonly RecentWorkout[]>([]);
	/** The content exists only while the sheet is open; the dialog element itself stays
	 *  mounted, so a fast close-then-reopen cannot lose the reopen the way a conditional
	 *  remount could: the native close event arrives a task after the dialog has already
	 *  closed, and a remount in between would either be cleared by that stale event or
	 *  destroy the dialog before the browser has restored focus. */
	let displayed = $state(false);
	/** Set when an open request arrives while a close is still pending; the cancel
	 *  handler then keeps the sheet open instead of closing it. */
	let reopen = false;

	const own = $derived(items.filter((item) => item.sport === sport));
	const asked = $derived(typed.trim() !== '');
	const result = $derived(searchLibrary(own, typed));
	const shown = $derived(result.hits.slice(0, pages * PAGE));
	const popular = $derived(popularWorkouts(own));
	const first = $derived(asked ? result.hits[0] : (recent[0]?.item ?? popular[0]));

	function ask(text: string) {
		typed = text;
		pages = 1;
		field.focus();
	}
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || !first) return;
		event.preventDefault();
		void goto(resolve('/workout/[id]', { id: first.id }));
	}
	/** More rows shortly before the end of the list comes into view. */
	function end(node: HTMLElement) {
		const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && pages++, {
			root: dialog,
			rootMargin: '600px'
		});
		observer.observe(node);
		return () => observer.disconnect();
	}

	/** Open the sheet. Called by the page rather than mounted on demand, so the dialog
	 *  element persists across closes and every open request reaches showModal directly. */
	export async function open() {
		if (dialog.open) {
			// A close is still pending (Escape was pressed); the cancel handler honors this.
			reopen = true;
			return;
		}
		reopen = false;
		// A fresh sheet per open, as a conditional remount gave: an Escape in a search
		// field that still holds text clears the field instead of closing the dialog.
		typed = '';
		pages = 1;
		recent = [];
		displayed = true;
		await tick();
		dialog.showModal();
		field.focus();
		// Read when the sheet opens, not with the page.
		void readRecent(items, copies, sport).then((found) => (recent = found));
	}
</script>

<dialog
	bind:this={dialog}
	class="search"
	aria-labelledby="search-heading"
	oncancel={(event) => {
		// Close manually, in this task, so the browser's own close (a later task) never
		// runs against a sheet that has since been asked to reopen.
		event.preventDefault();
		if (reopen) {
			reopen = false;
			field.focus();
			return;
		}
		dialog.close();
	}}
	onclose={() => {
		// A stale close event must not clear a sheet that has since reopened.
		if (!dialog.open) displayed = false;
	}}
>
	{#if displayed}
		<div class="sheet-top">
			<h2 id="search-heading">Search</h2>
			<button
				type="button"
				class="round"
				aria-label="Close"
				onclick={() => {
					reopen = false;
					dialog.close();
				}}
			>
				<LibraryIcon name="close" />
			</button>
		</div>
		<div class="field">
			<input
				bind:this={field}
				type="search"
				placeholder="1 hour easy"
				aria-label="Search workouts"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				enterkeyhint="search"
				bind:value={typed}
				oninput={() => (pages = 1)}
				{onkeydown}
			/>
			{#if asked}
				<button type="button" class="round" aria-label="Clear" onclick={() => ask('')}>
					<LibraryIcon name="close" />
				</button>
			{/if}
		</div>
		<div class="read">
			{#if asked}
				{#each result.terms as term (term.from)}
					<button
						type="button"
						class="got"
						aria-label="Remove {term.label}"
						onclick={() => ask(withoutTerm(typed, term).replace(/\s+/g, ' ').trim())}
					>
						{term.label}<LibraryIcon name="close" size={16} />
					</button>
				{/each}
				{#each result.unknown as word, i (i)}
					<s><span class="visually-hidden">Not used: </span>{word}</s>
				{/each}
			{:else}
				{#each TRY[sport] ?? [] as example (example)}
					<button type="button" onclick={() => ask(example)}>{example}</button>
				{/each}
			{/if}
			<span class="n" role="status">
				{#if asked}
					{result.hits.length.toLocaleString('en-GB')}<span class="visually-hidden">
						{result.hits.length === 1 ? 'workout' : 'workouts'}
					</span>
				{/if}
			</span>
		</div>
		{#if asked && !result.hits.length}
			<p class="none">
				{result.terms.length > 1
					? 'No workout has all of these. Remove one.'
					: 'Try a time, like 45 min, or an effort, like easy.'}
			</p>
		{:else if asked}
			<ul class="rows">
				{#each shown as item (item.id)}<WorkoutRow {item} large />{/each}
			</ul>
			{#if shown.length < result.hits.length}
				{#key pages}<div {@attach end}></div>{/key}
			{/if}
		{:else if recent.length}
			<h3>Recent</h3>
			<ul class="rows">
				{#each recent as { item, when } (item.id)}<WorkoutRow {item} note={when} large />{/each}
			</ul>
		{:else if popular.length}
			<h3>Popular lengths</h3>
			<ul class="rows">
				{#each popular as item (item.id)}<WorkoutRow {item} large />{/each}
			</ul>
		{/if}
	{/if}
</dialog>

<style>
	/* The numbers are the prototype's: docs/prototypes/library/9-just-type.html. */
	.search {
		width: 100%;
		max-width: none;
		height: 100dvh;
		max-height: none;
		margin: 0;
		padding: 0.75rem var(--pad) 2rem;
		border: 0;
		background: var(--surface);
		color: var(--text);
		overflow-y: auto;
	}
	.sheet-top {
		min-height: 48px;
	}
	.field {
		position: sticky;
		z-index: 5;
		top: -0.75rem;
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		margin-top: 0.75rem;
		padding: 0.5rem 0;
		border-bottom: 3px solid var(--text);
		background: var(--surface);
	}
	.field:focus-within {
		border-color: var(--color-library-focus);
	}
	.field input {
		appearance: none;
		width: 100%;
		height: 60px;
		outline: 0;
		font-size: clamp(1.75rem, 8vw, 2.25rem);
		font-weight: 650;
		letter-spacing: -0.03em;
	}
	.field input::placeholder {
		color: color-mix(in srgb, var(--muted) 75%, var(--surface));
		opacity: 1;
	}
	.field input::-webkit-search-cancel-button {
		display: none;
	}
	.read {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		min-height: 68px;
		padding: 0.75rem 0;
	}
	.read button {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0 0.9rem;
		border-radius: 99px;
		background: var(--soft);
		font-weight: 600;
	}
	.read .got {
		background: var(--accent);
		color: var(--on-accent);
	}
	.read s {
		color: var(--muted);
	}
	.read .n {
		margin-left: auto;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}
	.none {
		padding: 1.5rem 0;
		font-size: 1.125rem;
	}
	@media (min-width: 1000px) {
		.search {
			padding-top: 1.5rem;
		}
		.field {
			top: -1.5rem;
			margin-top: 2.5rem;
		}
		.field input {
			height: 92px;
			font-size: clamp(2.75rem, 4.5vw, 4.25rem);
		}
		.rows {
			grid-template-columns: repeat(auto-fill, minmax(24rem, 1fr));
			column-gap: 2.5rem;
		}
	}
</style>
