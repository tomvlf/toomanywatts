<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import type {
		ActivityListItemDto,
		CalendarDay
	} from '../../application/queries/activity-calendar';
	import ActivityRow from './ActivityRow.svelte';
	import { dayTitle } from './labels';
	import Sheet from './Sheet.svelte';

	/** The activities of a day that has more than one. */
	let {
		day,
		items,
		locale,
		close
	}: {
		day: CalendarDay;
		items: readonly ActivityListItemDto[];
		locale: string;
		close: () => void;
	} = $props();
</script>

<Sheet title={dayTitle(day, locale)} {close}>
	<ul>
		{#each items as item (item.id)}
			<li><ActivityRow {item} {day} {locale} as="day" /></li>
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
