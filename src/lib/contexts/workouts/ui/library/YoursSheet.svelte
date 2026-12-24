<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { tick } from 'svelte';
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
		sport
	}: {
		local: readonly LibraryWorkoutDto[];
		allWorkouts: readonly LibraryWorkoutDto[];
		savedIds: readonly string[];
		copies: ReadonlyMap<string, string>;
		sport: SportId;
	} = $props();

	let dialog: HTMLDialogElement;
	let heading: HTMLElement = $state()!;
	let recent = $state.raw<readonly RecentWorkout[]>([]);
	/** The content exists only while the sheet is open; the dialog element itself stays
	 *  mounted, so a fast close-then-reopen cannot lose the reopen the way a conditional
	 *  remount could (the native close event arrives a task after the dialog closed). */
	let displayed = $state(false);
	/** Set when an open request arrives while a close is still pending; the cancel
	 *  handler then keeps the sheet open instead of closing it. */
	let reopen = false;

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

	/** Open the sheet. Called by the page rather than mounted on demand, so the dialog
	 *  element persists across closes and every open request reaches showModal directly. */
	export async function open() {
		if (dialog.open) {
			// A close is still pending (Escape was pressed); the cancel handler honors this.
			reopen = true;
			return;
		}
		reopen = false;
		recent = [];
		displayed = true;
		await tick();
		dialog.showModal();
		heading.focus();
		// Read when the sheet opens, not with the page.
		void readRecent(all, copies, sport).then((found) => (recent = found));
	}
</script>

<dialog
	bind:this={dialog}
	class="sheet"
	aria-labelledby="yours-heading"
	oncancel={(event) => {
		// Close manually, in this task, so the browser's own close (a later task) never
		// runs against a sheet that has since been asked to reopen.
		event.preventDefault();
		if (reopen) {
			reopen = false;
			heading.focus();
			return;
		}
		dialog.close();
	}}
	onclose={() => {
		// A stale close event must not clear a sheet that has since reopened.
		if (!dialog.open) displayed = false;
	}}
	onclick={(event) => {
		if (event.target !== dialog) return;
		reopen = false;
		dialog.close();
	}}
>
	{#if displayed}
		<div class="sheet-top">
			<h2 id="yours-heading" tabindex="-1" bind:this={heading}>Yours</h2>
			<button
				type="button"
				class="round"
				aria-label="Close"
				onclick={() => {
					reopen = false;
					dialog.close();
				}}
			>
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
	{/if}
</dialog>
