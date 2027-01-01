<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { SORTS, type SortKey } from './all-climbs';
	import { messages } from '../../messages';

	/** The order of a list of climbs. */
	let { sort, onsort }: { sort: SortKey; onsort: (sort: SortKey) => void } = $props();
	const m = messages();
</script>

<select
	aria-label={m.order}
	value={sort}
	onchange={(event) => onsort(event.currentTarget.value as SortKey)}
>
	{#each Object.entries(SORTS) as [key, entry] (key)}<option value={key}>
			{entry.name}
		</option>{/each}
</select>

<style>
	select {
		border: 0;
		border-radius: 99px;
		background: var(--color-surface-sunken);
		font-weight: 600;
	}
</style>
