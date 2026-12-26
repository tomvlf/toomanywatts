<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type {
		ActivityListItemDto,
		CalendarDay
	} from '../../application/queries/activity-calendar';
	import ActivityRow from './ActivityRow.svelte';
	import { dayTitle } from './labels';

	/** The activities of a day that has more than one. */
	let {
		day,
		items,
		close
	}: {
		/** The day. */
		day: CalendarDay;
		/** Its activities. */
		items: readonly ActivityListItemDto[];
		/** Closes the dialog. */
		close: () => void;
	} = $props();
</script>

<Sheet title={dayTitle(day)} open inAddress onclose={close}>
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
