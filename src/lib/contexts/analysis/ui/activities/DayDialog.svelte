<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import Sheet from '$lib/ui/Sheet.svelte';
	import type {
		ActivityListItemDto,
		CalendarDay
	} from '../../application/queries/activity-calendar';
	import ActivityRow from './ActivityRow.svelte';
	import { dayTitle } from './labels';
	import { messages } from '../messages';

	/** The real activities of a day, or an explicit empty state. */
	let {
		day,
		items,
		close
	}: {
		/** The day. */
		day: CalendarDay;
		/** Its real activities; empty when the day has none. */
		items: readonly ActivityListItemDto[];
		/** Closes the dialog. */
		close: () => void;
	} = $props();
	const m = messages();
</script>

<Sheet title={dayTitle(day)} open inAddress onclose={close}>
	{#if items.length}
		<ul>
			{#each items as item (item.id)}
				<li><ActivityRow {item} {day} as="day" /></li>
			{/each}
		</ul>
	{:else}
		<p role="status">{m.no_activities}</p>
	{/if}
</Sheet>

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	p {
		margin: 0;
		color: var(--color-muted);
	}
</style>
