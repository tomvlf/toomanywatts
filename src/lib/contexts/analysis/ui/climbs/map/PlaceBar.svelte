<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type { AtlasArea } from '../../../application/dto';
	import { messages } from '../../messages';

	/** The bar's words. */
	const m = messages();

	/** Search, and the places the map flies to: where the athlete rode first. */
	let {
		places,
		place,
		wide,
		short,
		onsearch,
		onplace,
		onmore
	}: {
		/** The places with a button. */
		places: readonly AtlasArea[];
		/** `everywhere`, an area, or null after the map was moved. */
		place: string | null;
		/** Whether the list stands beside the map. */
		wide: boolean;
		/** One row that scrolls, however wide: the map is low. */
		short: boolean;
		/** Opens the search. */
		onsearch: () => void;
		/** Called to go to a place. */
		onplace: (place: string) => void;
		/** Null when every place has its button. */
		onmore: (() => void) | null;
	} = $props();
</script>

<nav class="places" class:wide class:short aria-label={m.places}>
	<button type="button" class="search" aria-label={m.search_climbs} onclick={onsearch}>
		<svg
			viewBox="0 0 24 24"
			width="22"
			height="22"
			fill="none"
			stroke="currentColor"
			stroke-width="2.4"
			stroke-linecap="round"
			aria-hidden="true"
		>
			<circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" />
		</svg>
	</button>
	{#each [{ id: 'everywhere', name: m.everywhere }, ...places] as { id, name } (id)}
		<button type="button" aria-pressed={place === id} onclick={() => onplace(id)}>{name}</button>
	{/each}
	{#if onmore}<button type="button" aria-haspopup="dialog" onclick={onmore}>
			{m.more_places}
		</button>{/if}
</nav>

<style>
	.places {
		position: absolute;
		inset: 0.75rem 0 auto;
		display: flex;
		gap: 0.5rem;
		padding: 4px 1.25rem;
		overflow-x: auto;
		scrollbar-width: none;
	}
	button {
		flex: none;
		min-height: 44px;
		padding: 0 1rem;
		border: 0;
		background: var(--color-surface);
		color: var(--color-text);
		font-weight: 600;
	}
	.search {
		display: grid;
		place-items: center;
		width: 44px;
		padding: 0;
	}
	[aria-pressed='true'] {
		background: var(--color-text);
		color: var(--color-surface);
	}
	button:focus-visible {
		outline-width: 3px;
		outline-offset: 1px;
	}
	.wide {
		left: calc(var(--panel, 23rem) + 2rem);
		flex-wrap: wrap;
		padding-inline: 0 1rem;
		pointer-events: none;
	}
	.short {
		flex-wrap: nowrap;
		pointer-events: auto;
	}
	.wide button {
		pointer-events: auto;
	}
</style>
