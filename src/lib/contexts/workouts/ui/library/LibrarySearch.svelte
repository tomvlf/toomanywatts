<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LibraryWorkoutDto } from '$lib/contexts/workouts/application/dto';
	import { searchLibrary, withoutTerm } from '$lib/contexts/workouts/application/dto';
	import type { SportId } from '$lib/shared-kernel/sports';

	let {
		items,
		sport,
		onclose
	}: {
		items: readonly LibraryWorkoutDto[];
		sport: SportId;
		onclose: () => void;
	} = $props();

	let typed = $state('');
	let dialogEl: HTMLDialogElement;

	const filtered = $derived(items.filter((item) => item.sport === sport));
	const result = $derived(searchLibrary(filtered, typed));
	const shown = $derived(result.hits.slice(0, 24));

	$effect(() => {
		dialogEl?.showModal();
	});

	function removeTerm(from: number, text: string) {
		typed = withoutTerm(typed, { from, text }).trim();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && result.hits.length > 0) {
			event.preventDefault();
			window.location.href = resolve('/workout/[id]', { id: result.hits[0].id });
		}
		if (event.key === 'Escape') {
			onclose();
		}
	}
</script>

<dialog bind:this={dialogEl} class="search-dialog" onclose={onclose} {onkeydown}>
	<div class="search-header">
		<input
			type="search"
			placeholder="1 hour easy"
			bind:value={typed}
			aria-label="Search workouts"
			autofocus
		/>
		{#if typed}
			<button type="button" aria-label="Clear" onclick={() => (typed = '')}>Clear</button>
		{/if}
		<button type="button" aria-label="Close" onclick={onclose}>Close</button>
	</div>

	{#if result.terms.length > 0 || result.unknown.length > 0}
		<div class="terms">
			{#each result.terms as term (term.from + term.text)}
				<button
					type="button"
					class="chip"
					onclick={() => removeTerm(term.from, term.text)}
					aria-label="Remove {term.label}"
				>
					{term.label} ×
				</button>
			{/each}
			{#each result.unknown as word (word)}
				<span class="unknown">
					<s>{word}</s>
					<span class="visually-hidden">not used</span>
				</span>
			{/each}
		</div>
	{/if}

	<p class="count" role="status">
		{#if typed && result.hits.length === 0}
			{result.terms.length >= 2
				? 'No workout has all of these. Remove one.'
				: 'Try a time, like 45 min, or an effort, like easy.'}
		{:else}
			{result.hits.length} {result.hits.length === 1 ? 'workout' : 'workouts'}
		{/if}
	</p>

	<ul class="results">
		{#each shown as item (item.id)}
			<li>
				<a href={resolve('/workout/[id]', { id: item.id })}>
					<span class="name">{item.name}</span>
					<span class="meta">{item.minutes} min · {item.emphasis ?? 'Your workout'}</span>
				</a>
			</li>
		{/each}
	</ul>
</dialog>

<style>
	.search-dialog {
		width: 100%;
		max-width: 100%;
		height: 100%;
		max-height: 100%;
		margin: 0;
		padding: 1rem;
		border: none;
		background: var(--color-surface);
	}
	.search-dialog::backdrop {
		background: var(--color-shadow);
	}
	.search-header {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		margin-bottom: 1rem;
	}
	.search-header input {
		flex: 1;
		padding: 0.75rem;
		font-size: 1.1rem;
		border: 2px solid var(--color-border);
		border-radius: 8px;
	}
	.search-header button {
		padding: 0.5rem 1rem;
		border: none;
		border-radius: 8px;
		background: var(--color-surface-sunken);
		cursor: pointer;
	}
	.terms {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
	}
	.chip {
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		background: var(--color-action-soft);
		cursor: pointer;
	}
	.unknown {
		color: var(--color-muted);
	}
	.count {
		color: var(--color-muted);
		font-size: 0.9rem;
	}
	.results {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.results li {
		border-bottom: 1px solid var(--color-border-soft);
	}
	.results a {
		display: flex;
		justify-content: space-between;
		padding: 0.75rem 0.25rem;
		color: var(--color-text);
		text-decoration: none;
	}
	.results .name {
		font-weight: 600;
	}
	.results .meta {
		color: var(--color-muted);
		font-size: 0.85rem;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
