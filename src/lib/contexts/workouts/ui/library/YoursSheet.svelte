<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import type { SportId } from '$lib/shared-kernel/sports';
	import type { LibraryWorkoutDto } from '../../application/dto';
	import LibraryIcon from './LibraryIcon.svelte';
	import { readRecent, type RecentWorkout } from './recent';
	import WorkoutRow from './WorkoutRow.svelte';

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

	let dialog: HTMLDialogElement;
	let heading: HTMLElement;
	let recent = $state.raw<readonly RecentWorkout[]>([]);

	const all = $derived([...allWorkouts, ...local]);
	const here = $derived(local.filter((item) => item.sport === sport));
	const groups = $derived([
		{ title: 'Recent', rows: recent.map(({ item, when }) => ({ item, note: when })) },
		{
			title: 'Saved',
			rows: savedIds
				.map((id) => all.find((item) => item.id === id || item.id === `library:${id}`))
				.filter((item) => item !== undefined && item.sport === sport)
				.map((item) => ({ item: item!, note: undefined }))
		},
		{ title: 'Made by you', rows: rows(here.filter((item) => item.source === 'own')) },
		{ title: 'Basics', rows: rows(here.filter((item) => item.source === 'basic')) }
	]);
	function rows(items: readonly LibraryWorkoutDto[]) {
		return items.map((item) => ({ item, note: undefined }));
	}

	onMount(() => {
		dialog.showModal();
		heading.focus();
		// Read when the sheet opens, not with the page.
		void readRecent(all, copies, sport).then((found) => (recent = found));
	});
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-labelledby="yours-heading"
	{onclose}
	onclick={(event) => event.target === dialog && dialog.close()}
>
	<div class="sheet-top">
		<h2 id="yours-heading" tabindex="-1" bind:this={heading}>Yours</h2>
		<button type="button" class="round" aria-label="Close" onclick={() => dialog.close()}>
			<LibraryIcon name="close" />
		</button>
	</div>
	{#each groups as { title, rows } (title)}
		{#if rows.length}
			<h3>{title}</h3>
			<ul class="rows">
				{#each rows as { item, note } (item.id)}<WorkoutRow {item} {note} />{/each}
			</ul>
		{/if}
	{/each}
	<a class="go quiet" href={resolve('/editor')}><LibraryIcon name="plus" />Create workout</a>
</dialog>
