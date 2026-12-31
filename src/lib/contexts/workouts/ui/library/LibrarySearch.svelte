<!-- SPDX-License-Identifier: Apache-2.0 -->
<!--
@component
The search panel of the library.
-->
<script lang="ts">
	import { formatNumber } from '$lib/shared-kernel/format';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import {
		popularWorkouts,
		searchLibrary,
		withoutTerm,
		type LibraryWorkoutDto
	} from '../../application/dto';
	import Sheet from '$lib/ui/Sheet.svelte';
	import { messages } from '../messages';
	import LibraryIcon from './LibraryIcon.svelte';
	import { readRecent, type RecentWorkout } from './recent';
	import WorkoutRow from './WorkoutRow.svelte';

	/** Type what you want: the words read become chips that can be taken away again. */
	let {
		items,
		copies,
		sport
	}: {
		/** The workouts to search in. */
		items: readonly LibraryWorkoutDto[];
		/** For each copy, the workout it was copied from. */
		copies: ReadonlyMap<string, string>;
		/** The chosen sport. */
		sport: SportId;
	} = $props();

	/** The active language's words; the layout re-mounts this page on a switch. */
	const m = messages();
	/** Examples to start from; a sport without its own starts from an empty field. */
	// These are queries in the search's own words (domain/services/search.ts), not UI copy.
	const TRY: Readonly<Record<string, readonly string[]>> = {
		ride: ['1 hour easy', '3x12', '30/30', '45 min vo2', 'over-unders'],
		run: ['easy', 'long run', 'intervals', 'under 40 min']
	};
	/** How many rows are added at a time; long lists make a phone slow. */
	const PAGE = 24;

	/** Whether the panel is open. */
	let shown = $state(false);
	/** The text field. */
	let field: HTMLInputElement = $state()!;
	/** What is typed. */
	let typed = $state('');
	/** How many portions of rows are shown. */
	let pages = $state(1);
	/** The workouts ridden lately. */
	let recent = $state.raw<readonly RecentWorkout[]>([]);

	/** The workouts of the chosen sport. */
	const own = $derived(items.filter((item) => item.sport === sport));
	/** Whether anything was typed. */
	const asked = $derived(typed.trim() !== '');
	/** What the search found. */
	const result = $derived(searchLibrary(own, typed));
	/** The rows on screen. */
	const listed = $derived(result.hits.slice(0, pages * PAGE));
	/** What is shown before anything is typed. */
	const popular = $derived(popularWorkouts(own));
	/** The workout that Enter opens. */
	const first = $derived(asked ? result.hits[0] : (recent[0]?.item ?? popular[0]));

	/** Search for this text and put the cursor back in the field. */
	function ask(text: string) {
		typed = text;
		pages = 1;
		field.focus();
	}
	/** Enter opens the first workout. */
	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' || !first) return;
		event.preventDefault();
		void goto(resolve('/workout/[id]', { id: first.id }));
	}
	/** More rows shortly before the end of the list comes into view. */
	function end(node: HTMLElement) {
		const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && pages++, {
			root: node.closest('dialog'),
			rootMargin: '600px'
		});
		observer.observe(node);
		return () => observer.disconnect();
	}

	/** A fresh question on every opening. */
	export function open() {
		typed = '';
		pages = 1;
		recent = [];
		shown = true;
		// Read when the sheet opens, not with the page.
		void readRecent(items, copies, sport).then((found) => (recent = found));
	}
</script>

<Sheet title={m.search} large bind:open={shown} first={() => field}>
	<div class="field">
		<input
			bind:this={field}
			type="search"
			placeholder="1 hour easy"
			aria-label={m.search_workouts}
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			enterkeyhint="search"
			bind:value={typed}
			oninput={() => (pages = 1)}
			{onkeydown}
		/>
		{#if asked}
			<button type="button" class="round" aria-label={m.clear} onclick={() => ask('')}>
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
					aria-label={m.remove_term(term.label)}
					onclick={() => ask(withoutTerm(typed, term).replace(/\s+/g, ' ').trim())}
				>
					{term.label}<LibraryIcon name="close" size={16} />
				</button>
			{/each}
			{#each result.unknown as word, i (i)}
				<s><span class="visually-hidden">{m.not_used}</span>{word}</s>
			{/each}
		{:else}
			{#each TRY[sport] ?? [] as example (example)}
				<button type="button" onclick={() => ask(example)}>{example}</button>
			{/each}
		{/if}
		<span class="n" role="status">
			{#if asked}
				{formatNumber(result.hits.length)}<span class="visually-hidden">
					{m.workout_word(result.hits.length)}
				</span>
			{/if}
		</span>
	</div>
	{#if asked && !result.hits.length}
		<p class="none">
			{result.terms.length > 1
				? m.no_match_all
				: 'Try a time, like 45 min, or an effort, like easy.'}
		</p>
	{:else if asked}
		<ul class="rows">
			{#each listed as item (item.id)}<WorkoutRow {item} large />{/each}
		</ul>
		{#if listed.length < result.hits.length}
			{#key pages}<div {@attach end}></div>{/key}
		{/if}
	{:else if recent.length}
		<h3>{m.recent}</h3>
		<ul class="rows">
			{#each recent as { item, when } (item.id)}<WorkoutRow {item} note={when} large />{/each}
		</ul>
	{:else if popular.length}
		<h3>{m.popular_lengths}</h3>
		<ul class="rows">
			{#each popular as item (item.id)}<WorkoutRow {item} large />{/each}
		</ul>
	{/if}
</Sheet>

<style>
	.field {
		position: sticky;
		z-index: 2;
		top: var(--sheet-head);
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		padding: 0.5rem 0;
		border-bottom: 3px solid var(--text);
		background: var(--surface);
	}
	.field:focus-within {
		border-color: var(--color-focus);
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
		background: var(--text);
		color: var(--surface);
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
