<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { application } from '$lib/composition';
	import type { LibraryWorkoutDto, LibraryDto } from '$lib/contexts/workouts/application/dto';
	import type { SportId } from '$lib/shared-kernel/sports';
	import { when } from './when';

	let {
		local,
		allWorkouts,
		savedIds,
		copies,
		sport,
		onclose
	}: {
		local: readonly LibraryWorkoutDto[];
		allWorkouts: readonly LibraryWorkoutDto[];
		savedIds: readonly string[];
		copies: ReadonlyMap<string, string>;
		sport: SportId;
		onclose: () => void;
	} = $props();

	let dialogEl: HTMLDialogElement;
	let recent = $state<{ workoutId: string; recordedAt: number }[]>([]);

	const own = $derived(local.filter((item) => item.sport === sport && item.source === 'own'));
	const basic = $derived(local.filter((item) => item.sport === sport && item.source === 'basic'));
	const saved = $derived(
		savedIds
			.map((id) => [...allWorkouts, ...local].find((w) => w.id === id || w.id === `library:${id}`))
			.filter((w): w is LibraryWorkoutDto => w !== undefined && w.sport === sport)
	);

	// Resolve recent workouts: copies find their original through the copies map.
	const recentItems = $derived(
		recent
			.map((entry) => {
				const id = copies.get(entry.workoutId) ?? entry.workoutId;
				const item = [...allWorkouts, ...local].find((w) => w.id === id);
				return item && item.sport === sport ? { item, recordedAt: entry.recordedAt } : null;
			})
			.filter((entry): entry is { item: LibraryWorkoutDto; recordedAt: number } => entry !== null)
	);

	$effect(() => {
		dialogEl?.showModal();
		// Load recent workouts when the sheet opens, not with the page.
		void (async () => {
			const app = await application();
			const result = await app.readRecentWorkouts(5);
			if (result.ok) recent = result.value;
		})();
	});
</script>

<dialog bind:this={dialogEl} class="yours-sheet" onclose={onclose}>
	<div class="sheet-header">
		<h2>Yours</h2>
		<button type="button" aria-label="Close" onclick={onclose}>Close</button>
	</div>

	{#if recentItems.length > 0}
		<h3>Recent</h3>
		<ul class="rows">
			{#each recentItems as { item, recordedAt } (item.id)}
				<li>
					<a href={resolve('/workout/[id]', { id: item.id })}>
						{item.name} · {when(recordedAt)}
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if saved.length > 0}
		<h3>Saved</h3>
		<ul class="rows">
			{#each saved as item (item.id)}
				<li>
					<a href={resolve('/workout/[id]', { id: item.id })}>
						{item.name} · {item.minutes} min
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if own.length > 0}
		<h3>Made by you</h3>
		<ul class="rows">
			{#each own as item (item.id)}
				<li>
					<a href={resolve('/workout/[id]', { id: item.id })}>
						{item.name} · {item.minutes} min
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if basic.length > 0}
		<h3>Basics</h3>
		<ul class="rows">
			{#each basic as item (item.id)}
				<li>
					<a href={resolve('/workout/[id]', { id: item.id })}>
						{item.name} · {item.minutes} min
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	<a class="create" href={resolve('/editor')}>Create workout</a>
</dialog>

<style>
	.yours-sheet {
		width: 100%;
		max-width: 28rem;
		margin: auto auto 0;
		padding: 1.25rem;
		border: none;
		border-radius: 1rem 1rem 0 0;
		background: var(--color-surface);
	}
	.yours-sheet::backdrop {
		background: var(--color-shadow);
	}
	.sheet-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 1rem;
	}
	.sheet-header h2 {
		margin: 0;
	}
	.sheet-header button {
		padding: 0.5rem 1rem;
		border: none;
		border-radius: 8px;
		background: var(--color-surface-sunken);
		cursor: pointer;
	}
	h3 {
		margin: 1rem 0 0.5rem;
		font-size: 0.9rem;
		color: var(--color-muted);
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.rows li {
		border-bottom: 1px solid var(--color-border-soft);
	}
	.rows a {
		display: block;
		padding: 0.75rem 0.25rem;
		color: var(--color-text);
		text-decoration: none;
	}
	.create {
		display: block;
		margin-top: 1rem;
		padding: 0.75rem;
		text-align: center;
		border-radius: 8px;
		background: var(--color-action-soft);
		color: var(--color-action-strong);
		text-decoration: none;
		font-weight: 600;
	}
</style>
