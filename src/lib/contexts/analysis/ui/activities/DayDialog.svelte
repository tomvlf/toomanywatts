<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type {
		ActivityListItemDto,
		CalendarDay
	} from '../../application/queries/activity-calendar';
	import Sheet from '$lib/ui/Sheet.svelte';
	import ActivityRow from './ActivityRow.svelte';
	import { dayTitle } from './labels';

	/** The activities of a day that has more than one. */
	let {
		day,
		items,
		open = $bindable(false)
	}: {
		day: CalendarDay;
		items: readonly ActivityListItemDto[];
		open?: boolean;
	} = $props();
</script>

<Sheet title={dayTitle(day)} bind:open>
	<ul>
		{#each items as item (item.id)}
			<li><ActivityRow {item} {day} as="day" /></li>
		{/each}
	</ul>
</Sheet>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
