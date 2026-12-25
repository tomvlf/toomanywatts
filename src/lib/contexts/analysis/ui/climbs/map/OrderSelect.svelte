<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SORTS, type SortKey } from './all-climbs';

	/** The order of a list of climbs. */
	let { sort, onsort }: { sort: SortKey; onsort: (sort: SortKey) => void } = $props();
</script>

<select
	aria-label="Order"
	value={sort}
	onchange={(event) => onsort(event.currentTarget.value as SortKey)}
>
	{#each Object.entries(SORTS) as [key, [name]] (key)}<option value={key}>{name}</option>{/each}
</select>

<style>
	select {
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		font-weight: 600;
	}
</style>
