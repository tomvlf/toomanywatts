<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { AtlasClimb } from '../../../application/dto';
	import { findClimbs, SORTS, TABS, type Find, type SortKey } from './all-climbs';
	import ClimbRows from './ClimbRows.svelte';

	/** Every climb in one list, with search. */
	let {
		climbs,
		find = $bindable(),
		onopen,
		onclose
	}: {
		climbs: readonly AtlasClimb[];
		find: Find;
		onopen: (climb: AtlasClimb) => void;
		onclose: () => void;
	} = $props();

	let field = $state<HTMLInputElement>();
	const found = $derived(findClimbs(climbs, find));
	const searching = $derived(find.text.trim() !== '');
</script>

<Sheet title="All climbs" open inAddress first={() => field} {onclose}>
	<div class="all">
		<input
			type="search"
			aria-label="Search climbs"
			placeholder="Name or place"
			autocomplete="off"
			value={find.text}
			bind:this={field}
			oninput={(event) => (find = { ...find, text: event.currentTarget.value })}
		/>
		<div class="tools">
			<div class="tabs" role="group" aria-label="Show">
				{#each TABS as [id, name] (id)}
					<button
						type="button"
						aria-pressed={id === (searching ? 'all' : find.tab)}
						onclick={() => (find = { ...find, text: '', tab: id })}
					>
						{name}
					</button>
				{/each}
			</div>
			<select
				aria-label="Order"
				value={find.sort}
				onchange={(event) => (find = { ...find, sort: event.currentTarget.value as SortKey })}
			>
				{#each Object.entries(SORTS) as [key, [name]] (key)}<option value={key}>
						{name}
					</option>{/each}
			</select>
		</div>
		{#if found.length}
			<ClimbRows climbs={found} label="All climbs" {onopen} />
		{:else}
			<p role="status">
				{searching ? `No climb called “${find.text.trim()}”` : 'No climbs yet'}
			</p>
		{/if}
		<footer>
			Climb data © OpenStreetMap contributors (ODbL); CycleTrip, CC BY 4.0. Heights: Copernicus
			EU-DEM.
		</footer>
	</div>
</Sheet>

<style>
	/* The sheet keeps its height while the words narrow the list. */
	.all {
		min-height: calc(92dvh - 7rem);
	}
	input {
		width: calc(100% - 8px);
		/* Room for the focus ring, which the sheet would cut off. */
		margin: 6px 4px 0;
		min-height: 52px;
		padding-inline: 1rem;
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		color: var(--color-text);
		font-size: 1.0625rem;
	}
	input::placeholder {
		color: var(--color-muted);
		opacity: 1;
	}
	.tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
		margin: 0.75rem 0;
	}
	.tabs {
		flex: 1 1 15rem;
		display: flex;
		padding: 4px;
		border-radius: 99px;
		background: var(--color-surface-sunken);
	}
	.tabs button {
		flex: 1;
		min-height: 44px;
		padding: 0 0.5rem;
		border: 0;
		background: none;
		color: var(--color-text);
		font-weight: 600;
	}
	.tabs [aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	select {
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		font-weight: 600;
	}
	p {
		padding: 1.5rem 0;
		color: var(--color-muted);
	}
	footer {
		margin-top: 1.5rem;
		color: var(--color-muted);
		font-size: 0.875rem;
	}
</style>
