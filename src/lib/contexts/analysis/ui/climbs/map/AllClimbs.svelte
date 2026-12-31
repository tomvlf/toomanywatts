<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type { AtlasClimb } from '../../../application/dto';
	import { findClimbs, TABS, type Find } from './all-climbs';
	import ClimbRows from './ClimbRows.svelte';
	import OrderSelect from './OrderSelect.svelte';
	import { messages } from '../../messages';

	/** Every climb in one list, with search. */
	let {
		climbs,
		find = $bindable(),
		onopen,
		onclose
	}: {
		/** All climbs. */
		climbs: readonly AtlasClimb[];
		/** What the list shows: words, tab and order. */
		find: Find;
		/** Called to open a climb. */
		onopen: (climb: AtlasClimb) => void;
		/** Closes the list. */
		onclose: () => void;
	} = $props();

	/** The box to type in. */
	let field = $state<HTMLInputElement>();
	/** The climbs that match. */
	const found = $derived(findClimbs(climbs, find));
	/** Whether something was typed. */
	const searching = $derived(find.text.trim() !== '');
	const m = messages();
</script>

<Sheet title={m.all_climbs} open inAddress first={() => field} {onclose}>
	<div class="all">
		<input
			type="search"
			aria-label={m.search_climbs}
			placeholder={m.name_or_place}
			autocomplete="off"
			value={find.text}
			bind:this={field}
			oninput={(event) => (find = { ...find, text: event.currentTarget.value })}
		/>
		<div class="tools">
			<div class="tabs" role="group" aria-label={m.show}>
				{#each TABS as tab (tab.id)}
					<button
						type="button"
						aria-pressed={tab.id === (searching ? 'all' : find.tab)}
						onclick={() => (find = { ...find, text: '', tab: tab.id })}
					>
						{tab.name}
					</button>
				{/each}
			</div>
			<OrderSelect sort={find.sort} onsort={(sort) => (find = { ...find, sort })} />
		</div>
		{#if found.length}
			<ClimbRows climbs={found} of={find} label={m.all_climbs} {onopen} />
		{:else}
			<p role="status">
				{searching ? m.no_climb_called(find.text.trim()) : m.no_climbs_yet}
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
